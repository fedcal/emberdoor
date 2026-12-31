/**
 * The neutral facts an adapter hands over, read strictly. Node standard library only.
 *
 * Every fact has `at`, the time the platform says it happened (UTC, to the second), and `ref`, where
 * the platform holds it. An adapter hands over the whole history the platform keeps, not only the
 * present: the states are replayed from it (lib/advance.mjs), so a run that was lost, late or killed
 * is made up for by the next one.
 *
 *   problemIn(kind, facts) -> null | a dotted path   the first thing that has not the agreed shape
 *   viewAt(facts, time)    -> the same facts, without what happened after `time`
 *   timesIn(facts)         -> every time in them, in order
 *
 * Tests: one entry for every attempt of a run and for every kind of test in it, and none for a run that has
 * not ended. Each is recorded once (lib/results.mjs), and one that later says something else, or is not
 * handed over any more, is a result that can no longer be read.
 *
 * task = { id, project, items[], branches[], changes[], candidates[], tests[], deployments[], observations[],
 *          analyses[]?, texts[]?, approvals[]? }
 *   items        { state, assignee: account|null }         state is one of ITEM_STATES, or `unmapped`
 *   branches     { analysis? }                             true while everything the branch adds is in the folder of the
 *                analysis, docs/tasks/<key>/. The app names it analysis/<key>. When work comes on the same branch, it is handed over once more without
 *                the mark, with the time of the first commit of that work
 *   changes      { heads: [{ commit, at }], bases: [{ tree, at }], merged: { commit, at }|null, closed: { at }|null }
 *                `merged.commit`: the commit whose difference from its first parent is the whole change. After a
 *                merge that puts several commits on the branch without one of its own, git compares only that one
 *                `bases`: the source tree the merge would give, each time it changed, so also when another
 *                change was merged first: only this shows that a test of one change ran on the other as well
 *                `targets`: [{ branch, at }], the branch it goes into, each time it was set. Needed where the delivery
 *                file names a development branch, and not asked for elsewhere
 *                The next three are needed where the project has tasks.json: an empty list says that there is none, and
 *                a list that is left out says that nobody looked
 *   analyses     { version, document, ready, authors?: [account] }   one for each version. `document`: SHA-256 of the
 *                bytes that git stores. `ready`: nothing open and no part missing. `authors`: who asked for it or edited it
 *   texts        { digest }                                SHA-256 of the title, text and conditions of the task, each time
 *                they changed. Never the text itself
 *   approvals    { number, answer, version, document, task, ownWork, by }   made by `approvalFrom` (lib/answers.mjs).
 *                The references of these three name the task and the number, never a branch, which is deleted one day:
 *                analysis/<key>/<version>, approval/<key>/<number>
 *   candidates   { commit, tree, digests, receipt? }       `receipt` { status: 'pass', ref, at }: the checks on that commit had all
 *                ended, and none was red. Without digests it can be merged, and nothing that runs anywhere is known to be it
 *                A commit may be handed over once for each time its checks changed, without a receipt when they stopped being good
 *   tests        { kind, status, ran, skipped, commit, tree?, environment?, digests? }
 *                `kind` is the project's own name; with an `environment` it ran against what is deployed
 *                there, and the kinds that count are the ones of `kindsIn` (lib/tenant.mjs). With no test
 *                that ran, or any skipped, a `pass` is not one
 *   deployments  { environment, status, digests, rollback? }
 *   observations { environment, digests }                  what runs there, as the project's `observe` said
 * release = { id, commit, tree, digests, previous: digests|null, items: [key], at, ref,
 *             deployments[], observations[], tests[], decisions[], displaced[], successors[] }
 *   commit       the very commit that the digests were built from: git is asked whether it holds a change
 *                (lib/contains.mjs). `items` is only the platform's list, and proves nothing about that
 *   decisions    { kind, environment, enforcement, by: account|null }
 *                `enforced` only when the platform itself held the job until this account answered
 */
import { ITEM_STATES } from './tenant.mjs';
import { isItemKey, isReleaseId } from './ids.mjs';

const re = (r) => (v) => typeof v === 'string' && r.test(v);
const oneOf = (...list) => (v) => list.includes(v);
const maybe = (check) => (v, at) => (v === null || v === undefined ? null : run(check, v, at));
const COMMIT = re(/^[a-f0-9]{40,64}$/);
const TIME = (v) => re(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)(v) && !Number.isNaN(Date.parse(v));
const REF = re(/^[a-z][a-z-]{1,30}\/[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/);
const NAME = re(/^[a-z0-9][a-z0-9-]{0,62}$/);
const COUNT = (v) => Number.isSafeInteger(v) && v >= 0;
const NUMBER = (v) => COUNT(v) && v >= 1;
const YES_NO = (v) => typeof v === 'boolean';
const DIGEST = re(/^sha256:[a-f0-9]{64}$/);
const BRANCH = re(/^(?![-/.])(?!.*\.\.)[^\u0000- \u007f~^:?*[\\]{1,200}$/);
const MAX_LIST = 900;

/** Run one check: a predicate gives a boolean, a shape gives null or the path of the problem. */
function run(check, value, at) {
  const r = check(value, at);
  if (r === true || r === null) return null;
  return r === false ? at : r;
}
const shape = (fields) => (v, at) => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return at;
  for (const [k, check] of Object.entries(fields)) {
    const bad = run(check, v[k], `${at}.${k}`);
    if (bad) return bad;
  }
  return Object.keys(v).some((k) => !Object.hasOwn(fields, k)) ? `${at} (a key nobody defined)` : null;
};
const listOf = (check) => (v, at) => {
  if (!Array.isArray(v) || v.length > MAX_LIST) return at;
  for (let i = 0; i < v.length; i += 1) {
    const bad = run(check, v[i], `${at}.${i}`);
    if (bad) return bad;
  }
  return null;
};

const account = shape({ provider: NAME, accountId: re(/^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$/) });
const digests = listOf(shape({ component: NAME, digest: DIGEST }));
const fact = (fields) => shape({ at: TIME, ref: REF, ...fields });
const test = fact({
  kind: NAME, status: oneOf('pass', 'fail', 'could-not-measure'),
  ran: COUNT, skipped: COUNT, commit: maybe(COMMIT), tree: maybe(COMMIT), environment: maybe(NAME), digests: maybe(digests),
});
const deployment = fact({ environment: NAME, status: oneOf('started', 'succeeded', 'failed'), digests, rollback: maybe(YES_NO) });
const observation = fact({ environment: NAME, digests });

const SHAPES = {
  task: shape({
    id: isItemKey, project: maybe(re(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/)),
    items: listOf(fact({ state: oneOf(...ITEM_STATES, 'unmapped'), assignee: maybe(account) })),
    branches: listOf(fact({ analysis: maybe(YES_NO) })),
    changes: listOf(fact({
      heads: listOf(shape({ commit: COMMIT, at: TIME })), bases: listOf(shape({ tree: COMMIT, at: TIME })),
      merged: maybe(shape({ commit: COMMIT, at: TIME })), closed: maybe(shape({ at: TIME })),
      targets: maybe(listOf(shape({ branch: BRANCH, at: TIME }))),
    })),
    analyses: maybe(listOf(fact({ version: NUMBER, document: DIGEST, ready: YES_NO, authors: maybe(listOf(account)) }))),
    texts: maybe(listOf(fact({ digest: DIGEST }))),
    approvals: maybe(listOf(fact({ number: NUMBER, answer: oneOf('yes', 'no', 'withdrawn'), version: NUMBER, document: DIGEST, task: DIGEST, ownWork: YES_NO, by: account }))),
    candidates: listOf(fact({ commit: COMMIT, tree: COMMIT, digests, receipt: maybe(fact({ status: oneOf('pass') })) })),
    tests: listOf(test), deployments: listOf(deployment), observations: listOf(observation),
  }),
  release: fact({
    id: isReleaseId, commit: COMMIT, tree: COMMIT, digests, previous: maybe(digests), items: listOf(isItemKey),
    tests: listOf(test), deployments: listOf(deployment), observations: listOf(observation),
    decisions: listOf(fact({
      kind: oneOf('accepted', 'approved', 'rejected', 'requested', 'expired', 'resumed', 'superseded'), environment: maybe(NAME),
      enforcement: oneOf('enforced', 'stated', 'manual'), by: maybe(account),
    })),
    displaced: listOf(fact({})), successors: listOf(fact({})),
  }),
};

export const problemIn = (kind, facts) => run(SHAPES[kind], facts, kind);
export const problemInTest = (value) => run(test, value, 'test');

/** Times are compared as text: the shape above allows one form only, in UTC. */
export function viewAt(value, time) {
  if (Array.isArray(value)) return value.filter((v) => !(v && typeof v === 'object' && v.at > time)).map((v) => viewAt(v, time));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => {
      const later = v && typeof v === 'object' && !Array.isArray(v) && v.at > time;
      return [k, later ? null : viewAt(v, time)];
    }));
  }
  return value;
}

export function timesIn(value) {
  const found = new Set();
  const walk = (v) => {
    if (!v || typeof v !== 'object') return;
    if (!Array.isArray(v) && typeof v.at === 'string') found.add(v.at);
    for (const x of Object.values(v)) walk(x);
  };
  walk(value);
  return [...found].sort();
}

const byNumber = new Intl.Collator('en', { numeric: true });
/** Later by its own time; at the same second, by its reference (run/9 before run/10), or by its place. */
const later = (x, best) => x.at > best.at || (x.at === best.at && (!x.ref || !best.ref || byNumber.compare(x.ref, best.ref) >= 0));

/** Strictly after: two results of the same second and the same reference are neither. */
export const isAfter = (x, y) => x.at > y.at || (x.at === y.at && byNumber.compare(x.ref, y.ref) > 0);

/** The last and the first fact of a list, whatever order the platform answered in. */
export const lastOf = (list, keep = () => true) => list.reduce((best, x) => (keep(x) && (!best || later(x, best)) ? x : best), null);
export const firstOf = (list) => list.reduce((best, x) => (!best || !later(x, best) ? x : best), null);

/** One text for a set of digests, whatever their order. */
export const digestsKey = (list) => [...list].map((d) => `${d.component}=${d.digest}`).sort().join(' ');
/** The same digests for the same components. Nothing is never equal to nothing. */
export const sameDigests = (a, b) => Boolean(a?.length && b?.length) && digestsKey(a) === digestsKey(b);

/** A result counts as passed only when at least one test ran and none was skipped. */
export const passed = (t) => t?.status === 'pass' && t.ran > 0 && t.skipped === 0;
export const failed = (t) => t?.status === 'fail';
/** The word for a result in the record: `pass` only when it proves something. */
export const verdictOf = (t) => (passed(t) || failed(t) ? t.status : 'could-not-measure');

/**
 * Since when the results of one kind have been good without a break: the first pass after the last result
 * that is not one. Null when the last result is no pass: a red run takes away every pass before it.
 */
export function goodSince(tests) {
  const bad = lastOf(tests, (t) => !passed(t));
  const good = tests.filter((t) => passed(t) && (!bad || later(t, bad)));
  return passed(lastOf(tests)) ? firstOf(good).at : null;
}

/**
 * The last result of each kind among `tests`, and of each kind in `required`: which one failed, and all
 * of them, the latest first, when every one is there and passed. A kind nobody required can fail all the same.
 */
export function outcomeOf(tests, required = []) {
  const last = [...new Set([...required, ...tests.map((t) => t.kind)])].map((kind) => lastOf(tests, (t) => t.kind === kind));
  const good = last.length > 0 && last.every(passed);
  return { failure: last.find(failed) ?? null, passes: good ? [...last].sort((a, b) => (later(a, b) ? -1 : 1)) : null };
}
