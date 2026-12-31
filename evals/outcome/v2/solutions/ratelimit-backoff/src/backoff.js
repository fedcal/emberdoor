/** Exponential wait before a retry: `baseMs` for the first attempt, doubled each time, at most `maxMs`. */
export function backoffMs(attempt, { baseMs, maxMs }) {
  if (!Number.isInteger(attempt) || attempt < 1) throw new RangeError('attempt must be a positive integer');
  return Math.min(maxMs, baseMs * 2 ** (attempt - 1));
}
