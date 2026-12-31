/**
 * Which currency does a bank export speak of? Node standard library only.
 *
 *   currencyClash({ above, heading, rows }, { amounts, words }, currency) -> null, or the mark that is not `currency`
 *   currencyNotice(the same) -> null when the export itself says `currency`, or the sentence to print at every run when it does not
 *
 * `above` are the rows before the heading; `amounts` the positions of the columns that are read as money; `words` those of the
 * day and of the free text, which are not looked at. A currency can stand beside an amount, in the heading of its column, in
 * a column of its own, or in any line above the table. A mark nobody knows is not `currency` either: nothing is added on a guess.
 */

const CODES = new Set(Intl.supportedValuesOf('currency'));
const ABOUT_CURRENCY = /curr|valut|divis|devis|w(?:ä|ae)hrung|moned|moeda|\bccy\b/i;
const LANGUAGES = ['en', 'it', 'fr', 'de', 'es', 'pt'];

/** How a bank in the country of this currency signs its own amounts: "$" for USD and for CAD. */
const signOf = (currency) => new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? '';
const namesOf = (currency) => LANGUAGES.map((l) => new Intl.DisplayNames(l, { type: 'currency' }).of(currency).toLowerCase());
const codesIn = (text) => (String(text).match(/(?<![A-Za-z])[A-Z]{3}(?![A-Za-z])/g) ?? []).filter((c) => CODES.has(c));

/** The currency signs and codes that stand beside a number. */
const beside = (text) => [...(String(text).match(/\p{Sc}/gu) ?? []), ...(String(text).match(/(?<![A-Za-z])[A-Z]{3}(?![A-Za-z])/g) ?? [])];

/** Codes that are also words or names in capitals ("CONTO TOP", "BOB SMITH"): above the table they need a number beside them. */
const WORDS = new Set(['ALL', 'BAM', 'BOB', 'CAD', 'COP', 'CUP', 'GEL', 'MAD', 'PEN', 'SOS', 'TOP', 'TRY']);
const BY_NAME = [[/\b(?:dollar[ios]|d(?:ó|o)lares)\b/i, '$'], [/\bsterline\b|\b(?:pounds?|livres?|pfund) sterling\b|\blibras? esterlinas?\b/i, '£']];
const byNumber = (code, text) => new RegExp(`(?<![A-Za-z])${code}\\s*[-+]?\\d|\\d\\s*${code}(?![A-Za-z])`).test(text);

/** The marks in one line above the table; `sure` is false for a code that may be a word there. */
function inLine(row) {
  const about = row.some((c) => ABOUT_CURRENCY.test(c));
  return row.flatMap((cell) => [
    ...codesIn(cell).filter((c) => about || !WORDS.has(c) || cell === c || byNumber(c, cell)).map((mark) => ({ mark, sure: about || !WORDS.has(mark) })),
    ...[...(cell.match(/\p{Sc}/gu) ?? []), ...BY_NAME.filter(([name]) => name.test(cell)).map(([, sign]) => sign)].map((mark) => ({ mark, sure: true })),
  ]);
}

/** The marks in a column that is not money, a day or free text; nothing when it does not hold a currency. */
function inColumn(heading, cells) {
  const filled = cells.filter(Boolean);
  if (!filled.length) return [];
  if (filled.every((c) => CODES.has(c))) return filled;
  // "Valuta" is also the day on which the money counts, so only words are read there.
  return ABOUT_CURRENCY.test(heading) ? filled.filter((c) => /^[\p{L} .()$€£]+$/u.test(c)) : [];
}

const saysIt = (mark, currency) => mark.toUpperCase() === currency || namesOf(currency).includes(mark.toLowerCase());

function marksOf({ above, heading, rows }, { amounts, words }, currency) {
  const others = heading.map((_, i) => i).filter((i) => !amounts.includes(i) && !words.includes(i));
  const over = above.flatMap(inLine);
  const marks = [
    ...over.filter((m) => m.sure).map((m) => m.mark),
    ...amounts.flatMap((i) => [...codesIn(heading[i]), ...(heading[i].match(/\p{Sc}/gu) ?? [])]),
    ...rows.flatMap((row) => amounts.flatMap((i) => beside(row[i] ?? ''))),
    ...others.flatMap((i) => inColumn(heading[i], rows.map((row) => row[i] ?? ''))),
  ];
  // "CONTO TOP 10" is no currency in an export that says its own; in one that says none, nobody can tell.
  return marks.some((m) => saysIt(m, currency)) ? marks : [...marks, ...over.map((m) => m.mark)];
}

export function currencyClash(found, columns, currency) {
  const [sign, marks] = [signOf(currency), new Set(marksOf(found, columns, currency))];
  return [...marks].find((m) => m !== sign && !saysIt(m, currency)) ?? null;
}

export function currencyNotice(found, columns, currency) {
  const marks = [...new Set(marksOf(found, columns, currency))];
  const taken = `its amounts are taken to be in ${currency}, the currency you declared. Check that the account is in ${currency}`;
  if (!marks.length) return `the bank export names no currency: ${taken}`;
  if (marks.some((m) => saysIt(m, currency))) return null;
  const shared = [...CODES].some((c) => c !== currency && signOf(c) === marks[0]); // what is left is the sign of `currency`
  return shared ? `the bank export writes only "${marks[0]}", a sign that several currencies use: ${taken}` : null;
}
