/**
 * A statement of one account against its entries, line by line. Node standard library only; every sum is exact.
 *
 *   readLines(text, spec, decimals)            { lines: [{ line, date, units, text }], assumed } or { error }; `assumed` is the
 *                                              sentence to print when the export does not say its currency, or null
 *   matchLines(outside, inside, days)          { pairs, outside, inside }: what is left on each side has `could`, the lines
 *                                              of the other side it may be, and nobody chose
 *
 * `spec` says how this bank writes things: dateColumn, amountColumn (or inColumn and outColumn), textColumn, dateFormat,
 * decimal, currency; and, where the file leaves a doubt about its currency, the settings of lib/currency-marks.mjs. A line that speaks of another currency stops the reading. Nothing is guessed: "01/02/2026" is two days, "1.234" two amounts, and two payments of one amount may be either.
 */
import { parseAmount } from './amount.mjs';
import { SETTINGS, readCurrency, settingProblems } from './currency-marks.mjs';
import { kernel } from './kernel.mjs';

const DAY_MS = 86_400_000;
export const DATE_FORMATS = Object.freeze({
  'YYYY-MM-DD': /^(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})(?:[T ].*)?$/,
  'DD/MM/YYYY': /^(?<d>\d{1,2})[/.-](?<m>\d{1,2})[/.-](?<y>\d{4})(?: .*)?$/,
  'MM/DD/YYYY': /^(?<m>\d{1,2})[/.-](?<d>\d{1,2})[/.-](?<y>\d{4})(?: .*)?$/,
});
const KNOWN = ['dateColumn', 'amountColumn', 'inColumn', 'outColumn', 'textColumn', 'dateFormat', 'decimal', 'currency', 'matchDays', ...SETTINGS];

const named = (v) => typeof v === 'string' && v.trim() !== '';

/** What is missing in the description of a statement, as questions. */
export function specProblems(spec) {
  if (!kernel.isObject(spec)) return ['how does this statement write its lines?'];
  return [
    ...Object.keys(spec).filter((k) => !KNOWN.includes(k)).map((k) => `${kernel.brief(k)} is not known`),
    ...(named(spec.dateColumn) ? [] : ['dateColumn: which heading is over the days?']),
    ...(named(spec.amountColumn) !== (named(spec.inColumn) && named(spec.outColumn)) ? [] : ['amountColumn, or inColumn and outColumn: which headings are over the amounts?']),
    ...(Object.hasOwn(DATE_FORMATS, spec.dateFormat ?? '') ? [] : [`dateFormat: how is a day written? (${Object.keys(DATE_FORMATS).join(', ')})`]),
    ...([',', '.'].includes(spec.decimal) ? [] : ['decimal: which sign stands before the cents? ("," or ".")']),
    ...(/^[A-Z]{3}$/.test(spec.currency ?? '') ? [] : ['currency: in which currency is this account, as a three-letter code?']),
    ...settingProblems(spec).map(([k, why]) => `${k} ${why}`),
    ...(Number.isInteger(spec.matchDays) && spec.matchDays >= 0 ? [] : ['matchDays: how many days may pass between the entry and the bank line?']),
  ];
}

function readDay(text, format) {
  const g = DATE_FORMATS[format].exec(text)?.groups;
  const day = g ? `${g.y}-${g.m.padStart(2, '0')}-${g.d.padStart(2, '0')}` : null;
  return kernel.isDate(day) ? day : null;
}

/** "1.234,56" or "-1,234.56 €". "(500)" could mean minus, so it is refused. */
function readAmount(text, decimal, decimals) {
  const s = text.replace(/[\s\u00a0\u202f'\u2019]/g, '').replace(/\p{Sc}|^[A-Z]{3}(?=[\d+-])|(?<=\d)[A-Z]{3}$/gu, '');
  const group = decimal === ',' ? '\\.' : ',';
  const m = new RegExp(`^([+-]?)(\\d{1,3}(?:${group}\\d{3})+|\\d+)(?:\\${decimal}(\\d+))?$`).exec(s);
  if (!m) return null;
  const cents = (m[3] ?? '').replace(/0+$/, '');
  return parseAmount(`${m[1] === '-' ? '-' : ''}${m[2].replace(/[.,]/g, '')}${cents ? `.${cents}` : ''}`, decimals);
}

/** The heading row: banks write an address and a period above it. */
function table(text, names) {
  for (const delimiter of [';', ',', '\t']) {
    const got = kernel.parseCsv(text, { delimiter });
    if (!got.ok) continue;
    const rows = got.value.map((r) => r.map((c) => c.trim()));
    const head = rows.findIndex((r) => names.every((n) => r.includes(n)));
    if (head !== -1) return { rows: rows.slice(head + 1), above: rows.slice(0, head), heading: rows[head], first: head + 2, at: (name) => rows[head].indexOf(name) };
  }
  return null;
}

export function readLines(text, spec, decimals, at = 'accounting.statements') {
  const amounts = named(spec.amountColumn) ? [[spec.amountColumn, 1n]] : [[spec.inColumn, 1n], [spec.outColumn, -1n]];
  const names = [spec.dateColumn, ...amounts.map(([n]) => n), ...(named(spec.textColumn) ? [spec.textColumn] : [])];
  const found = table(text.replace(/^\uFEFF/, ''), names);
  if (!found) return { error: `no line of the statement holds the headings ${names.map((n) => `"${kernel.brief(n)}"`).join(', ')}` };
  const money = amounts.map(([n]) => found.at(n));
  const words = [spec.dateColumn, ...(named(spec.textColumn) ? [spec.textColumn] : [])].map(found.at);
  const said = readCurrency(found, { money, words, date: words[0], isDay: (t) => readDay(t, spec.dateFormat) !== null }, spec, { currency: spec.currency, whose: `the account is said to be in ${spec.currency}`, at });
  if (said.error) return said;
  const lines = [];
  for (const [i, row] of found.rows.entries()) {
    const line = found.first + i;
    const cells = amounts.map(([name, sign]) => ({ text: row[found.at(name)] ?? '', sign })).filter((c) => c.text);
    const day = row[found.at(spec.dateColumn)] ?? '';
    if (!day && !cells.length) continue; // an empty line, or a total with only words
    const date = readDay(day, spec.dateFormat);
    // A bank with two columns may write the money that went out with its own minus: one sign is enough.
    const units = cells.length === 1 ? readAmount(cells[0].text, spec.decimal, decimals) : null;
    if (date === null || units === null) return { error: `row ${line} of the statement cannot be read with certainty: the day is "${kernel.brief(day)}" and the amount "${kernel.brief(cells.map((c) => c.text).join(' and '))}"` };
    const signed = cells[0].sign < 0n && units > 0n ? -units : units;
    lines.push({ line, date, units: signed, text: named(spec.textColumn) ? row[found.at(spec.textColumn)] ?? '' : '' });
  }
  return lines.length ? { lines, assumed: said.assumed } : { error: 'the statement has no line with a day and an amount' };
}

const apart = (a, b) => Math.abs(Date.parse(a.date) - Date.parse(b.date)) / DAY_MS;

/** As many lines on each side with one amount and one day: whichever goes with whichever, nothing is left. */
function sameDay(outside, inside) {
  const key = (x) => `${x.units} ${x.date}`;
  const [a, b] = [Map.groupBy(outside, key), Map.groupBy(inside, key)];
  return [...a].filter(([k, list]) => b.get(k)?.length === list.length).flatMap(([k, list]) => list.map((o, i) => [o, b.get(k)[i]]));
}

export function matchLines(outside, inside, days) {
  const pairs = sameDay(outside, inside);
  const used = new Set(pairs.flat());
  const free = (list) => list.filter((x) => !used.has(x));
  const could = (x, others) => free(others).filter((y) => y.units === x.units && apart(x, y) <= days);
  for (let more = true; more;) {
    more = false;
    for (const o of free(outside)) {
      const mine = could(o, inside);
      if (mine.length !== 1 || could(mine[0], outside).length !== 1) continue;
      pairs.push([o, mine[0]]);
      used.add(o).add(mine[0]);
      more = true;
    }
  }
  const left = (list, others) => free(list).map((x) => ({ ...x, could: could(x, others) }));
  return { pairs, outside: left(outside, inside), inside: left(inside, outside) };
}
