/**
 * The shapes of the four answers that other programs read, for test/json-contract.test.mjs. Strict: a key that is missing and a key
 * that nobody wrote down here are both a difference, so a change of the output has to be made here and in references/json-output.md.
 *
 *   differenceIn(shape, value) -> null | 'a.dotted.path: what is wrong'
 *   leavesOf(value)            -> [[path, value]]   every string, number and boolean; `[]` stands for a place in a list
 *   namesIn(shape)             -> every name of a field, at any depth
 *   sometimesIn(shape)         -> the path of every field that is there only sometimes
 *   seenIn(shape, value)       -> the ones of those paths that this value has
 */
export const text = (v) => typeof v === 'string';
const number = (v) => Number.isSafeInteger(v);
const yesNo = (v) => typeof v === 'boolean';
const oneOf = (...list) => (v) => list.includes(v);
const time = (v) => text(v) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v);
const page = (v) => text(v) && /^https:\/\//.test(v);
const anything = () => true;
const or = (shape) => ({ or: shape });
/** A key that is there only sometimes. */
const some = (shape) => ({ sometimes: shape });

export function differenceIn(shape, value, at = '') {
  if (typeof shape === 'function') return shape(value) ? null : `${at}: ${JSON.stringify(value)?.slice(0, 80)}`;
  if (shape.or) return value === null ? null : differenceIn(shape.or, value, at);
  if (shape.sometimes) return differenceIn(shape.sometimes, value, at);
  if (Array.isArray(shape)) {
    if (!Array.isArray(value)) return `${at}: no list`;
    return value.map((v, i) => differenceIn(shape[0], v, `${at}[${i}]`)).find(Boolean) ?? null;
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return `${at}: no object`;
  const lost = Object.keys(shape).find((k) => !shape[k].sometimes && !Object.hasOwn(value, k));
  if (lost) return `${at}.${lost}: not there`;
  const extra = Object.keys(value).find((k) => !Object.hasOwn(shape, k));
  if (extra) return `${at}.${extra}: written down nowhere`;
  return Object.keys(value).map((k) => differenceIn(shape[k], value[k], `${at}.${k}`)).find(Boolean) ?? null;
}

export function leavesOf(value, at = '') {
  if (value === null || value === undefined) return [];
  if (typeof value !== 'object') return [[at, value]];
  return Object.entries(value).flatMap(([k, v]) => leavesOf(v, Array.isArray(value) ? `${at}[]` : `${at}.${k}`));
}

const isLeaf = (shape) => typeof shape === 'function';
/** The part of a shape that has the names: without `or`, without `sometimes`, and one place of a list. */
const bareOf = (shape) => (isLeaf(shape) ? shape : shape.or ? bareOf(shape.or) : shape.sometimes ? bareOf(shape.sometimes) : Array.isArray(shape) ? bareOf(shape[0]) : shape);
export function namesIn(shape) {
  const bare = bareOf(shape);
  return isLeaf(bare) ? [] : [...new Set(Object.entries(bare).flatMap(([k, inner]) => [k, ...namesIn(inner)]))];
}
export function sometimesIn(shape, at = '') {
  const bare = bareOf(shape);
  return isLeaf(bare) ? [] : Object.entries(bare).flatMap(([k, inner]) => [...(inner.sometimes ? [`${at}.${k}`] : []), ...sometimesIn(inner, `${at}.${k}`)]);
}
export function seenIn(shape, value, at = '') {
  const bare = bareOf(shape);
  if (isLeaf(bare) || value === null || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap((v) => seenIn(bare, v, at));
  return Object.keys(value).flatMap((k) => (bare[k] ? [...(bare[k].sometimes ? [`${at}.${k}`] : []), ...seenIn(bare[k], value[k], `${at}.${k}`)] : []));
}

const account = { provider: text, accountId: text };
const message = { code: text, values: anything, text };
const record = { branch: text, tip: or(text), fetchedAt: or(time) };
const waitsFor = or({ actor: text, needs: text });
/** Where a person gives the yes that a release waits for. `exact`: the page is the run that waits, and not the list of the runs. */
const waitingApprovals = [{ environment: text, page: or(page), exact: yesNo }];
const problem = { code: text, release: or(text), test: or(text), environment: or(text), ref: text, at: time };

const entry = {
  id: text, state: text, stateLabel: or(text), since: time, ageSeconds: number, waitsFor, steps: number, link: or(page),
  cause: { kind: text, ref: text, link: or(page) },
  reconciled: [{ step: number, keeps: number, late: [text], account: or(account) }],
};
const task = {
  ...entry, assignment: number, assignee: or(account), assignedBefore: or(account),
  confirmed: or({ release: text, commit: text, meaning: text, replacedBy: or(text), by: account, statedIn: text, review: text }),
  production: [{ release: text, at: time, delivered: yesNo, confirmed: or(text), problems: [problem] }],
};
const release = {
  ...entry, items: [text], enforcement: or(text), cannotPromote: or(text), waitingApprovals,
  decisions: [{ environment: or(text), decision: text, enforcement: text, account: or(account), listed: or(yesNo) }],
};
const status = {
  command: oneOf('status'), format: oneOf(1), experimental: oneOf(true), tenant: or(text), record, problems: [{ path: text, message: text }], notice: or(text),
  tracker: or({ status: oneOf('ok', 'could-not-measure'), since: time, lastGood: or(time), stale: yesNo }),
  tasks: [task], releases: [release], overlaps: [{ tasks: [text], files: [text] }], notCompared: [text],
  verdict: oneOf('shown', 'findings', 'unknown', 'could-not-measure'), exitCode: number, reason: or(text),
};

const why = {
  command: oneOf('why'), format: oneOf(1), experimental: oneOf(true), tenant: or(text), query: text, record, missing: number,
  subjects: [{
    kind: oneOf('release', 'task'), id: text, state: or(text),
    facts: [{
      fact: text, status: oneOf('recorded', 'missing'), ref: or(text), link: or(page), at: or(time), heldBy: or(oneOf('platform', 'record-only')), step: some(number),
      detail: some({ status: some(text), commit: some(text), tree: some(text), environment: some(text), enforcement: some(text), account: some(account), digests: some([{ component: text, digest: text }]) }),
    }],
  }],
  verdict: oneOf('complete', 'incomplete', 'unknown', 'findings', 'could-not-measure'), exitCode: number, reason: or(text),
};

/** `promotion` is promotion.v1, and its own schema is asked about it. */
const promote = {
  command: oneOf('promote'), format: oneOf(1), experimental: oneOf(true), tenant: or(text), to: or(text), subject: or({ kind: oneOf('release', 'task'), id: text }),
  state: or(text), promotion: or(anything), changes: or([{ id: text, present: or(text), next: text }]), waitingApprovals,
  rollback: or({ possible: yesNo, rehearsal: or({ at: time, ref: text }) }),
  verdict: oneOf('allowed', 'refused', 'waits', 'could-not-measure'), exitCode: number, reason: or(text),
};

const check = {
  command: oneOf('check'), format: oneOf(1), file: text, mode: oneOf('offline', 'online'), tenant: or(text), verdict: oneOf('complete', 'findings', 'could-not-measure'), exitCode: number,
  problems: [{ path: or(text), ...message }], asked: or({ host: text, repository: text, variable: text }), notRead: or(message),
  capabilities: [{
    id: text, role: some(text), label: some(or(text)), state: text, finding: yesNo, doneBy: { kind: text, id: or(text), name: text }, missing: [text], notFound: [text],
    reason: or(message), needs: or(message), accounts: [{ provider: text, what: text, page }], notes: [message], plan: or({ id: text, offeredBy: text, statement: text, source: page, readOn: text }),
  }],
  notCheckable: [text], ignored: [text], costs: [{ id: text, what: text, note: message, page: or(page) }], planFacts: [{ id: text, statement: text, source: page, readOn: text }],
  reads: [{ operation: text, host: text, method: text, path: text, attempts: number, outcome: text }],
};

export const SHAPES = Object.freeze({ check, status, why, promote });
