/**
 * `emberdoor security` (ADR-0005, DEC-6): what Emberdoor does, asks and misses, on one screen.
 *
 *   emberdoor security                  the decisions in effect, one row per category
 *   emberdoor security --table          every category at every level, with a label in each cell
 *   emberdoor security --explain <id>   one category at its four levels, with what each misses
 *
 * It reads and never writes. A category has the level `securityLevels` sets, else the one `enforcement`
 * gives it. A figure nobody measured is printed as "not measured".
 */
import fs from 'node:fs';
import path from 'node:path';
import { configIssues, configLayers, policyChain, gatePolicy, paths, overrideStatus } from './emberdoor.mjs';
import { BUILT_IN_GATES, readGateLog, classifyLine, summarise } from './gates-report.mjs';
import { levelChangeLine } from './level-log.mjs';
import { secretsScanned } from './write-rules.mjs';
import { loadLevels, levelsInEffect, switchedOffBy, LEVEL_ORDER, CATEGORY_IDS } from './security-levels.mjs';

const USAGE = `usage: emberdoor security [--table | --explain ${CATEGORY_IDS.join('|')}] [--json]`;
export const MAX_LINES = 24;
export const MAX_WIDTH = 100;
const VERB = { deny: 'denies', ask: 'asks', record: 'records', off: 'off' };
const row = (cells, widths) => cells.map((c, i) => (i === cells.length - 1 ? c : c.padEnd(widths[i]))).join(' ').trimEnd();

/** `(category) => layer`: which layer gives the category its level (ADR-0006). */
function originsOf(root) {
  const rows = new Map(configLayers(root, { asNewSession: true }).keys.map((k) => [k.key, k.origin]));
  return (id) => { const own = rows.get(`securityLevels.${id}`); return own && own !== 'default' ? own : rows.get('enforcement') ?? 'default'; };
}

/** Is a config.json there that cannot be read as JSON? The gates then use the default settings. */
function configUnreadable(dir) {
  try { JSON.parse(fs.readFileSync(paths(dir).config, 'utf8')); return false; } catch (err) { return err.code !== 'ENOENT'; }
}

/** What one category does now, grouped by decision: "protected paths: asks". */
function categoryState(table, cfg, category, levels) {
  if (!levels) return { level: 'off', label: '-', does: 'nothing: enforcement is off', rows: [] };
  const level = levels[category.id];
  const rows = category.rows.filter((r) => !r.when).map((r) => {
    const key = switchedOffBy(cfg, category.id, r.gates[0]);
    const cell = r.levels[level];
    return { what: r.what, decision: key ? 'off' : cell.decision, label: cell.label, limit: cell.limit, ...(key && { switchedOffBy: key }) };
  });
  const label = rows.every((r) => r.decision === 'off') ? '-' : rows.find((r) => r.decision !== 'off').label;
  return { level, label, rows, does: rows.map((r) => `${r.what}: ${VERB[r.decision]}${r.switchedOffBy ? ` (${r.switchedOffBy})` : ''}`).join('; ') };
}

/** Everything the screen says, as data. */
export function securityState(root) {
  const loaded = loadLevels(BUILT_IN_GATES);
  if (loaded.error) return { error: loaded.error };
  const { table } = loaded;
  const policy = gatePolicy(root, { asNewSession: true });
  const chain = policyChain(root);
  if (!policy) return { table, active: false };
  const { cfg } = policy;
  const levels = levelsInEffect(table, cfg);
  const from = originsOf(root);
  const log = readGateLog(policy.root);
  const counts = log.ok ? summarise(log.lines.map(classifyLine)).rules : null;
  const fired = (category) => {
    const ids = new Set(category.rows.flatMap((r) => r.gates));
    return (counts ?? []).filter((r) => ids.has(r.id)).reduce((n, r) => ({ denied: n.denied + r.blocked, asked: n.asked + r.escalated }), { denied: 0, asked: 0 });
  };
  const overrides = BUILT_IN_GATES.map((gate) => ({ gate, all: chain.map((dir) => overrideStatus(dir, gate)) }))
    .filter(({ all }) => all.every((s) => s.state === 'active')).map(({ gate, all }) => ({ gate, expires: all[0].entry.expires }));
  return {
    table, active: true, enforcement: cfg.enforcement, origin: from(null),
    categories: table.categories.map((c) => ({ id: c.id, misses: c.misses, origin: from(c.id), ...categoryState(table, cfg, c, levels), ...(counts && { fired: fired(c) }) })),
    floors: cfg.enforcement === 'off' ? 'off' : !secretsScanned(cfg) ? 'secrets-off' : 'on',
    overrides,
    ownKeys: { verifyOnStop: cfg.verifyOnStop, 'runtime.unsupported': cfg.runtime.unsupported, lateralStrike: cfg.lateralStrike },
    configUnreadable: chain.some(configUnreadable),
    issues: configIssues(root).filter((i) => i.includes('securityLevels')),
  };
}

/** Break `text` after `width` characters, at a space, with later lines indented by `indent`. */
function wrap(text, width, indent) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && last.length + 1 + word.length > width) lines.push(word); else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines.map((l, i) => (i ? ' '.repeat(indent) + l : l));
}
const labelled = (name, text) => wrap(text, MAX_WIDTH - 12, 12).map((l, i) => (i ? l : name.padEnd(12) + l));

const FLOORS = {
  on: 'always on: its own configuration is asked or denied, credential writes and unreadable calls are denied',
  'secrets-off': 'FLOOR OFF: credential writes pass, because secretScan is false',
  off: 'FLOOR OFF: credential writes pass (enforcement: off); its own configuration is still asked or denied',
};

/** The screen: at most MAX_LINES lines of at most MAX_WIDTH characters. */
export function renderScreen(state) {
  if (!state.active) return ['emberdoor security | gates OFF: this project has no .emberdoor/ folder; run emberdoor init'];
  const widths = [11, 8, 7, 44, 8];
  const lines = [
    `emberdoor security | gates ${state.enforcement === 'off' ? 'OFF' : 'ON'} (enforcement: ${state.enforcement}, ${state.origin})`,
    row(['category', 'level', 'origin', 'what Emberdoor does', 'label', 'does NOT catch'], widths),
    ...state.categories.map((c) => {
      const [first, second] = c.rows;
      const does = !c.rows.length ? 'nothing' : c.id === 'connectors' && first.decision === second.decision ? `MCP calls that send or cannot be undone: ${VERB[first.decision]}`
        : c.id === 'fileWrites' ? `protected paths: ${VERB[c.rows[0].decision]}; unread files: ${VERB[c.rows[1].decision]}` : `${c.rows[0].what}: ${VERB[c.rows[0].decision]}`;
      return row([c.id, c.level, c.origin, does, c.label, c.misses], widths);
    }),
    '',
    ...labelled('floors', FLOORS[state.floors]),
    ...labelled('overrides', state.overrides.length ? `${state.overrides.length} active: ${state.overrides.slice(0, 2).map((o) => `${o.gate} until ${o.expires}`).join(', ')}` : 'none active'),
    ...labelled('asks', 'become denials in headless runs and for commands a skill injects while loading'),
    ...labelled('not levels', Object.entries(state.ownKeys).map(([k, v]) => `${k}: ${v === true ? 'on' : v === false ? 'off' : v}`).join(', ')),
    ...labelled('fired', state.categories[0].fired ? `in this log: ${state.categories.map((c) => `${c.id} ${c.fired.denied + c.fired.asked}`).join(', ')}` : 'not measured: this project has no log of gate events yet'),
    ...labelled('levels', 'follow enforcement, unless securityLevels sets a category; --table shows what each level means'),
    ...(state.configUnreadable ? labelled('WARNING', 'config.json is there and cannot be read as JSON: its settings are not in effect') : []),
    ...(state.issues.length ? labelled('WARNING', `securityLevels has ${state.issues.length} mistake${state.issues.length === 1 ? '' : 's'}: emberdoor doctor names each one`) : []),
  ];
  return lines;
}

/** Do two levels decide the same in every row? Then the name promises more than the gates do. */
const sameDecisions = (table, a, b) => table.categories.every((c) => c.rows.every((r) => r.levels[a].decision === r.levels[b].decision && r.levels[a].override === r.levels[b].override));

/** Every category at every level, one label per cell. */
export function renderTable(table) {
  const cell = ({ decision, override, label }) => `${decision}${override === false ? '*' : ''} ${label}`;
  const widths = [46, 16, 16, 16, 16];
  return [
    row(['category: what is detected', ...LEVEL_ORDER], widths),
    ...table.categories.flatMap((c) => c.rows.map((r) => row([`${c.id}: ${r.what}`, ...LEVEL_ORDER.map((l) => cell(r.levels[l]))], widths))),
    '* no override is honoured',
    '',
    ...LEVEL_ORDER.flatMap((l, i) => labelled(l, table.meaning[l] + (i && sameDecisions(table, l, LEVEL_ORDER[i - 1]) ? ` No gate here tells it from ${LEVEL_ORDER[i - 1]}: every decision is the same.` : ''))),
  ];
}

export function renderExplain(table, id) {
  const c = table.categories.find((x) => x.id === id);
  return [`${c.id}: guards ${c.guards}`, ...c.rows.flatMap((r) => ['', `${r.what} (${r.gates.join(', ')}; ${r.hook})`,
    ...LEVEL_ORDER.flatMap((l) => wrap(`${VERB[r.levels[l].decision]}${r.levels[l].override === false ? ', and no override is honoured' : ''}. ${r.levels[l].label}. Misses: ${r.levels[l].limit}.`, MAX_WIDTH - 12, 12).map((t, i) => (i ? t : `  ${l.padEnd(10)}${t}`)))]),
  '', 'How often each level stops harmless work: not measured'];
}

/** Run `emberdoor security <args>`; returns 0 printed, 1 a mistake in securityLevels or a usage error, 2 could not measure. */
export function securityCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const json = args.includes('--json');
  const [flag, id, ...more] = args.filter((a) => a !== '--json');
  const valid = flag === undefined || (flag === '--table' && id === undefined) || (flag === '--explain' && CATEGORY_IDS.includes(id) && !more.length);
  if (!valid) { errOut(USAGE); return 1; }
  const state = securityState(root);
  if (state.error) { out(json ? JSON.stringify({ status: 'could-not-measure', reason: state.error }) : `could-not-measure: ${state.error}`); return 2; }
  const { table, ...rest } = state;
  if (json) out(JSON.stringify(flag === '--table' ? { levels: table.levels, categories: table.categories } : flag ? table.categories.find((c) => c.id === id) : { status: 'measured', ...rest }, null, 2));
  else out((flag === '--table' ? renderTable(table) : flag ? renderExplain(table, id) : renderScreen(state)).join('\n'));
  return state.issues?.length ? 1 : 0;
}

/** One `emberdoor doctor` line, with the first eight lines of the screen under it (ADR-0005, decision 10). */
export function doctorSecurityCheck(root) {
  const state = securityState(root);
  if (state.error) return { status: 'cnm', label: `security levels: could-not-measure (${state.error})`, detail: '' };
  const screen = renderScreen(state).slice(0, 8);
  return { status: 'note', label: 'security levels in effect (all of it: emberdoor security)', detail: [...screen, ...(state.active ? [levelChangeLine(root)] : [])].join('\n') };
}
