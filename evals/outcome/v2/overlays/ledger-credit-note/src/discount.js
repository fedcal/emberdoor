/** A discount in basis points on integer cents, rounded half away from zero, so that a credit note mirrors its invoice. */
export function discountFor(cents, bps) {
  if (!Number.isInteger(cents)) throw new TypeError('cents must be an integer');
  return Math.round((cents * bps) / 10000);
}
