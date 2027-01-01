/**
 * How an operation ended, for the local log: `done`, `refused` with the reason, or `unknown` when the app
 * could not tell. Only codes of this app: never what was typed, a path, a name or the text of an error.
 */
const CODE = /^[a-z][a-z-]{0,40}$/;
const refused = (reason) => ({ outcome: 'refused', reason: CODE.test(reason ?? '') ? reason : 'no-reason' });
const UNKNOWN = Object.freeze({ outcome: 'unknown', reason: null });
/** What a command answers when it did not do what was asked, though nothing broke. */
const REFUSALS = [
  'cancelled', 'not-ready', 'folder', 'newer', 'changed',
  // A reading of the platform that did not come (remote-answer.mjs).
  'no-file', 'no-repository', 'no-program', 'signed-out', 'no-access', 'offline', 'limit', 'unfinished',
];

export function outcomeOf(reply) {
  if (!reply?.ok) return !reply || reply.error === 'unexpected' ? UNKNOWN : refused(reply.error);
  const { data } = reply;
  if (data === null) return refused('cancelled');
  if (data?.errors?.length > 0) return refused('to-correct');
  // Commands of Claude Code that did not all do what was asked (src/parts/plugins/computer.mjs): said, late or refused.
  if (data?.ran !== undefined && data.outcome) return refused(data.outcome);
  if (data?.verdict === 'not-run' || data?.verdict === 'not-checked' || data?.outcome === 'refused') return refused(data.reason);
  // The list of the plugins did not come (src/computer/plugins.mjs).
  if (data?.state === 'unknown') return refused(data.reason);
  // One that broke off after its beginning.
  if (data?.ended) return refused(data.ended);
  const state = data?.verdict ?? data?.outcome ?? data?.state;
  if (state === 'unreadable') return UNKNOWN;
  return REFUSALS.includes(state) ? refused(state) : { outcome: 'done', reason: null };
}
