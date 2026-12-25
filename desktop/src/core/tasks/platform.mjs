/**
 * The names that a platform and one write on it are spoken of with (interface 2 in
 * docs/requirements/app-tasks-interfaces.md). What a write does, and what it never does, is slice W1's.
 */
export const REASONS = Object.freeze(['no-network', 'not-signed-in', 'no-right', 'not-found-or-no-right', 'too-many-requests', 'unexpected-answer', 'stopped', 'too-large', 'program-missing']);

export const CHANGE_KINDS = Object.freeze([
  'state', 'assignee', 'create', 'comment', 'fields', 'close', 'branch', 'commit', 'pull-request', 'review-request', 'merge', 'delete-branch', 'start-deployment', 'answer-deployment', 'move-main',
]);
/** How a whole write ended, and how one call of it did. */
export const WRITE_OUTCOMES = Object.freeze(['done', 'cancelled', 'refused', 'partly', 'unknown']);
export const CALL_OUTCOMES = Object.freeze(['done', 'refused', 'unknown', 'not-sent']);

function checked(reason) {
  if (!REASONS.includes(reason)) throw new Error(`not a reason of the list: ${reason}`);
  return reason;
}

/** What a reading answers. An empty list is `ok`; "could not read" is never an empty list. */
export const readOk = (value, at) => ({ state: 'ok', value, at });
export const partial = (value, at, reason) => ({ state: 'partial', value, at, reason: checked(reason) });
export const notRead = (reason) => ({ state: 'not-read', reason: checked(reason) });
/**
 * The platform was asked for this very task, in a place that this account can read, and does not show it. The reason alone is
 * also that of a project without a repository, or of a place that nobody could look into.
 */
export const notShown = () => ({ ...notRead('not-found-or-no-right'), notShown: true });
