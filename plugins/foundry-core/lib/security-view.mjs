/**
 * `foundry security` (ADR-0005, DEC-6): what Foundry does, asks and misses, on one screen.
 *
 *   foundry security                  the decisions in effect, one row per category
 *   foundry security --table          every category at every level, with a label in each cell
 *   foundry security --explain <id>   one category at its four levels, with what each misses
 *
 * It reads and never writes. Levels come from `enforcement`; no key sets one category alone, and
 * the screen says so. A figure nobody measured is printed as "not measured".
 */
import fs from 'node:fs';
import path from 'node:path';
import { policyChain, gatePolicy, paths, overrideStatus } from './foundry.mjs';
import { BUILT_IN_GATES, readGateLog, classifyLine, summarise } from './gates-report.mjs';
import { loadLevels, derivedLevels, switchedOffBy, LEVEL_ORDER, CATEGORY_IDS } from './security-levels.mjs';
import { rulesFileOf, readRulesFile, expired } from './user-rules.mjs';

const USAGE = `usage: foundry security [--table | --explain ${CATEGORY_IDS.join('|')}] [--json]`;
export const MAX_LINES = 24;
export const MAX_WIDTH = 100;
const VERB = { deny: 'denies', ask: 'asks', record: 'records', off: 'off' };
const row = (cells, widths) => cells.map((c, i) => (i === cells.length - 1 ? c : c.padEnd(widths[i]))).join(' ').trimEnd();

/**
 * Where a key's value comes from. This tree has one layer, the project's config.json, so the
 * answer is `team` or `default`. The layered configuration (ADR-0006) answers the same question
 * for a key with `global`, `local` and a lock, and is passed in as `origin`.
 */
export function originInTeamFile(chain, key) {
  return chain.some((dir) => { try { return key in JSON.parse(fs.readFileSync(paths(dir).config, 'utf8')); } catch { return false; } }) ? 'team' : 'default';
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
    const cell = r.levels[level];
    const key = switchedOffBy(cfg, category.id, r.gates[0]);
    return { what: r.what, decision: key ? 'off' : cell.decision, label: cell.label, limit: cell.limit, ...(key && { switchedOffBy: key }) };
  });
  const label = rows.every((r) => r.decision === 'off') ? '-' : rows.find((r) => r.decision !== 'off').label;
  return { level, label, rows, does: rows.map((r) => `${r.what}: ${VERB[r.decision]}${r.switchedOffBy ? ` (${r.switchedOffBy})` : ''}`).join('; ') };
}

/** Everything the screen says, as data. */
export function securityState(root, { origin = originInTeamFile } = {}) {
  const loaded = loadLevels(BUILT_IN_GATES);
  if (loaded.error) return { error: loaded.error };
  const { table } = loaded;
  const policy = gatePolicy(root);
  const chain = policyChain(root);
  if (!policy) return { table, active: false };
  const { cfg } = policy;
  const levels = derivedLevels(table, cfg.enforcement);
  const from = origin(chain, 'enforcement');
  const log = readGateLog(policy.root);
  const counts = log.ok ? summarise(log.lines.map(classifyLine)).rules : null;
  const fired = (category) => {
    const ids = new Set(category.rows.flatMap((r) => r.gates));
    return (counts ?? []).filter((r) => ids.has(r.id)).reduce((n, r) => ({ denied: n.denied + r.blocked, asked: n.asked + r.escalated }), { denied: 0, asked: 0 });
  };
  const overrides = BUILT_IN_GATES.map((gate) => ({ gate, all: chain.map((dir) => overrideStatus(dir, gate)) }))
    .filter(({ all }) => all.every((s) => s.state === 'active')).map(({ gate, all }) => ({ gate, expires: all[0].entry.expires }));
  const files = chain.map(rulesFileOf).map(readRulesFile);
  return {
    table, active: true, enforcement: cfg.enforcement, origin: from,
    categories: table.categories.map((c) => ({ id: c.id, misses: c.misses, origin: from, ...categoryState(table, cfg, c, levels), ...(counts && { fired: fired(c) }) })),
    floors: cfg.enforcement === 'off' ? 'off' : cfg.secretScan === false ? 'secrets-off' : 'on',
    overrides,
    ownRules: { broken: files.some((f) => f.state === 'invalid' || f.state === 'unreadable'), count: files.flatMap((f) => f.rules).filter((r) => !expired(r)).length },
    ownKeys: { verifyOnStop: cfg.verifyOnStop, 'runtime.unsupported': cfg.runtime.unsupported, lateralStrike: cfg.lateralStrike },
    configUnreadable: chain.some(configUnreadable),
    unreadKey: chain.some((dir) => originInTeamFile([dir], 'securityLevels') === 'team'),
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
  'secrets-off': 'FLOOR OFF: credential writes pass, because secretScan is false in the team file',
  off: 'FLOOR OFF: nothing is checked, not even a write to Foundry\'s own configuration (enforcement: off)',
};

/** The screen: at most MAX_LINES lines of at most MAX_WIDTH characters. */
export function renderScreen(state) {
  if (!state.active) return ['foundry security | gates OFF: this project has no .foundry/ folder; run foundry init'];
  const widths = [11, 8, 7, 44, 8];
  const lines = [
    `foundry security | gates ${state.enforcement === 'off' ? 'OFF' : 'ON'} (enforcement: ${state.enforcement}, ${state.origin})`,
    row(['category', 'level', 'origin', 'what Foundry does', 'label', 'does NOT catch'], widths),
    ...state.categories.map((c) => {
      const verbs = [...new Set((c.rows ?? []).map((r) => r.decision))];
      const does = !c.rows.length ? 'nothing' : verbs.length === 1 && c.rows.length > 1 && c.id === 'connectors' ? `MCP calls that send or cannot be undone: ${VERB[verbs[0]]}`
        : c.id === 'fileWrites' ? `protected paths: ${VERB[c.rows[0].decision]}; unread files: ${VERB[c.rows[1].decision]}` : `${c.rows[0].what}: ${VERB[c.rows[0].decision]}`;
      return row([c.id, c.level, c.origin, does, c.label, c.misses], widths);
    }),
    '',
    ...labelled('floors', FLOORS[state.floors]),
    ...labelled('overrides', state.overrides.length ? `${state.overrides.length} active: ${state.overrides.slice(0, 2).map((o) => `${o.gate} until ${o.expires}`).join(', ')}` : 'none active'),
    ...labelled('your rules', state.ownRules.broken ? 'the rules file cannot be applied, so every write and shell command is denied: foundry rules check' : state.ownRules.count ? `${state.ownRules.count} in force: foundry rules list` : 'none: foundry rules example prints a file to start from'),
    ...labelled('asks', 'become denials in headless runs and for commands a skill injects while loading'),
    ...labelled('not levels', Object.entries(state.ownKeys).map(([k, v]) => `${k}: ${v === true ? 'on' : v === false ? 'off' : v}`).join(', ')),
    ...labelled('fired', state.categories[0].fired ? `in this log: ${state.categories.map((c) => `${c.id} ${c.fired.denied + c.fired.asked}`).join(', ')}` : 'not measured: this project has no log of gate events yet'),
    ...labelled('levels', 'follow enforcement. No setting changes one category alone; --table shows what each level means'),
    ...(state.configUnreadable ? labelled('WARNING', 'config.json is there and cannot be read as JSON: its settings are not in effect') : []),
    ...(state.unreadKey ? labelled('WARNING', 'securityLevels is written in config.json and no gate reads it: the levels above are the ones in effect') : []),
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

/** Run `foundry security <args>`; returns 0 printed, 1 a key nobody reads or a usage error, 2 could not measure. */
export function securityCommand(args, { root, out = console.log, errOut = console.error, origin } = {}) {
  const json = args.includes('--json');
  const [flag, id, ...more] = args.filter((a) => a !== '--json');
  const valid = flag === undefined || (flag === '--table' && id === undefined) || (flag === '--explain' && CATEGORY_IDS.includes(id) && !more.length);
  if (!valid) { errOut(USAGE); return 1; }
  const state = securityState(root, { origin });
  if (state.error) { out(json ? JSON.stringify({ status: 'could-not-measure', reason: state.error }) : `could-not-measure: ${state.error}`); return 2; }
  const { table, ...rest } = state;
  if (json) out(JSON.stringify(flag === '--table' ? { levels: table.levels, categories: table.categories } : flag ? table.categories.find((c) => c.id === id) : { status: 'measured', ...rest }, null, 2));
  else out((flag === '--table' ? renderTable(table) : flag ? renderExplain(table, id) : renderScreen(state)).join('\n'));
  return state.unreadKey ? 1 : 0;
}

/** One `foundry doctor` line, with the first eight lines of the screen under it (ADR-0005, decision 10). */
export function doctorSecurityCheck(root) {
  const state = securityState(root);
  if (state.error) return { status: 'cnm', label: `security levels: could-not-measure (${state.error})`, detail: '' };
  return { status: 'note', label: 'security levels in effect (all of it: foundry security)', detail: renderScreen(state).slice(0, 8).join('\n') };
}
