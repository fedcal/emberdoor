/**
 * `emberdoor scan`: read an agent configuration, or a tree not yet installed, and say what it lets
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
import { EXAMPLE_ROOTS, LIMITS } from './limits.mjs';
import { startClock, TimeUp } from './clock.mjs';

const realOr = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

const FILES = { config: 'scan.json', baseline: 'scan-baseline.json', suppressions: 'scan-suppressions.json' };

/** Named on the command line, or else the user's own. Never the scanned project's unasked. */
function decisionFiles(o) {
  const own = (name) => path.join(o.home, '.emberdoor', name);
  return {
    config: o.configFile ?? own(FILES.config),
    baseline: o.noBaseline ? null : o.baselineFile ?? own(FILES.baseline),
    suppressions: o.suppressionsFile ?? own(FILES.suppressions),
  };
}

function loadDecisions(o, today) {
  const files = decisionFiles(o);
  const config = loadConfig(files.config, { today, required: Boolean(o.configFile) });
  return {
    files,
    config,
    baseline: loadBaseline(files.baseline, Boolean(o.baselineFile)),
    suppressions: loadSuppressions(files.suppressions, { today, maxDays: config.suppressionMaxDays, required: Boolean(o.suppressionsFile) }),
  };
}

/** The project's decision files that exist and are not in use: said, so the choice is visible. */
function unapplied(ctx, o, files) {
  const dir = path.join(o.target ?? o.root, '.emberdoor');
  const used = new Set(Object.values(files).filter(Boolean).map(realOr));
  const flags = { config: '--config', baseline: '--baseline', suppressions: '--suppressions' };
  for (const [kind, name] of Object.entries(FILES)) {
    const file = path.join(dir, name);
    if (fs.existsSync(file) && !used.has(realOr(file))) ctx.note(`.emberdoor/${name} of the scanned project is not applied; name it with ${flags[kind]} if you trust this checkout`);
  }
}

/**
 * How file permissions are read, or null where the bits mean nothing. The bits come from the disk of
 * the machine that runs the scan, so naming another platform does not make them readable on Windows.
 */
export function permissionReader(o, host = process.platform) {
  if ((o.platform ?? host) === 'win32') return null;
  if (o.permissionsOf) return o.permissionsOf;
  return host === 'win32' ? null : (file) => fs.statSync(file);
}

/** Said once for the whole scan, not once per script. Called after the ledger, which it must not silence. */
function sayUnreadPermissions(ctx, layer) {
  const [ruleId] = ctx.unreadPermissionRules();
  if (ruleId) ctx.cnm({ layer, path: '.' }, 'file permissions were not checked: on Windows the mode bits do not say who may write or run a file', ruleId);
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
  const { config, baseline, suppressions, files } = decisions;
  const preset = o.preset ?? config.preset ?? 'baseline';
  const effective = effectiveRules(preset, config, today);
  const ctx = createContext({
    rules: effective.rules,
    home: realOr(o.home),
    root: realOr(o.root),
    permissionsOf: permissionReader(o),
    uid: o.uid ?? process.getuid?.() ?? null,
    exampleRoots: [...EXAMPLE_ROOTS, ...(config.exampleRoots ?? [])],
  });
  ctx.settingsSeen = [];
  effective.notes.forEach((n) => ctx.note(n));
  for (const e of suppressions.filter((s) => s.expires < today)) ctx.note(`suppression of ${e.ruleId} owned by ${e.owner} expired on ${e.expires}; the finding applies again`);
  const age = baseline?.created ? (Date.parse(today) - Date.parse(baseline.created)) / 86_400_000 : 0;
  if (age > (config.baselineMaxAgeDays ?? 90)) ctx.note(`the baseline is ${Math.floor(age)} days old`);
  unapplied(ctx, o, files);
  const timeMs = o.timeLimitMs ?? LIMITS.timeMs;
  startClock(timeMs);
  try {
    if (o.target) scanTree(ctx, o.target); else scanMachine(ctx, o.scope);
    judgeDenyCoverage(ctx);
  } catch (e) {
    if (!(e instanceof TimeUp)) throw e;
    ctx.cnm({ layer: o.target ? 'project' : o.scope, path: '.' }, `the time limit of ${Math.max(0, timeMs / 1_000)} s ran out; the rest was not judged`);
  }
  const ledger = ctx.ledger.settle(ctx);
  sayUnreadPermissions(ctx, o.target ? 'project' : o.scope);
  if (!ctx.judged && !ctx.cnmCount()) ctx.cnm({ layer: o.target ? 'project' : o.scope, path: '.' }, 'nothing to scan was found: no agent configuration was read');
  const results = ctx.results();
  const triage = (f) => accepted(f, { suppressions, baseline, today });
  const failOn = o.failOn ?? config.failOn ?? 'high';
  const report = buildReport({ o, today, preset, effective, results, triage, failOn, ledger });
  const decidedBy = o.configFile ? '--config' : Object.keys(config).length ? '~/.emberdoor/scan.json' : null;
  return { ...report, decidedBy };
}
