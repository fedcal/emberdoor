/**
 * Routing-policy helpers for `foundry models audit` (ROADMAP M68, 4.12): the check-result.v1 shape
 * of the audit, the `--diff <base>` eval-before-change rule, and the one-line summary of model
 * overrides in effect for the session-start context. Data comes from data/*.json only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findProgram } from '../scripts/win-spawn.mjs';
import { DATA_DIR, parseAgent, loadRegistry, loadClasses, readSettings } from './models.mjs';
import { SCALES_FILENAME, loadScales, resolveScale, modelOverrides } from './scales.mjs';
import { runnerVersion } from './checks.mjs';

export const EVALS_FILE = path.join(DATA_DIR, 'model-change-evals.json');

export function loadEvals(file = EVALS_FILE) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8').replace(/^﻿/, ''); } catch (e) {
    return { error: `model-change-evals.json is missing or unreadable (${file}): ${e.code || e.message}` };
  }
  let d;
  try { d = JSON.parse(raw); } catch (e) { return { error: `model-change-evals.json is not valid JSON: ${e.message}` }; }
  if (!d || !Array.isArray(d.gatedClasses) || !Array.isArray(d.runs)) {
    return { error: 'model-change-evals.json has no "gatedClasses" array or no "runs" array' };
  }
  return { evals: d };
}

function git(cwd, args) {
  return execFileSync(findProgram('git'), args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** The declaration of one agent file at `base`, or null when the file did not exist there. */
function declaredAt(file, base) {
  const dir = path.dirname(file);
  let text;
  try { text = git(dir, ['show', `${base}:./${path.basename(file)}`]); } catch { return null; }
  const a = parseAgent(text, file);
  return { model: a.model, effort: a.effort };
}

/** A run counts only when it names the agent, the exact change, a run id and a dataset version. */
function recordedRun(evals, agent, from, to) {
  return evals.runs.find((r) => r && r.agent === agent && r.from === from && r.to === to
    && typeof r.runId === 'string' && r.runId.trim() && typeof r.datasetVersion === 'string' && r.datasetVersion.trim());
}

/**
 * Compare declarations now with those at `base`. Returns { exitCode, fail, cnm, notes, changes }.
 * A gated change (class in evals.gatedClasses) with no recorded run is a failure; a change on an
 * agent with no class cannot be judged and is could-not-measure; any other change is a note.
 */
export function diffModels({ agents, classes, evals, base }) {
  const fail = []; const cnm = []; const notes = []; const changes = [];
  try { git(path.dirname(agents[0]?.file || '.'), ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]); } catch {
    return { exitCode: 2, fail, cnm: [{ agent: '*', rule: 'diff-base-unknown', message: `"${base}" is not a commit in this repository (or git is unavailable)` }], notes, changes };
  }
  for (const a of agents) {
    const before = declaredAt(a.file, base);
    if (!before) { notes.push({ agent: a.name, rule: 'diff-new-agent', message: `did not exist at ${base}; nothing to compare` }); continue; }
    if (before.model === a.model && before.effort === a.effort) continue;
    const from = `${before.model}/${before.effort}`; const to = `${a.model}/${a.effort}`;
    const entry = classes.agents[a.name];
    const cls = typeof entry === 'string' ? entry : entry && entry.class;
    const change = { agent: a.name, class: cls || null, from, to };
    changes.push(change);
    if (!cls) { cnm.push({ agent: a.name, rule: 'diff-class-missing', message: `${from} -> ${to}, but the agent has no class in agent-classes.json, so the gate cannot be decided` }); continue; }
    if (!evals.gatedClasses.includes(cls)) { notes.push({ agent: a.name, rule: 'diff-ungated', message: `${from} -> ${to} (class ${cls}, not gated)` }); continue; }
    const run = recordedRun(evals, a.name, from, to);
    if (run) notes.push({ agent: a.name, rule: 'diff-eval-recorded', message: `${from} -> ${to} (class ${cls}): eval run ${run.runId} on dataset ${run.datasetVersion}` });
    else fail.push({ agent: a.name, rule: 'diff-eval-missing', message: `${from} -> ${to} (class ${cls}) has no recorded eval run in model-change-evals.json (needs agent, from, to, runId, datasetVersion)` });
  }
  return { exitCode: fail.length ? 1 : cnm.length ? 2 : 0, fail, cnm, notes, changes };
}

const clip = (s, n = 580) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

/**
 * Wrap an audit/diff outcome as check-result.v1 (schemas/check-result.v1.schema.json). The status
 * follows the exit code only: 0 pass, 1 fail, 2 could-not-measure (a heuristic never applies here,
 * so there is no "review"). Every finding is one `measurement` evidence entry.
 */
export function toCheckResult({ checkId, argv, exitCode, summary, findings, startedAt, finishedAt, reasonDetail }) {
  const status = exitCode === 0 ? 'pass' : exitCode === 1 ? 'fail' : 'could-not-measure';
  const evidence = [{ kind: 'command', ref: clip(`foundry ${argv.join(' ')}`) }, { kind: 'measurement', ref: clip(summary) }];
  for (const [tag, list] of Object.entries(findings)) {
    for (const f of list) evidence.push({ kind: 'measurement', ref: clip(`${tag} ${f.agent} ${f.rule}`), excerpt: clip(f.message) });
  }
  const out = {
    schema: 'check-result.v1',
    producedBy: 'foundry-core/bin/foundry.mjs',
    checkId,
    plugin: 'foundry-core',
    kind: 'script',
    target: 'bin/foundry.mjs',
    args: argv.map(String),
    status,
    exitCode,
    signal: null,
    reason: exitCode === 2 ? 'exit-2' : null,
    evidence,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: Math.max(0, finishedAt - startedAt),
    tool: { name: 'foundry-core', version: runnerVersion() },
    runtime: { node: process.version, platform: process.platform },
  };
  if (exitCode === 2) out.reasonDetail = clip(reasonDetail || summary, 590);
  return out;
}

/**
 * Model overrides in effect for this session, as one line, or null when there is none. Sources:
 * the active scale's declarative `models` block, and the subagent-model environment variables
 * (process env and the project's Claude Code settings `env`). Nothing is rewritten.
 */
export function overrideLine({ scaleOverrides = [], env = {}, settings = [] }) {
  const parts = scaleOverrides.map((o) => `${o.class} ${o.from} -> ${o.to} (scale ${o.scale}, declarative)`);
  const sources = [env, ...settings.map((s) => (s.data && s.data.env) || {})];
  const model = sources.map((e) => e.CLAUDE_CODE_SUBAGENT_MODEL).find(Boolean);
  const force = sources.some((e) => e.CLAUDE_CODE_SUBAGENT_MODEL_FORCE);
  if (model && force) parts.push(`every subagent forced to "${model}" by CLAUDE_CODE_SUBAGENT_MODEL_FORCE (per-agent model: ignored)`);
  else if (force) parts.push('CLAUDE_CODE_SUBAGENT_MODEL_FORCE is set');
  if (!parts.length) return null;
  return `Model override in effect: ${parts.join('; ')}. The adversarial-verification class is never overridden. Details: \`foundry doctor\`.`;
}

/**
 * The session-start line (ROADMAP 4.12 invariant 2), or null. Never throws: an unreadable scale
 * matrix or registry means no scale override can be named, and the line is then built from the
 * environment alone.
 */
export function sessionOverrideLine({ root, cfg = {}, profileDirs = [], env = process.env }) {
  let scaleOverrides = [];
  try {
    const dir = profileDirs.find((d) => fs.existsSync(path.join(d, SCALES_FILENAME)));
    const reg = loadRegistry();
    const cls = loadClasses();
    if (dir && !reg.error && !cls.error) {
      const sc = loadScales(path.join(dir, SCALES_FILENAME));
      if (!sc.error) {
        const r = resolveScale(sc.scales, cfg.scale);
        scaleOverrides = modelOverrides(sc.scales, r.id, { registry: reg.registry, classes: cls.classes }).overrides;
      }
    }
  } catch { /* the session must start whatever the data files look like */ }
  return overrideLine({ scaleOverrides, env, settings: readSettings(root) });
}
