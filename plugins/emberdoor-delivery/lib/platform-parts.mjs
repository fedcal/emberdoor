/**
 * One history out of three platforms. A task is an item on a tracker, changes on a code platform and runs of a
 * pipeline, and a project may have each from another vendor, so each part has its own adapter, chosen by its own
 * `provider` in the delivery file. No adapter knows another one. Node standard library only.
 *
 *   joinParts({ tracker, forge, ci }) -> the adapter that reconcile, pick and promote use (lib/adapters/index.mjs)
 *
 * What each part answers, always { status: 'ok', ... } or { status, reason }:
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
 * pipeline there is nothing to judge, and the answer holds no facts.
 */
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const CHANGES = ['branches', 'changes'];
const TASK_RUNS = ['candidates', 'tests', 'deployments', 'observations'];
const RELEASE = ['id', 'commit', 'tree', 'items', 'at', 'ref', 'successors'];
const RELEASE_RUNS = ['digests', 'previous', 'tests', 'deployments', 'observations', 'decisions', 'displaced'];
const failed = ({ status, reason }) => ({ status, reason });

async function readTask({ tracker, forge, ci }, id) {
  const item = tracker.readItems ? await tracker.readItems(id) : failed(tracker);
  if (item.status === 'not-found') return item;
  const changes = await forge.readChanges(id);
  if (changes.status !== 'ok') return failed(changes);
  const runs = await ci.readTaskRuns(id, changes.changes);
  if (runs.status !== 'ok') return failed(runs);
  const facts = { id, project: null, items: [], ...pick(changes, CHANGES), ...pick(runs, TASK_RUNS) };
  if (item.status === 'ok') return { status: 'ok', facts: { ...facts, ...pick(item, ['project', 'items']) } };
  return { status: 'could-not-measure', reason: item.reason, facts, notRead: ['tracker'] };
}

async function readRelease({ forge, ci }, id) {
  const release = await forge.readRelease(id);
  if (release.status !== 'ok') return failed(release);
  const runs = await ci.readReleaseRuns(id, release.facts);
  if (runs.status !== 'ok') return failed(runs);
  return { status: 'ok', facts: { ...pick(release.facts, RELEASE), ...pick(runs, RELEASE_RUNS) } };
}

export function joinParts(parts) {
  const { tracker, forge, ci } = parts;
  return {
    readTask: (id) => readTask(parts, id),
    readRelease: (id) => readRelease(parts, id),
    ...(tracker.readItem ? { readItem: tracker.readItem } : {}),
    readCheck: forge.readCheck,
    writeCheck: forge.writeCheck,
    ...(forge.readReview ? { readReview: forge.readReview } : {}),
    ...(ci.readEnvironment ? { readEnvironment: ci.readEnvironment } : {}),
    ...(ci.runRef ? { runRef: ci.runRef } : {}),
  };
}
