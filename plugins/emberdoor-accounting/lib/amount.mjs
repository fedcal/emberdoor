/**
 * Amounts of money without rounding. Node standard library only.
 *
 * An amount is text ("1234.50") outside and a BigInt of its smallest unit (123450n) inside, so a sum
 * is exact however many lines it has. A JavaScript number is refused: 0.1 + 0.2 is not 0.3 there.
 * An amount with more decimals than its currency is refused too, and never rounded.
 */

const AMOUNT = /^(-?)(\d+)(?:\.(\d+))?$/;
export const DECIMALS = Object.freeze([0, 2, 3]);
/** The longest value a register may hold (see bounds.mjs). A longer text is no amount either. */
export const MAX_TEXT = 10_000;

/**
 * "1234.5" with 2 decimals -> 123450n; null when the text is not an amount in that currency. `decimals`
 * can come from a row, and it decides how long the number gets: only the three known values are taken.
 */
export function parseAmount(text, decimals) {
  if (!DECIMALS.includes(decimals) || text?.length > MAX_TEXT) return null;
  const m = typeof text === 'string' ? AMOUNT.exec(text.trim()) : null;
  if (!m || (m[3] ?? '').length > decimals) return null;
  const units = BigInt(m[2] + (m[3] ?? '').padEnd(decimals, '0'));
  return m[1] ? -units : units;
}

/** 123450n with 2 decimals -> "1234.50". */
export function formatAmount(units, decimals) {
  const digits = String(units < 0n ? -units : units).padStart(decimals + 1, '0');
  const whole = decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits;
  return units < 0n ? `-${whole}` : whole;
}

export const sum = (list) => list.reduce((total, units) => total + units, 0n);
export const size = (units) => (units < 0n ? -units : units);
