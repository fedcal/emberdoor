/**
 * The balance a bank export shows on the evening before a given day. Node standard library only.
 *
 *   openingBalance(text, spec, before, decimals, currency)
 *     -> { minor, date, later, assumed }   the last balance dated before `before`; `later` counts newer entries;
 *                                 `assumed` is the sentence to print when the export does not say its currency, or null
 *     -> { error }                it cannot be read with certainty, and why
 *
 * `spec` says how this bank writes things: dateColumn, balanceColumn, dateFormat, decimal, order; and, where the file leaves a
 * doubt about its currency, currency, currencyColumn, ignoreColumns, ignoreOutsideTable (lib/currency-marks.mjs).
 * Nothing is guessed: "01/02/2027" is two different days, and "1.234" two different amounts. A balance in another currency
 * than `currency` is refused: it is never added, and never called by the name of the plan's (#440).
 */

import { SETTINGS, readCurrency, settingProblems } from './currency-marks.mjs';
import { DATE_FORMATS, bankAmount, readDay } from './money.mjs';

export const ORDERS = ['oldest-first', 'newest-first'];

/** Records of a delimited file; quotes may hold delimiters, line breaks and doubled quotes. */
function records(text, delimiter) {
  const out = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (c === delimiter) { row.push(cell); cell = ''; }
    else if (c === '\n') { out.push([...row, cell]); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  return cell || row.length ? [...out, [...row, cell]] : out;
}

/** The heading row: banks write an address and a period above it. */
function table(text, spec) {
  const names = [spec.dateColumn, spec.balanceColumn];
  for (const delimiter of [';', ',', '\t']) {
    const rows = records(text, delimiter).map((r) => r.map((c) => c.trim()));
    const head = rows.findIndex((r) => names.every((n) => r.includes(n)));
    if (head !== -1) return { rows: rows.slice(head + 1), above: rows.slice(0, head), heading: rows[head], at: names.map((n) => rows[head].indexOf(n)) };
  }
  return null;
}

export function specProblems(spec) {
  if (spec === null || typeof spec !== 'object' || Array.isArray(spec)) return ['"bank" must say which export to read: file, dateColumn, balanceColumn, dateFormat, decimal'];
  const known = ['file', 'dateColumn', 'balanceColumn', 'dateFormat', 'decimal', 'order', 'currency', ...SETTINGS];
  const out = Object.keys(spec).filter((k) => !known.includes(k)).map((k) => `bank.${k} is not known`);
  for (const k of ['file', 'dateColumn', 'balanceColumn']) if (typeof spec[k] !== 'string' || !spec[k].trim()) out.push(`bank.${k} is missing`);
  if (!Object.hasOwn(DATE_FORMATS, spec.dateFormat ?? '')) out.push(`bank.dateFormat must be one of ${Object.keys(DATE_FORMATS).join(', ')}`);
  if (![',', '.'].includes(spec.decimal)) out.push('bank.decimal must be "," or ".", the sign before the cents');
  if (spec.order !== undefined && !ORDERS.includes(spec.order)) out.push(`bank.order must be ${ORDERS.join(' or ')}`);
  if (spec.currency !== undefined && !/^[A-Z]{3}$/.test(spec.currency)) out.push('bank.currency must be the currency of the statement, as a three-letter code');
  return [...out, ...settingProblems(spec).map(([k, why]) => `bank.${k} ${why}`)];
}

function orderOf(entries, declared) {
  if (declared) return declared;
  const steps = entries.slice(1).map((e, i) => Math.sign(Date.parse(e.date) - Date.parse(entries[i].date))).filter(Boolean);
  if (!steps.length || steps.some((s) => s !== steps[0])) return null;
  return steps[0] > 0 ? 'oldest-first' : 'newest-first';
}

export function openingBalance(text, spec, before, decimals, currency) {
  const found = table(text.replace(/^\uFEFF/, ''), spec);
  if (!found) return { error: `no line of the bank export holds both headings "${spec.dateColumn}" and "${spec.balanceColumn}"` };
  const [dateAt, balanceAt] = found.at;
  if (currency && spec.currency && spec.currency !== currency) return { error: `the statement is in ${spec.currency} (bank.currency) and the plan is in ${currency}: nothing was converted. Make a plan for that currency` };
  const said = currency ? readCurrency(found, { money: [balanceAt], words: [], date: dateAt, isDay: (t) => readDay(t, spec.dateFormat) !== null }, spec, { currency, whose: `the plan is in ${currency}`, at: 'bank', certain: spec.currency !== undefined }) : { assumed: null };
  if (said.error) return said;
  const entries = [];
  const blank = []; // days with an entry whose balance the bank left out
  for (const row of found.rows) {
    const [date, balance] = [row[dateAt] ?? '', row[balanceAt] ?? ''];
    const day = readDay(date, spec.dateFormat);
    if (!date || !balance) { if (day !== null) blank.push(day); continue; } // or a total, or an empty line
    const minor = bankAmount(balance, spec.decimal, decimals);
    if (day === null) return { error: `the bank export writes the date "${date}", which is not a day in the form ${spec.dateFormat}` };
    if (minor === null) return { error: `the bank export writes the balance "${balance}" on ${day}, which is not an amount with "${spec.decimal}" before the cents` };
    entries.push({ date: day, minor });
  }
  const usable = entries.filter((e) => e.date < before);
  if (!usable.length) return { error: `the bank export has no balance dated before ${before}, the first day of the forecast` };
  const date = usable.reduce((max, e) => (e.date > max ? e.date : max), usable[0].date);
  if (blank.some((day) => day >= date && day < before)) return { error: `the bank export has entries on or after ${date} with no balance, so ${date} may not show the last one` };
  const same = usable.filter((e) => e.date === date);
  const order = orderOf(entries, spec.order);
  if (new Set(same.map((e) => e.minor)).size > 1 && order === null) return { error: `the bank export has several balances on ${date} and does not show which is last: set bank.order to ${ORDERS.join(' or ')}` };
  return { minor: (order === 'newest-first' ? same[0] : same.at(-1)).minor, date, later: entries.length - usable.length, assumed: said.assumed };
}
