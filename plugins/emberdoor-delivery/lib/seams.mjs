/**
 * The two answers that the rules of the states ask from outside. Node standard library only.
 *
 *   receipt(candidate, { at })                       -> { status, reason, ref?, at? }   the receipt of a candidate matches it
 *   promotion(release, role, { tenant, at, cutAt })  -> { status, reason, ref?, at? }   a release may be promoted
 *                                                       and `skipped`: [{ ref, environment, status }] what a hotfix went past
 *                                                       and `writers`: who wrote what is in it (lib/authors.mjs)
 *   times()                                          -> [time]    when what only the record holds was put there
 *
 * `status` is pass, fail or could-not-measure. Only `pass` moves anything. `reconcile` gives the real ones
 * (lib/proofs.mjs). These are what is used when nobody does: they know nothing, so nothing goes on.
 */
export const SEAMS = Object.freeze({
  receipt: () => ({ status: 'could-not-measure', reason: 'nobody read the receipts' }),
  promotion: () => ({ status: 'could-not-measure', reason: 'nobody asked the promotion rule' }),
});
