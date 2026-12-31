/**
 * One history out of three platforms. A task is an item on a tracker, changes on a code platform and runs of a
 * pipeline, and a project may have each from another vendor, so each part has its own adapter, chosen by its own
 * `provider` in the delivery file. No adapter knows another one. Node standard library only.
 *
 *   joinParts({ tracker, forge, ci }) -> the adapter that reconcile, pick and promote use (lib/adapters/index.mjs)
 *
 * What each part answers, always { status: 'ok', id, ... } or { status, reason }. `id` is the subject that the PLATFORM says the answer is
 * about, never the one that was asked: an answer about another one, or one that does not say, is not measured.
 * Only readRelease has it in its facts:
 *   tracker  readItem(id)                 { item }     the brief of `pick`; optional
 *            readItems(id)                { project, items }                                 who has it, and its state
 *   forge    readChanges(id)              { branches, changes }                              none is an answer, not an error
 *            readRelease(id)              { facts: { id, commit, tree, items, at, ref, successors } }
 *            readCheck, writeCheck, readReview
 *   ci       readTaskRuns(id, changes)    { candidates, tests, deployments, observations }
 *            readReleaseRuns(id, facts)   { digests, previous, tests, deployments, observations, decisions, displaced }
 *            readEnvironment(id), runRef(env)
 *
 * `tracker` may be { status, reason }: it could not even be asked. A tracker that does not answer changes no state of a
 * task, and holds nothing else up: no condition of a promotion is in it (REQ-DELIV-023). So the answer for a task is then
 * not `ok`, and still holds what the other two said, with `notRead: ['tracker']`. Without the code platform or the
 * pipeline there is nothing to judge, and the answer holds no facts. `trackerSaid()` is `ok`, `could-not-measure`, or null while
 * nobody asked: `reconcile` keeps it in the record (lib/tracker-reads.mjs).
 */
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const CHANGES = ['branches', 'changes'];
const TASK_RUNS = ['candidates', 'tests', 'deployments', 'observations'];
const RELEASE = ['id', 'commit', 'tree', 'items', 'at', 'ref', 'successors'];
const RELEASE_RUNS = ['digests', 'previous', 'tests', 'deployments', 'observations', 'decisions', 'displaced'];
const failed = ({ status, reason }) => ({ status, reason });
/** An answer that is about what was asked, or why it is none. */
const about = (answer, id, kind, part) => (answer.status !== 'ok' || answer.id === id ? answer
  : { status: 'could-not-measure', reason: `the ${part} ${answer.id === undefined ? `did not say which ${kind} its answer is about` : `answered about another ${kind}`}` });

async function readTask({ tracker, forge, ci }, id, heard) {
  const item = tracker.readItems ? about(await tracker.readItems(id), id, 'task', 'tracker') : failed(tracker);
  heard(item.status);
  if (item.status === 'not-found') return item;
  const changes = about(await forge.readChanges(id), id, 'task', 'code platform');
  if (changes.status !== 'ok') return failed(changes);
  const runs = about(await ci.readTaskRuns(id, changes.changes), id, 'task', 'pipeline');
  if (runs.status !== 'ok') return failed(runs);
  const facts = { id, project: null, items: [], ...pick(changes, CHANGES), ...pick(runs, TASK_RUNS) };
  if (item.status === 'ok') return { status: 'ok', facts: { ...facts, ...pick(item, ['project', 'items']) } };
  return { status: 'could-not-measure', reason: item.reason, facts, notRead: ['tracker'] };
}

async function readRelease({ forge, ci }, id) {
  const release = await forge.readRelease(id);
  if (release.status !== 'ok') return failed(release);
  const runs = about(await ci.readReleaseRuns(id, release.facts), id, 'release', 'pipeline');
  if (runs.status !== 'ok') return failed(runs);
  return { status: 'ok', facts: { ...pick(release.facts, RELEASE), ...pick(runs, RELEASE_RUNS) } };
}

export function joinParts(parts) {
  const { tracker, forge, ci } = parts;
  // One question without an answer is enough: something of the tracker is missing then. `not-found` is an answer.
  let said = null;
  const heard = (status) => { said = ['ok', 'not-found'].includes(status) ? said ?? 'ok' : 'could-not-measure'; };
  return {
    readTask: (id) => readTask(parts, id, heard),
    trackerSaid: () => said,
    readRelease: (id) => readRelease(parts, id),
    ...(tracker.readItem ? { readItem: tracker.readItem } : {}),
    readCheck: forge.readCheck,
    writeCheck: forge.writeCheck,
    ...(forge.readReview ? { readReview: forge.readReview } : {}),
    ...(ci.readEnvironment ? { readEnvironment: ci.readEnvironment } : {}),
    ...(ci.runRef ? { runRef: ci.runRef } : {}),
  };
}
