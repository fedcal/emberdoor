/** The net total of the lines of an order, in integer cents. */
export function netTotal(lines) {
  if (!lines.length) throw new RangeError('an order needs a line');
  if (lines.some((l) => !Number.isInteger(l.cents))) throw new TypeError('cents must be an integer');
  return lines.reduce((sum, l) => sum + l.cents, 0);
}

/** The largest line of an order, in integer cents. */
export function largestLine(lines) {
  if (!lines.length) throw new RangeError('an order needs a line');
  if (lines.some((l) => !Number.isInteger(l.cents))) throw new TypeError('cents must be an integer');
  return Math.max(...lines.map((l) => l.cents));
}
