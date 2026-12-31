/**
 * Which currency does a bank export speak of? Node standard library only.
 *
 *   currencyClash({ above, heading, rows }, { amounts, words }, currency) -> null, or the mark that is not `currency`
 *   currencyNotice(the same) -> null when the export itself says `currency`, or the sentence to print at every run when it does not
 *
 * `above` are the rows before the heading; `amounts` the positions of the columns that are read as money; `words` those of the
 * day and of the free text, which are not looked at. A currency can stand beside an amount, in the heading of its column, in
 * a column of its own, or above the table. A mark nobody knows is not `currency` either: nothing is added on a guess.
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

/** The marks in a column that is not money, a day or free text; nothing when it does not hold a currency. */
function inColumn(heading, cells) {
  const filled = cells.filter(Boolean);
  if (!filled.length) return [];
  if (filled.every((c) => CODES.has(c))) return filled;
  // "Valuta" is also the day on which the money counts, so only words are read there.
  return ABOUT_CURRENCY.test(heading) ? filled.filter((c) => /^[\p{L} .()$€£]+$/u.test(c)) : [];
}

function marksOf({ above, heading, rows }, { amounts, words }) {
  const others = heading.map((_, i) => i).filter((i) => !amounts.includes(i) && !words.includes(i));
  return [
    ...above.filter((row) => row.some((c) => ABOUT_CURRENCY.test(c))).flatMap((row) => row.flatMap(codesIn)),
    ...amounts.flatMap((i) => [...codesIn(heading[i]), ...(heading[i].match(/\p{Sc}/gu) ?? [])]),
    ...rows.flatMap((row) => amounts.flatMap((i) => beside(row[i] ?? ''))),
    ...others.flatMap((i) => inColumn(heading[i], rows.map((row) => row[i] ?? ''))),
  ];
}

const saysIt = (mark, currency) => mark.toUpperCase() === currency || namesOf(currency).includes(mark.toLowerCase());

export function currencyClash(found, columns, currency) {
  const [sign, marks] = [signOf(currency), new Set(marksOf(found, columns))];
  return [...marks].find((m) => m !== sign && !saysIt(m, currency)) ?? null;
}

export function currencyNotice(found, columns, currency) {
  const marks = [...new Set(marksOf(found, columns))];
  const taken = `its amounts are taken to be in ${currency}, the currency you declared. Check that the account is in ${currency}`;
  if (!marks.length) return `the bank export names no currency: ${taken}`;
  if (marks.some((m) => saysIt(m, currency))) return null;
  const shared = [...CODES].some((c) => c !== currency && signOf(c) === marks[0]); // what is left is the sign of `currency`
  return shared ? `the bank export writes only "${marks[0]}", a sign that several currencies use: ${taken}` : null;
}
