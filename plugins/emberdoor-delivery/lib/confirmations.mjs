/**
 * What a person says about a release that git cannot judge, because somebody else wrote on the lines of a change.
 * Pure functions. Node standard library only.
 *
 * The words are in the delivery file, under `confirmations`, and only the file of the default branch of the remote is
 * read. They count like an approval that was only stated, so from an account that the file lists for the environment of
 * production, and from nobody when it lists none. Nothing in them proves who wrote them, and every text says so: so
 * they count only while the platform is seen to ask such a person for a yes to every change of the file (lib/review.mjs).
 *
 *   saysSomething(tenant, task, releaseId)   -> boolean   there is one for them, whatever it is worth
 *   confirmationIn(tenant, asked)            -> { entry, lapsed }   `entry` counts, or `lapsed` says why it does not
 *   evidenceFor(ref, confirmed)              -> what the recorded step says of it: never the reason, which is free text
 *   recordedIn(step)                         -> null | { release, commit, meaning, replacedBy, by, statedIn }
 *   stateWords(state, confirmed)             -> the state as every text shows it: never plain `delivered`
 *
 * `asked` = { task, release: { id, commit }, laterCommits }. An entry is bound to all of it: another commit of the
 * release, or another set of later commits, is another question.
 */
import { mayConfirm, someoneMayConfirm } from './decisions.mjs';

/** The other meaning is `still-there`. */
const REPLACED = 'replaced';
const KIND = 'confirmation';
/** In the evidence: the task that replaced this one. */
export const REPLACED_BY = 'replaced-by';

const entryFor = (tenant, task, releaseId) => (tenant.confirmations ?? []).find((c) => c.task === task && c.release.id === releaseId) ?? null;
export const saysSomething = (tenant, task, releaseId) => entryFor(tenant, task, releaseId) !== null;

const sameSet = (a, b) => a.length > 0 && [...new Set(a)].sort().join() === [...new Set(b)].sort().join();

export function confirmationIn(tenant, { task, release, laterCommits }) {
  const entry = entryFor(tenant, task, release.id);
  const no = (code) => ({ entry: null, lapsed: { code, release: release.id, by: entry.by } });
  if (!entry) return { entry: null, lapsed: null };
  if (!someoneMayConfirm(tenant)) return no('nobody');
  if (entry.release.commit !== release.commit) return no('commit');
  if (!sameSet(entry.laterCommits, laterCommits)) return no('later-commits');
  return mayConfirm(entry.by, tenant) ? { entry, lapsed: null } : no('account');
}

export const evidenceFor = (ref, { commit, meaning, replacedBy, by }) => [
  [KIND, { ref, status: meaning, commit, enforcement: 'stated', by }],
  ...(meaning === REPLACED ? [[REPLACED_BY, { ref: `item/${replacedBy}` }]] : []),
];
/** The state that these words give to a task: one that was replaced is not delivered. */
export const stateFor = (confirmed) => (confirmed?.meaning === REPLACED ? REPLACED : 'delivered');

export function recordedIn(step) {
  const said = step.evidence.find((e) => e.kind === KIND);
  if (!said) return null;
  const other = step.evidence.find((e) => e.kind === REPLACED_BY);
  return {
    release: said.ref.slice('release/'.length), commit: said.commit, meaning: said.status, replacedBy: other ? other.ref.slice('item/'.length) : null,
    by: said.account ?? null, statedIn: step.actor.tenantFileCommit,
  };
}

/** A step of the record can be one that nobody of this program wrote, so nothing here is taken to be there. */
export function stateWords(state, confirmed) {
  if (!confirmed) return state;
  const by = `confirmed by ${confirmed.by ? `${confirmed.by.provider} ${confirmed.by.accountId}` : 'nobody known'}`;
  if (confirmed.meaning !== REPLACED) return `${state}, ${by}`;
  return `${state === REPLACED ? '' : `${state}, then `}replaced by ${confirmed.replacedBy ?? 'another task'}, ${by}`;
}
