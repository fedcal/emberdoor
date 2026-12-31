/**
 * In which currency is a bank export? Node standard library only. One file in emberdoor-economics and emberdoor-accounting.
 *
 *   settingProblems(spec)                          what is wrong with the settings below, as [key, sentence]
 *   readCurrency(found, columns, spec, says)       { error } or { assumed }: the sentence to print at every run, or null
 *
 * The rule, for any export:
 *   1. The settings make it certain: `currencyColumn` holds the currency of each line, and nothing but the money itself is then
 *      looked at; `ignoreColumns` say nothing about the balance (the price of a card payment in dollars, a reason code);
 *      `ignoreOutsideTable` leaves out the rows above and below the table.
 *   2. Without them, a mark of another currency anywhere stops the reading, and the error names the setting that solves it.
 *   3. With no mark at all, or only a sign that several currencies use, the declared currency is assumed, and that is said.
 *
 * `found`: heading, above (the rows before it), rows (those after it). `columns`: money and words (positions; free text is not
 * read), date, isDay(text). `says`: currency, whose ("the plan is in EUR"), at (where the settings are), certain (somebody
 * declared the currency of this very statement, so nothing has to be assumed).
 */

const CODES = new Set(Intl.supportedValuesOf('currency'));
/** Codes that are also words or names: they need a number beside them, or a row or a column about the currency. */
const WORDS = new Set(['ALL', 'BAM', 'BOB', 'CAD', 'COP', 'CUP', 'GEL', 'MAD', 'PEN', 'SOS', 'TOP', 'TRY']);
/** The same, when they are not in capitals. */
const SMALL_WORDS = new Set([...WORDS, 'MOP', 'MUR', 'PHP', 'RON']);
const ABOUT = /curr|valut|divis|devis|w(?:ä|ae)hrung|moned|moeda|\bccy\b|^cur\.?$/i;
const NUMBERS = { EUR: '978', USD: '840', GBP: '826', CHF: '756' };
const LANGUAGES = ['en', 'it', 'fr', 'de', 'es', 'pt'];
const MAX_SHOWN = 40;
const LONGEST = 100; // of a cell that is an amount

const signOf = (code) => new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? '';
const SIGNS = Map.groupBy(CODES, signOf);
const NAMES = new Map(LANGUAGES.flatMap((l) => { const names = new Intl.DisplayNames(l, { type: 'currency' }); return [...CODES].map((c) => [names.of(c).toLowerCase(), c]); }));
/** A word that several currencies share stands for all of them. */
const FAMILIES = [[/^d(?:o|ó)l+ar(?:es|i|o|s)?$/i, SIGNS.get('$')], [/^sterlin(?:g|a|e|as)$/i, ['GBP']], [/^euros?$/i, ['EUR']], [/^yen$/i, ['JPY']], [/^(?:franc|francs|franchi|franco|francos|franken)$/i, [...CODES].filter((c) => /franc/i.test(new Intl.DisplayNames('en', { type: 'currency' }).of(c)))]];

const same = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ');
/** The currencies a mark can stand for; null when it is no mark. */
function meant(text) {
  const t = same(text);
  if (CODES.has(t.toUpperCase())) return [t.toUpperCase()];
  if (NAMES.has(t)) return [NAMES.get(t)];
  const sign = SIGNS.get(t.toUpperCase());
  return /\p{Sc}/u.test(t) && sign ? sign : FAMILIES.find(([word]) => word.test(t))?.[1] ?? null;
}
const mark = (text, where, sure = true) => ({ text: text.trim(), codes: meant(text) ?? [], where, sure });

/** Every mark in a heading or in a row outside the table. */
function within(cell, where, { about = false, alone = false } = {}) {
  const words = cell.match(/\p{L}+/gu) ?? [];
  const codes = words.filter((w) => {
    if (w.length !== 3 || !CODES.has(w.toUpperCase())) return false;
    const capitals = w === w.toUpperCase();
    if (about || !(capitals ? WORDS : SMALL_WORDS).has(w.toUpperCase())) return true;
    return (alone && cell.trim() === w) || (capitals && new RegExp(`(?<!\\p{L})${w}\\s*[-+]?\\d|\\d\\s*${w}(?!\\p{L})`, 'u').test(cell));
  });
  const flat = cell.trim().replace(/\s+/g, ' ');
  const names = [...NAMES.keys()].filter((n) => n.includes(' ') && flat.toLowerCase().includes(n)).map((n) => flat.slice(flat.toLowerCase().indexOf(n)).slice(0, n.length));
  const families = names.length ? [] : words.filter((w) => FAMILIES.some(([word]) => word.test(w)));
  return [...codes.map((w) => mark(w, where, about || !WORDS.has(w.toUpperCase()))), ...[...names, ...families, ...(cell.match(/\p{Sc}/gu) ?? [])].map((t) => mark(t, where))];
}

/** What stands beside the figures of a cell that is nothing but an amount: "" when it is bare, null when it is no amount. */
const beside = (cell) => { const m = cell.length > LONGEST ? null : /^([^\d]*?)[-+(]?\s*\d[\d.,'\u2019\s]*[-)]?([^\d]*)$/u.exec(cell); return m ? `${m[1]} ${m[2]}`.replace(/[-+()]/g, ' ').trim() : null; };

function inMoney(cells, where) {
  return cells.map(beside).filter(Boolean).map((t) => mark(t, where));
}

function inColumn(heading, cells, where, isDay) {
  const filled = cells.filter(Boolean);
  if (ABOUT.test(heading)) { // here a mark that nobody knows is not the declared currency either
    return filled.filter((c) => !isDay(c) && (/^\d{3}$/.test(c) || beside(c) !== '') && !/^\d+([./-]\d+)+$/.test(c)).flatMap((c) => {
      const code = Object.keys(NUMBERS).find((k) => NUMBERS[k] === c);
      const marks = within(c, where, { about: true });
      return code ? [{ text: c, codes: [code], where, sure: true }] : marks.length ? marks : [mark(c, where)];
    });
  }
  if (filled.length && filled.every(meant)) return filled.map((c) => mark(c, where));
  return filled.filter((c) => { const t = beside(c); return t && meant(t) && (!WORDS.has(t.toUpperCase()) || /[.,]\d{2}\D*$/.test(c)); }).map((c) => mark(beside(c), where));
}

function marksOf({ heading, above, rows }, { money, words, date, isDay }, spec) {
  const inside = (row) => isDay(row[date] ?? '');
  const cells = (i) => rows.filter(inside).map((row) => row[i] ?? '');
  const column = (i) => ({ kind: money.includes(i) ? 'money' : 'column', name: heading[i] });
  const named = spec.currencyColumn === undefined ? -1 : heading.indexOf(spec.currencyColumn);
  const left = [...money, ...words, date, ...(spec.ignoreColumns ?? []).map((n) => heading.indexOf(n))];
  const main = money.flatMap((i) => [...within(heading[i], column(i)), ...inMoney(cells(i), column(i))]);
  if (named !== -1) {
    const where = { kind: 'named', name: heading[named] };
    return [...main, ...rows.filter((r) => inside(r) && money.some((i) => r[i])).map((r) => mark(r[named] ?? '', where))];
  }
  const outside = spec.ignoreOutsideTable ? [] : [...above.map((row, i) => [row, i + 1]), ...rows.map((row, i) => [row, above.length + i + 2]).filter(([row]) => !inside(row))];
  return [
    ...main,
    ...heading.flatMap((h, i) => (left.includes(i) ? [] : [...within(h, column(i)), ...inColumn(h, cells(i), column(i), isDay)])),
    ...outside.flatMap(([row, n]) => row.flatMap((cell) => within(cell, { kind: 'outside', name: n }, { about: row.some((c) => ABOUT.test(c)), alone: true }))),
  ];
}

/** Text of the file, safe to print. */
const shown = (text) => String(text).replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, MAX_SHOWN);
const PLACE = { money: (n) => `in the column "${shown(n)}"`, column: (n) => `in the column "${shown(n)}"`, named: (n) => `in the column "${shown(n)}"`, outside: (n) => `in row ${n}, outside the table` };
const WAY = {
  money: (c) => `Use the export of an account in ${c}`,
  named: (c) => `Use the export of an account in ${c}`,
  column: (c, at) => `If that column says nothing about the balance, add it to ${at}.ignoreColumns; if another one holds the currency of each line, name it in ${at}.currencyColumn`,
  outside: (c, at) => `If that row is about something else, set ${at}.ignoreOutsideTable to true; if a column holds the currency of each line, name it in ${at}.currencyColumn`,
};

export function settingProblems(spec) {
  const names = (v) => Array.isArray(v) && v.every((n) => typeof n === 'string' && n.trim());
  return [
    ...(spec.currencyColumn === undefined || names([spec.currencyColumn]) ? [] : [['currencyColumn', 'must be the heading of the column that holds the currency of each line']]),
    ...(spec.ignoreColumns === undefined || names(spec.ignoreColumns) ? [] : [['ignoreColumns', 'must be a list of headings']]),
    ...(spec.ignoreOutsideTable === undefined || typeof spec.ignoreOutsideTable === 'boolean' ? [] : [['ignoreOutsideTable', 'must be true or false']]),
  ];
}
export const SETTINGS = ['currencyColumn', 'ignoreColumns', 'ignoreOutsideTable'];

export function readCurrency(found, columns, spec, { currency, whose, at, certain = false }) {
  const asked = [...(spec.ignoreColumns ?? []), ...(spec.currencyColumn === undefined ? [] : [spec.currencyColumn])];
  const missing = asked.find((n) => !found.heading.includes(n));
  if (missing !== undefined) return { error: `the bank export has no column "${shown(missing)}", which ${at} names` };
  if (asked.some((n) => [...columns.money, columns.date].includes(found.heading.indexOf(n)))) return { error: `${at}.ignoreColumns and ${at}.currencyColumn cannot name the column of the days or of the money` };
  const all = marksOf(found, columns, spec);
  const own = (m) => m.codes.length === 1 && m.codes[0] === currency;
  const said = all.some(own);
  // "CONTO TOP 10" is no currency in an export that says its own; in one that says none, nobody can tell.
  const other = all.find((m) => !m.codes.includes(currency) && (m.sure || !said));
  if (other) {
    const speaks = other.text ? `the bank export speaks of "${shown(other.text)}" ${PLACE[other.where.kind](other.where.name)}` : `a line of the bank export has no currency ${PLACE[other.where.kind](other.where.name)}`;
    return { error: `${speaks}, and ${whose}: nothing was converted. ${WAY[other.where.kind](currency, at)}` };
  }
  if (said || certain) return { assumed: null };
  const taken = `its amounts are taken to be in ${currency}, the currency you declared. Check that the account is in ${currency}`;
  const but = spec.ignoreColumns?.length || spec.ignoreOutsideTable ? 'apart from what you left out, ' : '';
  return { assumed: all.length ? `${but}the bank export writes only "${shown(all[0].text)}", which several currencies use: ${taken}` : `${but}the bank export names no currency: ${taken}` };
}
