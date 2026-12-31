/** The commission in basis points on integer cents, rounded half away from zero. */
export function commission(cents, bps) {
  const raw = (cents * bps) / 10000;
  return Math.sign(raw) * Math.round(Math.abs(raw));
}
