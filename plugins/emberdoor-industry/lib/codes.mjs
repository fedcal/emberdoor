/**
 * Check digits of codes a business writes by hand or types from a label. Node standard library only.
 *
 *   gtinProblem(text)       GTIN-8, -12, -13, -14: the last digit weighs the others 3, 1, 3, 1 from the right
 *   ssccProblem(text)       SSCC, 18 digits, the same rule
 *   containerProblem(text)  ISO 6346 freight-container number, four letters and seven digits
 *
 * A right check digit says that the code was typed without a slip. It does not say who the code belongs to.
 * GTIN and SSCC: GS1 General Specifications, Release 26.0 (ratified January 2026), section 7.9.1, tables 7-8 and 7-9,
 * read on 2026-12-31 at https://ref.gs1.org/standards/genspecs/.
 * Containers: https://www.bic-code.org/check-digit-calculator/ gives the format and says that a check digit exists. The
 * arithmetic (letter values, powers of 2, modulo 11) is not established: no official text that can be read was found.
 * Secondary sources agree with it, and it is tested on public codes.
 */
const digits = (s) => String(s ?? '').replace(/[\s-]/g, '');
const mod10 = (code) => { const sum = [...code.slice(0, -1)].reverse().reduce((n, d, i) => n + Number(d) * (i % 2 ? 1 : 3), 0); return (10 - (sum % 10)) % 10; };
const ends = (code) => (mod10(code) === Number(code.at(-1)) ? null : `the check digit is ${code.at(-1)} and should be ${mod10(code)}: one digit was mistyped`);

export function gtinProblem(text) {
  const code = digits(text);
  if (/^\d(?:\.\d+)?E\+\d+$/i.test(code.replace(',', '.'))) return 'a spreadsheet turned the code into a rounded number: format the column as text and enter it again';
  if (!/^\d+$/.test(code)) return 'it is not made of digits';
  if (![8, 12, 13, 14].includes(code.length)) return `it has ${code.length} digits, and a GTIN has 8, 12, 13 or 14${[7, 11].includes(code.length) ? ' (a spreadsheet may have dropped a zero at the start)' : ''}`;
  if (/^0+$/.test(code)) return 'it is all zeros';
  return ends(code);
}
export function ssccProblem(text) {
  const code = digits(text).replace(/^\(?00\)?(?=\d{18}$)/, '');
  return /^\d{18}$/.test(code) ? ends(code) : 'an SSCC has 18 digits';
}
const LETTER = Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c, i) => [c, 10 + i + Math.floor((i + 9) / 10)]));
export function containerProblem(text) {
  const code = digits(text).toUpperCase();
  if (!/^[A-Z]{3}[UJZ]\d{7}$/.test(code)) return 'a container number has three letters, then U, J or Z, then seven digits';
  const sum = [...code.slice(0, 10)].reduce((n, c, i) => n + (LETTER[c] ?? Number(c)) * 2 ** i, 0);
  const check = (sum % 11) % 10;
  return check === Number(code.at(-1)) ? null : `the check digit is ${code.at(-1)} and should be ${check}: one character was mistyped`;
}
export const unitProblem = (text) => (/^[A-Za-z]/.test(String(text).trim()) ? containerProblem(text) : ssccProblem(text));
