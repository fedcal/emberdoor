/**
 * How strict an engagement is in this project (ROADMAP M110). Node standard library only.
 *
 * The values come from the scale (data/engagement-ceremonies.json); .emberdoor/engagement-rules.json, a
 * file a person writes, changes them. A key it does not know is a problem with the name of the key: a
 * misspelled rule would otherwise be a rule nobody applies.
 *
 *   loadRules(root)   { scale, values, overrides, problems }
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { config, paths } from './emberdoor.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { isObject, show } from './register-values.mjs';
import { loadScales, resolveScale } from './scales.mjs';

export const RULES_FILE = 'engagement-rules.json';
export const ceremonies = () => JSON.parse(fs.readFileSync(new URL('../data/engagement-ceremonies.json', import.meta.url), 'utf8')).values;
export const shippedScales = () => loadScales(fileURLToPath(new URL('../profiles/scales.json', import.meta.url))).scales;

/** Rules with no default: until a person chooses, what depends on them is not measured. */
const OPEN = Object.freeze({ overdueDays: { ok: (v) => Number.isInteger(v) && v >= 1, expected: 'a whole number of days, 1 or more', about: 'after how many days an unanswered hand-over is overdue' } });
export const openRules = () => OPEN;

function ownRules(root) {
  const file = path.join(paths(root).base, RULES_FILE);
  try {
    if (!entry(file)) return { own: {} };
    const own = JSON.parse(readText(file).replace(/^\uFEFF/, ''));
    return isObject(own) ? { own } : { own: {}, problem: 'must hold an object' };
  } catch (e) { return { own: {}, problem: `cannot be read (${e instanceof SyntaxError ? 'not JSON' : why(e)})` }; }
}

export function loadRules(root) {
  const { id: scale, issue } = resolveScale(shippedScales(), config(root).scale);
  const table = ceremonies();
  const { own, problem } = ownRules(root);
  const name = `.emberdoor/${RULES_FILE}`;
  const wrong = Object.entries(own).flatMap(([key, value]) => {
    if (Object.hasOwn(OPEN, key)) return OPEN[key].ok(value) ? [] : [`${name}: "${key}" must be ${OPEN[key].expected}, got ${show(value)}`];
    if (!Object.hasOwn(table, key)) return [`${name}: unknown rule "${key}": nothing reads it`];
    return table[key].choices.includes(value) ? [] : [`${name}: "${key}" must be ${table[key].choices.join(' or ')}, got ${show(value)}`];
  });
  const overrides = Object.entries(own).filter(([key, value]) => (Object.hasOwn(OPEN, key) ? OPEN[key].ok(value) : Object.hasOwn(table, key) && table[key].choices.includes(value)))
    .map(([key, value]) => ({ key, scale: table[key]?.[scale] ?? null, value }));
  return {
    scale,
    values: { ...Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v[scale]])), ...Object.fromEntries(overrides.map((o) => [o.key, o.value])) },
    overrides,
    problems: [...(issue ? [issue] : []), ...(problem ? [`${name} ${problem}`] : []), ...wrong],
  };
}
