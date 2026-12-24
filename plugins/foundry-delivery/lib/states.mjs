/**
 * The states of a task and of a release, and the only moves between them (REQ-DELIV-016).
 * Node standard library only.
 *
 * This is the one place that holds the state names. They come from docs/adr/0009, sections 4 and 5,
 * and may change until the first release of the cycle; test/states.test.mjs compares this table with
 * the diagrams of that record.
 *
 *   allowed(kind, from, to, { before }) -> boolean    `from` is null for the first step; `before` is
 *                                                     the state a blocked task was in
 *   waitsFor(kind, state) -> { actor, needs } | null  who acts next, and on what; null when final
 */
const next = (moves, actor, needs) => Object.freeze({ moves: Object.freeze(moves), actor, needs });
const end = (moves = []) => Object.freeze({ moves: Object.freeze(moves), actor: null, needs: null });

const TASK = Object.freeze({
  planned: next(['assigned'], 'tracker', 'an assignee, and the item marked ready'),
  assigned: next(['in_development'], 'developer', 'a branch that carries the key of the item'),
  in_development: next(['in_verification'], 'developer', 'an open change whose last commit has no failed test'),
  in_verification: next(['in_development', 'dev_queued'], 'pipeline', 'a candidate for the last commit, its tests passed, and a receipt that matches'),
  dev_queued: next(['in_functional_test', 'in_development'], 'pipeline', 'the digests of the candidate seen in the development environment'),
  in_functional_test: next(['in_development', 'mergeable'], 'pipeline', 'the functional tests passed on those digests'),
  mergeable: next(['in_verification', 'merged'], 'reviewer', 'the merge on the forge'),
  merged: next(['in_release'], 'release owner', 'a release that contains it'),
  in_release: next(['delivered', 'merged', 'in_development'], 'release owner', 'the end of the release'),
  delivered: end(),
  blocked: next([], 'tracker', 'the block removed in the tracker'),
  cancelled: end(),
});

/** From a state to itself: a result holds the release there, and the record names it. */
const RELEASE = Object.freeze({
  cut: next(['cut', 'in_acceptance', 'rejected', 'superseded'],'pipeline', 'its digests seen in the acceptance environment, and every test that it names passed there'),
  in_acceptance: next(['in_acceptance', 'cut', 'accepted', 'rejected', 'superseded'], 'person who accepts', 'the acceptance of a named person'),
  accepted: next(['accepted', 'awaiting_approval', 'rejected', 'superseded'], 'pipeline', 'the promotion rule, which this version does not have'),
  awaiting_approval: next(['awaiting_approval', 'approval_expired', 'rejected', 'deploying', 'superseded'], 'person who approves', 'an approval on the platform'),
  approval_expired: next(['approval_expired', 'awaiting_approval', 'rejected', 'superseded'], 'release owner', 'the approval asked again, with every check repeated'),
  deploying: next(['deploying', 'verifying', 'rolling_back'], 'pipeline', 'the new digests seen in production'),
  verifying: next(['verifying', 'live', 'rolling_back'], 'pipeline', 'the checks passed for the whole observation time'),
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
