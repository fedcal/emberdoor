/**
 * Security levels as decisions over the registered gates (ADR-0005, ROADMAP M97, slice 0).
 *
 * `data/security-levels.json` says, for each gate and level, what happens to a call. This module is
 * the pure half: it checks that table, derives the level of each category from `enforcement`, and
 * answers with one decision for one gate. No hook reads it. test/security-levels-equivalence.test.mjs
 * runs the real hooks and this resolver over the same configurations and fails on any difference,
 * which is the condition ADR-0005 sets before a hook may take its decision from here.
 *
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LEVELS_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'security-levels.json');
export const LEVEL_ORDER = Object.freeze(['relaxed', 'standard', 'strict', 'locked']);
export const CATEGORY_IDS = Object.freeze(['shell', 'git', 'network', 'fileWrites', 'secrets', 'connectors']);
const DECISIONS = Object.freeze(['deny', 'ask', 'record', 'off']);
const LABELS = Object.freeze(['enforced', 'partial', 'advisory']);
const STOPS = new Set(['deny', 'ask']);

/** The level a written value stands for. A word nobody knows is the strictest one (ADR-0005, R9). */
export const levelOf = (value) => (LEVEL_ORDER.includes(value) ? value : 'locked');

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

/** The configuration key that is an off for one gate, when it says so (R6). */
export function switchedOffBy(cfg, category, gate) {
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
 * @param {{ gate: string, class?: string, override?: boolean, canAsk?: boolean }} call
 *        `class`: of a connector call. `override`: an active, unexpired override names the gate.
 *        `canAsk`: false where a question cannot be shown, so an ask is a denial.
 * @returns {string|null} null when the gate has its own key, or the class has no row
 */
export function decisionFor(table, cfg, { gate, class: cls, override = false, canAsk = true }) {
  const shown = (decision) => (decision === 'ask' && !canAsk ? 'deny' : decision);
  if (cfg.enforcement === 'off') return 'off';
  const floor = table.floors.find((f) => f.gates.includes(gate));
  if (floor) return shown(floor[cfg.enforcement === 'warn' ? 'warn' : 'gate']);
  const levels = derivedLevels(table, cfg.enforcement);
  for (const category of table.categories) {
    const row = category.rows.find((r) => r.gates.includes(gate) && (!r.class || r.class === cls));
    if (!row) continue;
    if (switchedOffBy(cfg, category.id, gate)) return 'off';
    const cell = row.levels[levels[category.id]];
    return override && row.override && cell.override !== false ? 'off' : shown(cell.decision);
  }
  return null;
}
