/**
 * Share integer cents in proportion to the ratios. The shares always sum to the total: the cents left after rounding
 * down go one each to the largest fractions, and to the earlier share when two fractions are equal.
 */
export function allocate(totalCents, ratios) {
  const sum = ratios.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) throw new RangeError('ratios must add up to more than zero');
  const down = ratios.map((r) => Math.floor((totalCents * r) / sum));
  const left = totalCents - down.reduce((a, b) => a + b, 0);
  const order = ratios.map((r, i) => ({ i, rest: (totalCents * r) % sum })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  const extra = new Set(order.slice(0, left).map((o) => o.i));
  return down.map((cents, i) => cents + (extra.has(i) ? 1 : 0));
}
