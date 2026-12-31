/**
 * How strict an engagement is in this project (ROADMAP M110, M111). Node standard library only.
 *
 * The values come from the scale, and the numbers from us (data/engagement-ceremonies.json);
 * .emberdoor/engagement-rules.json, a file a person writes, changes them. A key it does not know is a problem
 * with the name of the key: a misspelled rule would otherwise be a rule nobody applies.
 *
 *   loadRules(root)   { scale, values, matrix, overrides, removed, problems }
 *   describeRules()   { [rule]: { about, ok(value), must, ... } }
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { config, paths } from './emberdoor.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { isObject, show } from './register-values.mjs';
import { loadScales, resolveScale } from './scales.mjs';

export const RULES_FILE = 'engagement-rules.json';
const data = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
export const ceremonies = () => data('engagement-ceremonies.json').values;
export const reviewMatrix = () => data('review-matrix.json');
export const shippedScales = () => loadScales(fileURLToPath(new URL('../profiles/scales.json', import.meta.url))).scales;

/** Every rule a project may write, with what a value of it must be. */
export function describeRules() {
  const { values, numbers, lists } = data('engagement-ceremonies.json');
  const isList = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim() !== '');
  const each = (rows, more) => Object.entries(rows).filter(([k]) => k !== '_comment').map(([k, r]) => [k, { ...r, ...more(r) }]);
  return Object.fromEntries([
    ...each(values, (r) => ({ ok: (v) => r.choices.includes(v), must: r.choices.join(' or ') })),
    ...each(numbers, (r) => ({ ok: (v) => Number.isInteger(v) && v >= r.atLeast, must: `a whole number of ${r.unit}, ${r.atLeast} or more` })),
    ...each(lists, () => ({ ok: isList, must: 'a list of path patterns' })),
  ]);
}

const yes = (v) => v === true;
const TRIGGERS = { paths: Array.isArray, touches: Array.isArray, setting: (v) => ['securityPaths', 'interfacePaths'].includes(v), irreversible: yes, boundary: yes };
const isGroup = (g) => isObject(g) && Object.keys(g).length > 0 && Object.entries(g).every(([agent, how]) => /^[a-z0-9-]+:[a-z0-9-]+$/.test(agent) && ['native', 'review'].includes(how));

export function rowProblems(row) {
  if (!isObject(row) || !/^[A-Z]{2,4}-[0-9]{2,}$/.test(row.id ?? '')) return [`reviews.add has a row with no usable id: ${show(row?.id ?? null)}`];
  const when = Object.entries(isObject(row.when) ? row.when : {});
  return [
    ...(when.length && when.every(([k, v]) => Object.hasOwn(TRIGGERS, k) && TRIGGERS[k](v)) ? [] : [`needs "when" with one or more of ${Object.keys(TRIGGERS).join(', ')}`]),
    ...(typeof row.domain === 'string' && typeof row.about === 'string' ? [] : ['needs "about" and "domain"']),
    ...(Array.isArray(row.reviewers) && row.reviewers.length && row.reviewers.every(isGroup) ? [] : ['needs "reviewers": groups of "plugin:agent" marked native or review']),
  ].map((m) => `${row.id} ${m}`);
}

/** The matrix with what the project added and removed. A row is redefined only by removing it first, in sight. */
function ownMatrix(own, matrix) {
  if (own === undefined) return { matrix, removed: [], problems: [] };
  if (!isObject(own) || Object.keys(own).some((k) => !['add', 'remove'].includes(k))) return { matrix, removed: [], problems: ['reviews holds only "add" and "remove"'] };
  const [add, remove] = [own.add ?? [], own.remove ?? []];
  if (!Array.isArray(add) || !Array.isArray(remove)) return { matrix, removed: [], problems: ['reviews.add and reviews.remove are lists'] };
  const ids = matrix.rows.map((r) => r.id);
  const again = add.filter((r) => ids.includes(r?.id) && !remove.includes(r.id));
  const good = add.filter((r) => !rowProblems(r).length && !again.includes(r));
  const problems = [
    ...add.flatMap(rowProblems),
    ...remove.filter((id) => !ids.includes(id)).map((id) => `reviews.remove names ${show(id)}, which is not a row`),
    ...again.map((r) => `reviews.add redefines ${r.id}: remove it first, so that the change is visible`),
  ];
  return { matrix: { ...matrix, rows: [...matrix.rows.filter((r) => !remove.includes(r.id)), ...good] }, removed: remove.filter((id) => ids.includes(id)), problems };
}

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
  const known = describeRules();
  const shipped = Object.fromEntries(Object.entries(known).map(([k, r]) => [k, r[scale] ?? r.default]).filter(([, v]) => v !== undefined));
  const { own: { reviews, ...own }, problem } = ownRules(root);
  const wrong = Object.entries(own).flatMap(([key, value]) => {
    if (!Object.hasOwn(known, key)) return [`unknown rule "${key}": nothing reads it`];
    return known[key].ok(value) ? [] : [`"${key}" must be ${known[key].must}, got ${show(value)}`];
  });
  const overrides = Object.entries(own).filter(([key, value]) => Object.hasOwn(known, key) && known[key].ok(value)).map(([key, value]) => ({ key, shipped: shipped[key] ?? null, value }));
  const mine = ownMatrix(reviews, reviewMatrix());
  return {
    scale,
    values: { ...shipped, ...Object.fromEntries(overrides.map((o) => [o.key, o.value])) },
    matrix: mine.matrix,
    removed: mine.removed,
    overrides,
    problems: [...(issue ? [issue] : []), ...[...(problem ? [problem] : []), ...wrong, ...mine.problems].map((p) => `.emberdoor/${RULES_FILE}: ${p}`)],
  };
}
