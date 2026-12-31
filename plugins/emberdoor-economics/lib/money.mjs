/**
 * Money and days as whole numbers. Node standard library only.
 *
 * Every amount is held in minor units (cents), so a sum of a thousand lines is exact and two runs
 * give the same figure. Nothing here rounds: an amount with more decimals than its currency is refused.
 */

const DAY_MS = 86_400_000;

/**
 * 1234.5 or "1234.50" -> 123450. Returns null when the value is not an amount in this precision: "12.000" with two
 * decimals can mean twelve thousand, so it is refused and never read as 12.
 */
export function toMinor(value, decimals) {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '');
  if (!m || (m[3] ?? '').length > decimals) return null;
  const n = Number(m[2] + (m[3] ?? '').slice(0, decimals).padEnd(decimals, '0'));
  return Number.isSafeInteger(n) ? (m[1] && n !== 0 ? -n : n) : null;
}

/** 123450 -> "1234.50". */
export function fromMinor(n, decimals) {
  const s = String(Math.abs(n)).padStart(decimals + 1, '0');
  const whole = decimals ? `${s.slice(0, -decimals)}.${s.slice(-decimals)}` : s;
  return `${n < 0 ? '-' : ''}${whole}`;
}

/** An amount as a bank writes it: "1.234,56", "-1,234.56", "1 234,56 €". `decimal` is "," or ".". */
export function bankAmount(text, decimal, decimals) {
  // Only a currency may stand around the number. "(500)" or "500 DR" could mean minus: it is refused.
  const s = String(text).replace(/[\s\u00a0\u202f'\u2019]/g, '').replace(/\p{Sc}|^[A-Z]{3}(?=[\d+-])|(?<=\d)[A-Z]{3}$/gu, '');
  const group = decimal === ',' ? '\\.' : ',';
  const m = new RegExp(`^([+-]?)(\\d{1,3}(?:${group}\\d{3})+|\\d+)(?:\\${decimal}(\\d+))?(-?)$`).exec(s);
  if (!m || (m[1] && m[4])) return null;
  // Here the sign for the decimals is known, so zeros at the end say nothing: "12,5000" is 12.50.
  const minor = toMinor([m[2].replace(/[.,]/g, ''), (m[3] ?? '').replace(/0+$/, '')].filter(Boolean).join('.'), decimals);
  return minor === null || !(m[1] === '-' || m[4]) ? minor : 0 - minor;
}

const pad = (n, size = 2) => String(n).padStart(size, '0');
const stamp = (y, m, d) => Date.UTC(y, m - 1, d);
const iso = (ms) => { const d = new Date(ms); return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };

export const DATE_FORMATS = Object.freeze({
  'YYYY-MM-DD': /^(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})(?:[T ].*)?$/,
  'DD/MM/YYYY': /^(?<d>\d{1,2})[/.-](?<m>\d{1,2})[/.-](?<y>\d{4})(?: .*)?$/,
  'MM/DD/YYYY': /^(?<m>\d{1,2})[/.-](?<d>\d{1,2})[/.-](?<y>\d{4})(?: .*)?$/,
});

/** A written day in one of DATE_FORMATS as YYYY-MM-DD, or null when it is not a real day. */
export function readDay(text, format = 'YYYY-MM-DD') {
  const g = DATE_FORMATS[format]?.exec(String(text ?? '').trim())?.groups;
  if (!g) return null;
  const out = iso(stamp(+g.y, +g.m, +g.d));
  return out === `${g.y}-${pad(+g.m)}-${pad(+g.d)}` ? out : null;
}

export const isDay = (v) => typeof v === 'string' && v.length === 10 && readDay(v) === v;
export const addDays = (day, n) => iso(Date.parse(day) + n * DAY_MS);
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

/** The same day n months later. The 31st becomes the last day of a shorter month, not the 1st of the next. */
export function addMonths(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return iso(Date.UTC(y, m - 1 + n, Math.min(d, last)));
}
