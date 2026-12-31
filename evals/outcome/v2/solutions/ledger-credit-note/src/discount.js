/** A discount in basis points on integer cents, rounded half away from zero, so that a credit note mirrors its invoice. */
export function discountFor(cents, bps) {
  if (!Number.isInteger(cents)) throw new TypeError('cents must be an integer');
  const raw = (cents * bps) / 10000;
  return Math.sign(raw) * Math.round(Math.abs(raw));
}
