/**
 * Numbers in a text that look like the number of a payment card and pass the Luhn check digit.
 * Node standard library only.
 */

/**
 * 13 to 19 digits in one piece, in groups of four, or in the groups 4-6-5; the first digit is 2 to 6, which leaves out
 * times in milliseconds. A letter or a digit right beside it makes it part of something longer, and a digit and a dot before it a decimal.
 */
const LOOKS = /(?<![0-9A-Za-z]|\d[ .-])(?:[2-6]\d{12,18}|[2-6]\d{3}([ -])\d{4}\1\d{4}\1\d{1,4}(?:\1\d{1,3})?|[2-6]\d{3}([ -])\d{6}\2\d{5})(?![0-9A-Za-z]|\.\d|[ -]\d)/g;

/** The Luhn check digit, over a text of digits only. */
export function passesLuhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const d = Number(digits[digits.length - 1 - i]);
    const twice = d * 2;
    sum += i % 2 === 0 ? d : twice > 9 ? twice - 9 : twice;
  }
  return digits.length > 0 && sum % 10 === 0;
}

/** [{ line, digits, ending }]: never the number itself, which would copy it into a log. */
export function cardNumbersIn(text) {
  const found = [];
  let line = 1;
  let from = 0;
  for (const m of text.matchAll(LOOKS)) {
    const digits = m[0].replace(/\D/g, '');
    if (!passesLuhn(digits)) continue;
    for (; from < m.index; from += 1) if (text[from] === '\n') line += 1;
    found.push({ line, digits: digits.length, ending: digits.slice(-4) });
  }
  return found;
}
