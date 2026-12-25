/**
 * The states of a task and of a release, and the only moves between them (REQ-DELIV-016).
 * Node standard library only.
 *
 * This is the one place that holds the state names. They come from docs/adr/0009, sections 4 and 5,
 * and may change until the first release of the cycle; test/states.test.mjs compares this table with
 * the diagrams of that record. docs/adr/0013 adds the two states of an analysis, the merge that no
 * environment comes before, and the release that goes to production from the cut.
 *
 *   allowed(kind, from, to, { before }) -> boolean    `from` is null for the first step; `before` is
 *                                                     the state a blocked task was in
 *   waitsFor(kind, state) -> { actor, needs } | null  who acts next, and on what; null when final
 */
const next = (moves, actor, needs) => Object.freeze({ moves: Object.freeze(moves), actor, needs });
const end = (moves = []) => Object.freeze({ moves: Object.freeze(moves), actor: null, needs: null });

const TASK = Object.freeze({
  planned: next(['in_analysis', 'assigned'], 'tracker', 'an assignee, and the item marked ready. In a project that has tasks.json: an analysis of the task'),
  in_analysis: next(['analysis_ready', 'planned'], 'who writes the analysis', 'a version of the analysis with nothing open'),
  analysis_ready: next(['assigned', 'in_analysis', 'planned'], 'person who approves the analysis', 'the yes of somebody whom tasks.json lists, for this version and this text of the task, and an assignee'),
  assigned: next(['in_development', 'analysis_ready', 'in_analysis', 'planned'], 'developer', 'a branch of work that carries the key of the item. The branch of an analysis is not one'),
  in_development: next(['in_verification'], 'developer', 'an open change whose last commit has no failed test'),
  in_verification: next(['in_development', 'dev_queued', 'mergeable'], 'pipeline', 'a candidate for the last commit, its tests passed, and a receipt that matches'),
  dev_queued: next(['in_functional_test', 'in_development'], 'pipeline', 'the digests of the candidate seen in the development environment'),
  in_functional_test: next(['in_development', 'mergeable'], 'pipeline', 'the functional tests passed on those digests'),
  mergeable: next(['in_verification', 'merged'], 'reviewer', 'the merge on the forge'),
  merged: next(['in_release'], 'release owner', 'a release that contains it'),
  in_release: next(['delivered', 'replaced', 'merged', 'in_development'], 'release owner', 'the end of the release'),
  delivered: end(),
  replaced: end(),
  blocked: next([], 'tracker', 'the block removed in the tracker'),
  cancelled: end(),
});

const RELEASE = Object.freeze({
  cut: next(['in_acceptance', 'awaiting_approval', 'rejected', 'superseded'], 'pipeline', 'its digests seen in the acceptance environment, and every test that it names passed there. With one environment only: the promotion rule'),
  in_acceptance: next(['cut', 'accepted', 'rejected', 'superseded'], 'person who accepts', 'the acceptance of a named person'),
  accepted: next(['awaiting_approval', 'rejected', 'superseded'], 'pipeline', 'the promotion rule, which this version does not have'),
  awaiting_approval: next(['approval_expired', 'rejected', 'deploying', 'superseded'], 'person who approves', 'an approval on the platform'),
  approval_expired: next(['awaiting_approval', 'rejected', 'superseded'], 'release owner', 'the approval asked again, with every check repeated'),
  deploying: next(['verifying', 'rolling_back'], 'pipeline', 'the new digests seen in production'),
  verifying: next(['live', 'rolling_back'], 'pipeline', 'the checks passed for the whole observation time. With one environment only, also the yes of a person who tried it'),
  live: end(),
  rolling_back: next(['rolled_back', 'rollback_failed'], 'pipeline', 'the previous digests seen in production'),
  rolled_back: end(),
  rollback_failed: next(['rolled_back'], 'person on call', 'a person who repairs production and says so. Nothing repeats the rollback'),
  rejected: end(),
  superseded: end(),
});

const TABLES = Object.freeze({ task: TASK, release: RELEASE });
const START = Object.freeze({ task: 'planned', release: 'cut' });

export const STATES = Object.freeze({ task: Object.freeze(Object.keys(TASK)), release: Object.freeze(Object.keys(RELEASE)) });
export const startOf = (kind) => START[kind];
/** The states of a task that is not merged yet: the ones the tracker can block or cancel. */
export const BEFORE_MERGE = Object.freeze(STATES.task.slice(0, STATES.task.indexOf('merged')));

const entry = (kind, state) => (typeof state === 'string' && Object.hasOwn(TABLES[kind], state) ? TABLES[kind][state] : null);

export const isFinal = (kind, state) => entry(kind, state)?.actor === null;

export function waitsFor(kind, state) {
  const e = entry(kind, state);
  return e && e.actor ? { actor: e.actor, needs: e.needs } : null;
}

export function allowed(kind, from, to, { before = null } = {}) {
  if (!entry(kind, to)) return false;
  if (from === null) return to === START[kind];
  if (!entry(kind, from)) return false;
  if (kind === 'task') {
    if (from === 'blocked') return to === 'cancelled' || (BEFORE_MERGE.includes(to) && to === before);
    if (to === 'blocked' || to === 'cancelled') return BEFORE_MERGE.includes(from);
  }
  return TABLES[kind][from].moves.includes(to);
}
