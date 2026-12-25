/**
 * The two answers this version cannot give yet. Node standard library only.
 *
 * M154 brings both, on top of `receipt.v1` (M94): whether the receipt of a candidate matches it, and
 * whether a release may be promoted. Until then they answer could-not-measure, so a real task stops at
 * `in_verification` and a real release at `accepted`. Nothing here guesses what the receipt will hold.
 *
 *   receipt(candidate)            -> { status, reason, ref?, at? }
 *   promotion(release, role)      -> { status, reason, ref?, at? }
 *
 * `status` is pass, fail or could-not-measure. Only `pass` moves anything.
 */
export const SEAMS = Object.freeze({
  receipt: () => ({ status: 'could-not-measure', reason: 'this version does not read receipts' }),
  promotion: () => ({ status: 'could-not-measure', reason: 'this version has no promotion rule' }),
});
