/** One total of integer cents per currency, keys in alphabetical order. */
export function totalsByCurrency(lines) {
  const sums = new Map();
  for (const { currency, cents } of lines) {
    if (!Number.isInteger(cents)) throw new TypeError('cents must be an integer');
    sums.set(currency, (sums.get(currency) ?? 0) + cents);
  }
  return Object.fromEntries([...sums].sort(([a], [b]) => (a < b ? -1 : 1)));
}
