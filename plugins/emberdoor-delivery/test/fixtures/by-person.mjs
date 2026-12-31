/**
 * Whether an answer groups a figure by person (REQ-DELIV-062). For test/assign.test.mjs.
 *
 *   figuresByPerson(data, ids) -> ['a.dotted.path: why']
 *
 * A figure belongs to a person when it stands in the person's own entry: in the account itself, under a key that is an account id, or
 * in an entry of a list that names a person and no item, release, step or environment that the figure could be about.
 */
const isTree = (v) => v !== null && typeof v === 'object';
const isFigure = (v) => typeof v === 'number';
const SUBJECTS = ['id', 'item', 'release', 'task', 'step', 'environment', 'fact', 'ref', 'rule', 'seq'];

export function figuresByPerson(value, ids, at = '') {
  if (!isTree(value)) return [];
  const entries = Object.entries(value);
  const found = [];
  if (!Array.isArray(value)) {
    if ('accountId' in value) found.push(...entries.filter(([k]) => !['provider', 'accountId'].includes(k)).map(([k]) => `${at}.${k}: beside an account id`));
    found.push(...entries.filter(([k]) => ids.includes(k)).map(([k]) => `${at}: a key that is the account ${k}`));
    const isPerson = entries.some(([, v]) => ids.includes(v) || (isTree(v) && !Array.isArray(v) && ids.includes(v.accountId)));
    const isAbout = SUBJECTS.some((k) => typeof value[k] === 'string' || isFigure(value[k]));
    if (isPerson && !isAbout && at !== '') found.push(...entries.filter(([, v]) => isFigure(v) || (Array.isArray(v) && v.length)).map(([k]) => `${at}.${k}: a figure or a list of one person`));
  }
  return [...found, ...entries.flatMap(([k, v]) => figuresByPerson(v, ids, Array.isArray(value) ? `${at}[]` : `${at}.${k}`))];
}
