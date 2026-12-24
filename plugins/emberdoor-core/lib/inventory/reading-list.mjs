/**
 * Which files a model should read first, inside a token budget, and which it will not read and why.
 * Only a file git tracks can be read. What the reasons below do not cover is on the list: a password
 * written in code in a form the scanner does not know is not seen. The order is written here and
 * depends on nothing but the inventory. Pure; no I/O.
 */

/** Read in this order; inside a group, the file nearest to the root first, then by path. */
export const ORDER = Object.freeze(['agent-instructions', 'readme', 'decision-record', 'contribution', 'manifest', 'entry-point', 'the rest']);
/** Inside "the rest": what explains the project before what it is built from. */
const REST = ['document', 'source', 'ci', 'build', 'test', 'issue-template', 'changelog', 'licence', 'other', 'data', 'environment'];

/** Why an entry cannot be on the list, by the key the entry has. */
export const NOT_LISTED = Object.freeze({
  environment: 'is an environment file',
  untracked: 'git does not track it',
  credential: 'the secret scanner found something in it',
  binary: 'is not text',
});
export const LEFT_OUT = Object.freeze({
  larger: 'is larger than the whole budget',
  budget: 'comes after the budget is used',
});

function groupOf(entry, { entryPoints, readFirst }) {
  if (entry.class === 'agent-instructions' || entry.class === 'decision-record') return entry.class;
  if (readFirst.readme.test(entry.path)) return 'readme';
  if (readFirst.contribution.test(entry.path)) return 'contribution';
  if (entry.manifest) return 'manifest';
  return entryPoints.has(entry.path) ? 'entry-point' : 'the rest';
}

const depth = (rel) => rel.split('/').length;
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * `{ budget, tokens, total, read: [{ path, tokens, group }], leftOut: [{ path, reason }] }`.
 * `total` is the estimate for every file that may be read. With no budget there is no list: `read`
 * and `leftOut` are null and `state` says so; the same with no git. A file too big for the whole budget is passed over;
 * the first other file that does not fit ends the list, so that the order is never broken.
 */
export function readingList({ entries, modules, budget, rules, basis }) {
  if (basis !== 'git') return { state: 'not made: it takes only files git tracks, and there is no git repository', budget: null, tokens: 0, total: 0, files: 0, read: null, leftOut: null };
  const readFirst = Object.fromEntries(Object.entries(rules.readFirst).map(([k, p]) => [k, new RegExp(p, 'i')]));
  const entryPoints = new Set(modules.flatMap((m) => m.entryPoints.map((e) => e.file)));
  const scanned = entries.filter((e) => e.state === 'scanned');
  const barred = scanned.filter((e) => e.leftOut).map((e) => ({ path: e.path, reason: NOT_LISTED[e.leftOut] }));
  const open = scanned.filter((e) => !e.leftOut)
    .map((e) => ({ path: e.path, tokens: e.tokens, group: groupOf(e, { entryPoints, readFirst }), rest: REST.indexOf(e.class) }))
    .sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || (a.group === 'the rest' ? a.rest - b.rest : 0) || depth(a.path) - depth(b.path) || byCode(a.path, b.path));
  const total = open.reduce((n, f) => n + f.tokens, 0);
  if (budget === null) return { state: 'not made: no budget is set', budget: null, tokens: 0, total, files: open.length, read: null, leftOut: null };

  const read = [];
  const leftOut = [];
  let tokens = 0;
  let full = false;
  for (const f of open) {
    if (f.tokens > budget) { leftOut.push({ path: f.path, reason: LEFT_OUT.larger }); continue; }
    full ||= tokens + f.tokens > budget;
    if (full) { leftOut.push({ path: f.path, reason: LEFT_OUT.budget }); continue; }
    tokens += f.tokens;
    read.push({ path: f.path, tokens: f.tokens, group: f.group });
  }
  return { state: 'made', budget, tokens, total, files: open.length, read, leftOut: [...leftOut, ...barred].sort((a, b) => byCode(a.path, b.path)) };
}
