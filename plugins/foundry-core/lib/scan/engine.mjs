/**
 * `foundry scan`: read an agent configuration, or a tree not yet installed, and say what it lets
 * code do. Deterministic, offline, read-only; nothing scanned is executed (ROADMAP M96).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createContext } from './context.mjs';
import { effectiveRules } from './catalogue.mjs';
import { loadConfig, loadBaseline, loadSuppressions, accepted, DecisionError } from './decisions.mjs';
import { scanTree } from './tree.mjs';
import { scanMachine } from './machine.mjs';
import { buildReport } from './report.mjs';
import { EXAMPLE_ROOTS } from './limits.mjs';

const realOr = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

/**
 * A scanned tree must not decide what is accepted about itself, so with `target` the three
 * decision files are read only when the caller names them.
 */
function decisionFiles(o) {
  const own = (name) => (o.target ? null : path.join(o.root, '.foundry', name));
  return {
    config: o.configFile ?? own('scan.json'),
    baseline: o.noBaseline ? null : o.baselineFile ?? own('scan-baseline.json'),
    suppressions: o.suppressionsFile ?? own('scan-suppressions.json'),
  };
}

function loadDecisions(o, today) {
  const files = decisionFiles(o);
  const config = loadConfig(files.config, Boolean(o.configFile));
  return {
    config,
    baseline: loadBaseline(files.baseline, Boolean(o.baselineFile)),
    suppressions: loadSuppressions(files.suppressions, { today, maxDays: config.suppressionMaxDays, required: Boolean(o.suppressionsFile) }),
  };
}

/** The one machine-wide rule that needs every settings layer to have been read. */
function judgeDenyCoverage(ctx) {
  const seen = ctx.settingsSeen.filter((s) => s.at.sourceKind === 'active' || s.at.sourceKind === 'project-local');
  if (seen.length && !seen.some((s) => s.denies)) ctx.add('perm-deny-missing', seen[seen.length - 1].at, { key: 'deny', detail: 'no layer declares one' });
  if (seen.some((s) => s.mode === 'bypassPermissions') && seen.some((s) => s.denies)) {
    ctx.cnm(seen.find((s) => s.denies).at, 'whether deny rules still apply under bypassPermissions is not measured');
  }
}

export function scan(options) {
  const o = { scope: 'all', failOn: null, preset: null, failOnTemplates: false, ...options };
  const today = o.today ?? new Date().toISOString().slice(0, 10);
  let decisions;
  try {
    decisions = loadDecisions(o, today);
  } catch (e) {
    if (!(e instanceof DecisionError)) throw e;
    return buildReport({ o, today, stopped: e.message });
  }
  const { config, baseline, suppressions } = decisions;
  const preset = o.preset ?? config.preset ?? 'baseline';
  const effective = effectiveRules(preset, config, today);
  const ctx = createContext({
    rules: effective.rules,
    home: realOr(o.home),
    root: realOr(o.root),
    platform: o.platform ?? process.platform,
    uid: o.uid ?? process.getuid?.() ?? null,
    exampleRoots: [...EXAMPLE_ROOTS, ...(config.exampleRoots ?? [])],
  });
  ctx.settingsSeen = [];
  effective.notes.forEach((n) => ctx.note(n));
  for (const e of suppressions.filter((s) => s.expires < today)) ctx.note(`suppression of ${e.ruleId} owned by ${e.owner} expired on ${e.expires}; the finding applies again`);
  const age = baseline?.created ? (Date.parse(today) - Date.parse(baseline.created)) / 86_400_000 : 0;
  if (age > (config.baselineMaxAgeDays ?? 90)) ctx.note(`the baseline is ${Math.floor(age)} days old`);
  if (o.target) scanTree(ctx, o.target); else scanMachine(ctx, o.scope);
  judgeDenyCoverage(ctx);
  const results = ctx.results();
  const triage = (f) => accepted(f, { suppressions, baseline, today });
  return buildReport({ o, today, preset, effective, results, triage, failOn: o.failOn ?? config.failOn ?? 'high' });
}
