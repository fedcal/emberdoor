/**
 * An amount written in two ways is one amount (ROADMAP M106): `1.200.000 €`, `EUR 1,200,000` and `1200000`.
 * Where a single separator can be read both ways (`1.200`), both readings count, so the caller asks.
 * A scale word (`1,2 milioni`) or a rounded figure is not read.
 */
// Symbols, the codes in common use and the words an amount is written with in English and Italian.
const CURRENCY = /[€$£¥₹]|(?<!\p{L})(?:EUR|USD|GBP|CHF|JPY|SEK|NOK|DKK|PLN|CZK|HUF|RON|CNY|INR|BRL|CAD|AUD|kr|euros?|dollars?|dollari|dollaro|pounds?|sterline|sterlina|franchi|franco|francs?|yen|corone|corona)(?!\p{L})/giu;
const NUMBER = /(?<![\p{L}\p{N}])(?:\d{1,3}(?:[.,' ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(?![\p{L}\p{N}])/gu;
const WHOLE = new RegExp(`^(?:${NUMBER.source})$`, 'u');

const plain = (text) => text.normalize('NFKC').replace(CURRENCY, ' ');

function readings(token) {
  const digits = token.replace(/[' ]/g, '');
  const marks = digits.match(/[.,]/g) ?? [];
  const joined = () => digits.replace(/[.,]/g, '');
  const decimal = () => {
    const at = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
    return `${digits.slice(0, at).replace(/[.,]/g, '')}.${digits.slice(at + 1)}`;
  };
  let found;
  if (!marks.length) found = [digits];
  else if (new Set(marks).size > 1) found = [decimal()];
  else if (marks.length > 1) found = [joined()];
  else found = /[.,]\d{3}$/.test(digits) ? [joined(), decimal()] : [decimal()];
  return found.map((n) => String(Number(n)));
}

/** The readings of a value that is an amount and nothing else, or null. */
export function amountOf(value) {
  const bare = plain(value).trim();
  return WHOLE.test(bare) ? readings(bare) : null;
}

/** Every reading of every number in a text. */
export function amountsIn(text) {
  return new Set((plain(text).match(NUMBER) ?? []).flatMap(readings));
}
