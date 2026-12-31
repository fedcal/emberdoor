/**
 * Security levels as decisions over the registered gates (ADR-0005, ROADMAP M97, slice 0).
 *
 * `data/security-levels.json` says, for each gate and level, what happens to a call. This module is
 * the pure half: it checks that table, derives the level of each category from `enforcement`, and
 * answers with one decision for one gate. test/security-levels-equivalence.test.mjs runs the real hooks
 * and this resolver over the same configurations and fails on any difference.
 *
 * `securityLevels` in the configuration sets the level of one category; the others keep the level that
 * `enforcement` gives them. While that setting is absent the hooks do not open the table for a gate that
 * existed before it, so a project that sets nothing is decided by the same lines as ever.
 *
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORY_IDS, LEVEL_ORDER, levelOf } from './level-setting.mjs';

export { CATEGORY_IDS, LEVEL_ORDER, levelOf };

export const LEVELS_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'security-levels.json');
const DECISIONS = Object.freeze(['deny', 'ask', 'record', 'off']);
const LABELS = Object.freeze(['enforced', 'partial', 'advisory']);
const STOPS = new Set(['deny', 'ask']);

const sameList = (a, b) => Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i]);

function cellProblems(at, row) {
  const problems = [];
  LEVEL_ORDER.forEach((level, i) => {
    const cell = row.levels?.[level];
    if (!cell) { problems.push(`${at}: no cell at "${level}"`); return; }
    if (!DECISIONS.includes(cell.decision)) problems.push(`${at} at "${level}": no decision`);
    if (!LABELS.includes(cell.label)) problems.push(`${at} at "${level}": no label`);
    if (!cell.limit) problems.push(`${at} at "${level}": does not say what it misses`);
    if (cell.decision === 'record' && cell.label !== 'advisory') problems.push(`${at} at "${level}": a cell that only records is advisory`);
    const next = row.levels?.[LEVEL_ORDER[i + 1]];
    if (cell.decision === 'off' && next && STOPS.has(next.decision)) problems.push(`${at} at "${level}": off directly below "${next.decision}"; it must record`);
  });
  return problems;
}

/** Every reason the table cannot be used. `registered` is the list of gate ids the hooks can record. */
export function levelsProblems(table, registered) {
  if (table === null || typeof table !== 'object') return ['the table is not a JSON object'];
  const problems = [];
  if (!sameList(table.levels, LEVEL_ORDER)) problems.push(`"levels" must be ${LEVEL_ORDER.join(', ')}, in that order`);
  const categories = Array.isArray(table.categories) ? table.categories : [];
  if (!sameList(categories.map((c) => c.id), CATEGORY_IDS)) problems.push(`"categories" must be ${CATEGORY_IDS.join(', ')}`);
  for (const mode of ['gate', 'warn']) {
    for (const id of CATEGORY_IDS) if (!LEVEL_ORDER.includes(table.derivation?.[mode]?.[id])) problems.push(`derivation "${mode}" gives no level to ${id}`);
  }
  const placed = new Map();
  const place = (gates, set) => (gates ?? []).forEach((g) => placed.set(g, [...(placed.get(g) ?? []), set]));
  for (const c of categories) {
    if (!c.rows?.length) problems.push(`${c.id}: no row`);
    for (const row of c.rows ?? []) problems.push(...cellProblems(`${c.id}, ${row.what}`, row));
    place([...new Set((c.rows ?? []).flatMap((r) => r.gates))], c.id);
  }
  (table.floors ?? []).forEach((f) => place(f.gates, 'floors'));
  (table.ownKey ?? []).forEach((k) => place(k.gates, 'own key'));
  for (const [gate, sets] of placed) {
    if (!registered.includes(gate)) problems.push(`"${gate}" is not a registered gate`);
    if (sets.length > 1) problems.push(`"${gate}" is in ${sets.join(' and ')}`);
  }
  for (const gate of registered) if (!placed.has(gate)) problems.push(`the registered gate "${gate}" has no place in the table`);
  return problems;
}

/** `{ table }` or `{ error }`. A table with a problem is not used in part. */
export function loadLevels(registered, file = LEVELS_FILE) {
  let table;
  try { table = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) { return { error: `the table of levels cannot be read (${err.code ?? err.name})` }; }
  const problems = levelsProblems(table, registered);
  return problems.length ? { error: `the table of levels cannot be used: ${problems.join('; ')}` } : { table };
}

/** The level of each category under `enforcement` (R1). Null under "off", where no level applies. */
export function derivedLevels(table, enforcement) {
  if (enforcement === 'off') return null;
  return { ...table.derivation[enforcement === 'warn' ? 'warn' : 'gate'] };
}

/** The level of each category in effect: the one `securityLevels` sets, else the derived one (R3). Null under "off". */
export function levelsInEffect(table, cfg) {
  const derived = derivedLevels(table, cfg.enforcement);
  if (!derived) return null;
  return Object.fromEntries(CATEGORY_IDS.map((id) => [id, cfg.securityLevels?.[id] === undefined ? derived[id] : levelOf(cfg.securityLevels[id])]));
}

/**
 * The configuration key that is an off for one gate, when it says so (R6). A level set for the category is the
 * stricter of the two statements, so the flag then has no effect.
 */
export function switchedOffBy(cfg, category, gate) {
  if (cfg.securityLevels?.[category] !== undefined) return null;
  if (category === 'secrets' && cfg.secretScan === false) return 'secretScan';
  if (gate === 'read-before-write' && cfg.readBeforeWrite === false) return 'readBeforeWrite';
  if (category === 'connectors' && cfg.connectors?.gate === false) return 'connectors.gate';
  return null;
}

/**
 * What happens to a call that `gate` detects: `deny`, `ask`, `record` or `off`.
 *
 * @param {object} table  from loadLevels()
 * @param {object} cfg    the configuration in effect (gatePolicy().cfg)
 * @param {{ gate: string, class?: string, override?: boolean, canAsk?: boolean, pinned?: string[] }} call
 *        `class`: of a connector call. `override`: an active, unexpired override names the gate.
 *        `canAsk`: false where a question cannot be shown, so an ask is a denial.
 *        `pinned`: the flags a person wrote as `true` (gatePolicy().pinned): they hold their gate at `standard` (R5).
 * @returns {string|null} null when the gate has its own key, or the class has no row
 */
export function decisionFor(table, cfg, { gate, class: cls, override = false, canAsk = true, pinned = [] }) {
  const shown = (decision) => (decision === 'ask' && !canAsk ? 'deny' : decision);
  const floor = table.floors.find((f) => f.gates.includes(gate));
  if (cfg.enforcement === 'off') return shown(floor?.off ?? 'off');
  if (floor) return shown(floor[cfg.enforcement === 'warn' ? 'warn' : 'gate']);
  const levels = levelsInEffect(table, cfg);
  for (const category of table.categories) {
    const row = category.rows.find((r) => r.gates.includes(gate) && (!r.class || r.class === cls));
    if (!row) continue;
    if (switchedOffBy(cfg, category.id, gate)) return 'off';
    const held = gate === 'read-before-write' && pinned.includes('readBeforeWrite') && levels[category.id] === 'relaxed';
    const cell = row.levels[held ? 'standard' : levels[category.id]];
    return override && row.override && cell.override !== false ? 'off' : shown(cell.decision);
  }
  return null;
}

const rowOf = (table, gate, cls) => {
  const wanted = (r) => r.gates.includes(gate) && (!r.class || r.class === cls);
  const category = table.categories.find((c) => c.rows.some(wanted));
  return category ? { category, row: category.rows.find(wanted) } : null;
};
const UNREADABLE = Object.freeze({ decision: 'deny', override: false, level: 'locked', category: null });

/**
 * What the level of a category makes of one gate, for a hook: `{ decision, override, level, category }`. `override`: is
 * one honoured? Null when the project sets no level for the category: the hook then decides as it always did. With
 * `always`, for a gate that was built after the levels, the level that `enforcement` gives is used instead of null.
 * A table that cannot be read denies: the project asked for a level nobody can look up.
 */
export function levelFor(policy, gate, { class: cls, always = false } = {}) {
  const { cfg, pinned = [], unread = false } = policy;
  if (cfg.enforcement === 'off' || (!always && !cfg.securityLevels)) return null;
  const table = readTable();
  if (!table) return cfg.securityLevels ? UNREADABLE : null;
  const found = rowOf(table, gate, cls);
  if (!found || (!always && cfg.securityLevels[found.category.id] === undefined)) return null;
  const { category: { id }, row } = found;
  const level = levelsInEffect(table, cfg)[id];
  return { decision: decisionFor(table, cfg, { gate, class: cls, pinned }), override: Boolean(row.override) && row.levels[level].override !== false, level, category: id, unread };
}

let cached;
function readTable() {
  if (cached === undefined) { try { cached = JSON.parse(fs.readFileSync(LEVELS_FILE, 'utf8')); } catch { cached = null; } }
  return cached;
}

/** The sentence a denial or a question ends with when a level decided it. */
export const levelNote = ({ category, level, override, unread }) => (unread
  ? `The team's config.json cannot be read, so the security level for \`${category}\` is \`${level}\` until a person repairs the file. \`emberdoor doctor\` names it.`
  : category
  ? `This project's security level for \`${category}\` is \`${level}\`${override ? '' : ', and no override opens it'}. A person changes a level, in the configuration.`
  : 'The table of security levels cannot be read, so the strictest answer holds. Reinstall Emberdoor to restore it.');
