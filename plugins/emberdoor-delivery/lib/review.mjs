/**
 * Whether the platform makes a listed person read every change of the delivery file. Node standard library only.
 *
 *   createReview({ adapter, tenant, file }) -> async () -> null | 'review-not-seen' | 'review-not-enforced'
 *   REVIEW_SAYS[code]                       the sentence for it
 *
 * An entry under `confirmations` names a person, and nothing in it proves who wrote it: whoever can write to the
 * default branch can write one, an agent too. So the words count only while the platform lets no change of that file
 * reach that branch without the yes of an approver of production, and nobody can go around that. This is the rule of
 * today: what it was when an entry was merged cannot be read here.
 *
 * It is asked once in a run, and only when somebody's words matter. No answer, or half of one, is "not seen".
 */
import { mayConfirm } from './decisions.mjs';

const NOT_SEEN = 'review-not-seen';
const NOT_ENFORCED = 'review-not-enforced';
export const REVIEW_SAYS = Object.freeze({
  [NOT_SEEN]: 'it could not be seen whether the platform asks an approver of production for a yes to every change of the delivery file, so it is not known that a person wrote a confirmation, and none counts',
  [NOT_ENFORCED]: 'the platform does not ask an approver of production, and nobody else, for a yes to every change of the delivery file, or lets somebody go around that. So anybody who can write there, an agent too, could have written a confirmation, and none counts',
});

const isText = (v) => typeof v === 'string' && v !== '';
/** The whole answer, or nothing: { required, reviewers: [{ provider, accountId }], bypass }. One reviewer is enough for the platform, so all of them have to be listed. */
function judge(review, tenant) {
  if (typeof review?.required !== 'boolean') return NOT_SEEN;
  if (!review.required || review.bypass === true) return NOT_ENFORCED;
  if (review.bypass !== false || !Array.isArray(review.reviewers) || !review.reviewers.every((r) => isText(r?.provider) && isText(r?.accountId))) return NOT_SEEN;
  return review.reviewers.length > 0 && review.reviewers.every((r) => mayConfirm(r, tenant)) ? null : NOT_ENFORCED;
}

export function createReview({ adapter, tenant, file }) {
  let answer = null;
  const read = async () => {
    if (!adapter.readReview) return NOT_SEEN;
    const r = await adapter.readReview({ file });
    return r.status === 'ok' ? judge(r.review, tenant) : NOT_SEEN;
  };
  return () => (answer ??= read());
}
