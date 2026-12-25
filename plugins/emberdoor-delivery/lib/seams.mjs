/**
 * Two answers that the engine asks for: is there a receipt for this candidate, and may this release be promoted?
 * Node standard library only.
 *
 * The receipt is what the platform says of the checks on that very commit, and an adapter hands it over with the
 * candidate (lib/facts.mjs). Without one it is could-not-measure, and the task stays at `in_verification`. M154 adds the
 * receipt of a developer's machine, `receipt.v1` (M94), beside it. It also brings the rule for a promotion: until then that
 * answer is always could-not-measure, so a real release stops at `accepted`.
 *
 *   receipt(candidate)            -> { status, reason, ref?, at? }
 *   promotion(release, role)      -> { status, reason, ref?, at? }
 *
 * `status` is pass, fail or could-not-measure. Only `pass` moves anything.
 */
export const SEAMS = Object.freeze({
  receipt: (candidate) => candidate?.receipt ?? { status: 'could-not-measure', reason: 'the platform shows no checks on this commit that all ended well' },
  promotion: () => ({ status: 'could-not-measure', reason: 'this version has no promotion rule' }),
});
