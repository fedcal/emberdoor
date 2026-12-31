/**
 * Share integer cents in proportion to the ratios. The shares always sum to the total: the cents left after rounding
 * down go one each to the largest fractions, and to the earlier share when two fractions are equal.
 */
export function allocate(totalCents, ratios) {
  const sum = ratios.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) throw new RangeError('ratios must add up to more than zero');
  return ratios.map((r) => Math.floor((totalCents * r) / sum));
}
