/**
 * `tokenBudgets` (M69): validation and the warn-only comparison. Imports nothing that reads the
 * configuration, so config() can use it.
 */
import { PRODUCT_NAMES, idAliases, idNamed } from './names.mjs';
import { shown, shownJson } from './write-rules.mjs';

/* --------------------------------------------------------------- budgets */

export const STOP_UNENFORCEABLE = 'mode "stop" is not supported: no hook is verified to stop a running wave or workflow in interactive and headless mode (ROADMAP §4.12 question 9). Use "warn".';

/** Validate one tokenBudgets block. Returns { budgets, issues }; a rejected entry is dropped, never ignored silently. */
export function validateTokenBudgets(value) {
  const issues = [];
  const budgets = {};
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { budgets, issues: ['config.json: "tokenBudgets" must be an object of { "<wave or workflow>": { "tokens": n, "mode": "warn" } }'] };
  }
  for (const [name, b] of Object.entries(value)) {
    if (name.startsWith('_')) continue;
    if (!b || typeof b !== 'object' || !Number.isFinite(b.tokens) || b.tokens <= 0) {
      issues.push(`config.json: tokenBudgets.${shown(name)}.tokens must be a positive number — entry ignored`);
    } else if (b.mode !== undefined && b.mode !== 'warn') {
      issues.push(`config.json: tokenBudgets.${shown(name)}: ${b.mode === 'stop' ? STOP_UNENFORCEABLE : `mode must be "warn", got ${shownJson(b.mode)}`} — entry ignored`);
    } else if (b.scope !== undefined && !['wave', 'workflow'].includes(b.scope)) {
      issues.push(`config.json: tokenBudgets.${shown(name)}.scope must be "wave" or "workflow" — entry ignored`);
    } else {
      budgets[name] = { tokens: b.tokens, mode: 'warn', scope: b.scope ?? 'wave' };
    }
  }
  return { budgets, issues };
}

/** One [name, budget] per scope and thing named, the lowest limit winning, in the order given. */
function lowestBudgets(budgets) {
  const lowest = new Map();
  for (const [name, b] of Object.entries(budgets)) {
    const id = `${b.scope} ${idNamed(PRODUCT_NAMES[0], name)}`;
    if (!lowest.has(id) || b.tokens < lowest.get(id)[1].tokens) lowest.set(id, [name, b]);
  }
  return [...lowest.values()];
}

/**
 * How much of each budget is used: measured usage labelled for it; with none, the caller's estimate,
 * called so; with neither, `used` and `basis` are null, which is not the same as 0.
 *
 * A wave or workflow named after the product is one thing under all of our names (names.mjs): its
 * usage is added up, and when several keys name it the lowest limit is the one that counts.
 */
export function budgetUse(budgets, summary, estimate = () => 0) {
  const total = (list) => list.reduce((a, b) => a + b, 0);
  return lowestBudgets(budgets).map(([name, b]) => {
    const names = [name, ...idAliases(name)];
    const table = b.scope === 'workflow' ? summary.byWorkflow : summary.byWave;
    const rows = names.map((n) => table[n]).filter(Boolean);
    const measured = rows.length ? total(rows.map((r) => r.input + r.output + r.cacheRead + r.cacheCreation)) : null;
    const used = measured ?? (total(names.map((n) => estimate(n, b))) || null);
    return { budget: name, scope: b.scope, used, limit: b.tokens, basis: measured !== null ? 'measured' : used === null ? null : 'estimated' };
  });
}

export const isPassed = (use) => use.used !== null && use.used > use.limit;
/** The budgets that were passed, each stating its basis. */
export const budgetWarnings = (...args) => budgetUse(...args).filter(isPassed);
