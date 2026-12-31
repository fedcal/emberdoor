/**
 * `emberdoor config show` and the configuration-layer lines of `emberdoor doctor` (ROADMAP M95,
 * ADR-0006 K8). Both print the same report, built by configLayers() in lib/emberdoor.mjs:
 *
 *   loosened   a gate key whose value in effect is less strict than the team's, because a
 *              personal layer set it. Allowed for a key the team does not lock; always printed.
 *   refused    a personal value Emberdoor does not apply: below a lock, of the wrong type, unknown,
 *              or overridden by the managed file. The file disagrees with the policy: a failure.
 *   shadowed   a value that loses by precedence and needs no action. Never a failure.
 *
 * Exit codes of `config show`: 0 every layer file that exists was read and nothing was refused;
 * 1 a value was refused, a lock is wrong, a tracked local file is being ignored, something made
 * Emberdoor hold the stricter side, or `--strict` and a key is loosened; 2 a layer file exists and
 * could not be read. 2 wins over 1.
 *
 * Both answer for a session that starts now. In a session already open, a personal value that
 * appeared after its start is held back (lib/layer-session.mjs); no command can see that session.
 *
 * Read-only: no command here writes a layer (fact-0025).
 */
import path from 'node:path';
import { configLayers, KERNEL_CONFIG_KEYS } from './emberdoor.mjs';
import { KERNEL_KEYS, pluginKeyEntries } from './config-keys.mjs';
import { loadPluginConfigKeys } from './plugin-config.mjs';

export const CONFIG_SHOW_FORMAT = 1;
const toPosix = (p) => String(p).split(path.sep).join('/');

/** The report for `root`, with the keys enabled plugins declare added to the registry. */
export function layerReport(root, { enabled = null, pluginsDir, layerOptions } = {}) {
  const owned = loadPluginConfigKeys({ enabled, reserved: KERNEL_CONFIG_KEYS, ...(pluginsDir ? { pluginsDir } : {}) });
  const declarations = Object.entries(owned.namespaces).map(([namespace, d]) => ({ namespace, keys: d.keys }));
  const registry = [...KERNEL_KEYS, ...pluginKeyEntries(declarations)];
  const report = configLayers(root, { registry, pluginIssues: owned.issuesFor, layerOptions, asNewSession: true });
  const refused = [
    ...report.keys.flatMap((k) => k.refused.map((r) => ({ key: k.key, ...r }))),
    // A personal key no registry entry covers is not applied by anything: the file is wrong.
    ...report.keys.filter((k) => k.unknown && ['local', 'global', 'managed'].includes(k.origin)).map((k) => ({ key: k.key, layer: k.origin, value: k.value, reason: 'not a setting Emberdoor or an enabled plugin reads' })),
    ...report.issues.filter((i) => !/unknown setting/.test(i.message)).map((i) => ({ key: null, layer: i.layer, value: undefined, reason: i.message })),
  ];
  const summary = {
    loosened: report.keys.filter((k) => k.loosened).length,
    refused: refused.length,
    shadowed: report.keys.reduce((n, k) => n + k.shadowed.length, 0),
    unreadable: report.layers.filter((l) => l.state === 'unreadable' || (l.state === 'ignored' && l.tracked === null)).length,
    tracked: report.layers.filter((l) => l.state === 'ignored' && l.tracked === true).length,
  };
  return { ...report, refused, summary, root };
}

const show = (v) => {
  if (v === undefined) return '(unset)';
  if (Array.isArray(v)) return `${v.length} entr${v.length === 1 ? 'y' : 'ies'}`;
  const text = JSON.stringify(v);
  return text.length > 40 ? `${text.slice(0, 37)}...` : text;
};

function noteOf(row) {
  const parts = [];
  if (row.loosened) parts.push(`loosened: team ${show(row.team)}`);
  for (const r of row.refused) parts.push(`refused: ${r.layer} ${show(r.value)} (${r.reason})`);
  for (const s of row.shadowed) parts.push(`shadowed: ${s.layer} ${show(s.value)}`);
  return parts.join('; ');
}

const lockOf = (row) => (row.lock === 'min' ? `min ${show(row.floor)}` : row.lock);

export function exitCodeOf(report, { strict = false } = {}) {
  if (report.summary.unreadable) return 2;
  if (report.summary.refused || report.summary.tracked || report.lockIssues.length || report.uncertain.length) return 1;
  if (strict && report.summary.loosened) return 1;
  return 0;
}

function printText(report, { origin }) {
  const rel = (file) => { const r = path.relative(report.root, file); return r && !r.startsWith('..') && !path.isAbsolute(r) ? toPosix(r) : file; };
  const out = ['layers'];
  for (const l of report.layers) out.push(`  ${l.layer.padEnd(8)}${rel(l.file)}   ${l.state}${l.reason ? ` (${l.reason})` : ''}`);
  out.push(`governing directories: ${report.governing.length}`, '');
  const rows = report.keys.filter((k) => !k.unknown || ['local', 'global', 'managed'].includes(k.origin));
  const cols = origin ? ['key', 'value', 'origin', 'lock', 'note'] : ['key', 'value'];
  const cells = rows.map((k) => (origin ? [k.key, show(k.value), k.origin, lockOf(k), noteOf(k)] : [k.key, show(k.value)]));
  const width = cols.map((c, i) => Math.max(c.length, ...cells.map((r) => r[i].length)));
  const line = (r) => r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(width[i] + 2))).join('').trimEnd();
  out.push(line(cols), ...cells.map(line), '');
  for (const r of report.refused.filter((x) => x.key === null)) out.push(`refused: ${r.layer}: ${r.reason}`);
  for (const issue of report.lockIssues) out.push(`lock: ${issue}`);
  for (const why of report.uncertain) out.push(`held: ${why}`);
  const s = report.summary;
  out.push(`loosened: ${s.loosened}   refused: ${s.refused}   shadowed: ${s.shadowed}   unreadable layers: ${s.unreadable}   tracked local file ignored: ${s.tracked}`);
  return out.join('\n');
}

/** `emberdoor config show [--origin] [--strict] [--json]`. Returns the exit code. */
export function configCommand(args, { root, enabled = null, pluginsDir, log = console.log, error = console.error } = {}) {
  const [sub, ...rest] = args;
  if (sub !== 'show') { error('usage: emberdoor config show [--origin] [--strict] [--json]'); return 1; }
  const known = new Set(['--origin', '--strict', '--json']);
  const bad = rest.find((a) => !known.has(a));
  if (bad) { error(`unknown option ${bad}\nusage: emberdoor config show [--origin] [--strict] [--json]`); return 1; }
  const opt = { origin: rest.includes('--origin'), strict: rest.includes('--strict'), json: rest.includes('--json') };
  let report;
  try { report = layerReport(root, { enabled, pluginsDir }); } catch (err) {
    error(`could-not-measure: the configuration layers could not be resolved (${err.code || err.message}).`);
    return 2;
  }
  const code = exitCodeOf(report, opt);
  if (opt.json) {
    log(JSON.stringify({
      format: CONFIG_SHOW_FORMAT,
      layers: report.layers.map(({ layer, file, state, reason }) => ({ layer, file, state, ...(reason ? { reason } : {}) })),
      governing: report.governing,
      keys: report.keys.map((k) => ({ key: k.key, kind: k.kind, value: k.value ?? null, origin: k.origin, lock: k.lock, ...(k.lock === 'min' ? { floor: k.floor } : {}), loosened: k.loosened, refused: k.refused, shadowed: k.shadowed })),
      refused: report.refused.map((r) => ({ key: r.key, layer: r.layer, reason: r.reason })),
      lockIssues: report.lockIssues,
      uncertain: report.uncertain,
      summary: report.summary,
      exitCode: code,
    }, null, 2));
  } else {
    log(printText(report, opt));
  }
  return code;
}

/**
 * The doctor lines about the layers: one per layer file that is not simply absent or read, one per
 * loosened key (a note: allowed, but said on every run), one per refused value (a failure), a
 * failure naming a tracked local file, and could-not-measure for a layer that cannot be read.
 */
export function doctorLayerChecks(report) {
  const checks = [];
  for (const l of report.layers.filter((x) => x.layer !== 'team')) {
    if (l.state === 'ok') checks.push({ status: 'ok', label: `configuration layer ${l.layer}: read from ${l.file}`, detail: '' });
    else if (l.state === 'ignored' && l.tracked === true) checks.push({ status: 'fail', label: `configuration layer local: ${l.file} is tracked by git and is being ignored`, detail: l.reason });
    else if (l.state === 'ignored' || l.state === 'unreadable') checks.push({ status: 'cnm', label: `configuration layer ${l.layer}: could-not-measure — ${l.file} ${l.reason}`, detail: l.layer === 'managed' ? 'every gate setting is held at its strictest value until the file can be read' : 'the layer contributes nothing until the file can be read' });
  }
  for (const k of report.keys.filter((x) => x.loosened)) {
    checks.push({ status: 'note', label: `configuration: "${k.key}" is ${show(k.value)} from the ${k.origin} layer, looser than the team's ${show(k.team)}`, detail: '' });
  }
  for (const k of report.keys.filter((x) => x.overruled !== undefined)) {
    checks.push({ status: 'note', label: `configuration: "${k.key}" is ${show(k.value)} from the team's file, looser than your own ${show(k.overruled)}`, detail: '' });
  }
  for (const r of report.refused) {
    checks.push({ status: 'fail', label: r.key ? `configuration: the ${r.layer} layer sets "${r.key}" to ${show(r.value)}, which is not applied: ${r.reason}` : `configuration: ${r.reason}`, detail: '' });
  }
  for (const issue of [...report.lockIssues, ...report.uncertain]) checks.push({ status: 'fail', label: `configuration: ${issue}`, detail: '' });
  return checks;
}
