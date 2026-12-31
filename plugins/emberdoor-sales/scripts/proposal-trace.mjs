#!/usr/bin/env node
// Does every amount of a proposal come from the estimate or from the version of the price book it names?
//
//   node proposal-trace.mjs --proposal <file.md> [--estimate <estimate.v1.json>] [--price-book <versioned.json>]
//                           [--decimal comma|point]
//
// An amount is a number beside a currency sign or code, and is traced with its currency. The price book
// given is a file of one version: { "version": "...", "rows": [ { "price": 20, "currency": "EUR" } ] }.
// "12.000" could be twelve or twelve thousand: say --decimal, or write it another way.
import { isNumber, isText, json, file, program } from '../lib/inputs.mjs';

const BOUNDARY = 'Boundary: an amount written without a currency sign or code is not seen, "$" is read as USD, a total the proposal computes itself has no source and is named, and a traced amount may still be used for the wrong thing.';
const SIGNS = { '€': 'EUR', $: 'USD', '£': 'GBP', euro: 'EUR', euros: 'EUR' };
const CUR = '(?:[€$£]|\\b(?:EUR|USD|GBP|CHF)\\b|\\beuros?\\b)';
const NUM = '(?<![\\d.,])(?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)*)';
const SHORT = '(?:\\s?(?:k|K|M|mln|mila|million[si]?|milion[ei])(?![\\p{L}]))';
const AMOUNT = new RegExp(`(${CUR})\\s?(${NUM}${SHORT}?)|(${NUM}${SHORT}?)\\s?(${CUR})`, 'giu');

/** { value } or { why } a written number cannot be read. */
export function read(written, decimal) {
  const text = written.replace(/[ \u00a0\u202f](?=\d{3})/g, '');
  if (!/^\d+([.,]\d+)*$/.test(text)) return { why: 'is shortened: write the figure in full' };
  const marks = text.replace(/\d/g, '');
  if (!marks) return { value: Number(text) };
  let point = decimal === 'comma' ? ',' : decimal === 'point' ? '.' : null;
  if (!point) {
    const last = marks.at(-1);
    if (new Set(marks).size === 2) point = last;
    else if (marks.length > 1) point = last === '.' ? ',' : '.';
    else if (text.length - text.indexOf(last) !== 4 || /^0[.,]/.test(text)) point = last;
    else return { why: 'can be read two ways: give --decimal comma or --decimal point' };
  }
  const [whole, fraction, ...rest] = text.split(point);
  const thousands = point === '.' ? ',' : '.';
  if (rest.length || fraction?.includes(thousands) || (whole.includes(thousands) && !new RegExp(`^\\d{1,3}(\\${thousands}\\d{3})+$`).test(whole))) return { why: 'is not written as one number' };
  return { value: Number(`${whole.replaceAll(thousands, '')}.${fraction ?? 0}`) };
}

program(import.meta.url, ['proposal', 'estimate', 'price-book', 'decimal'], BOUNDARY, (args, out) => {
  const text = file(args, out, 'proposal');
  if (!args.estimate && !args['price-book']) out.unmeasured.push('give --estimate or --price-book: there is nothing to trace to');
  if (args.decimal && !['comma', 'point'].includes(args.decimal)) out.unmeasured.push('--decimal is comma or point');
  const estimate = args.estimate ? json(args, out, 'estimate') : null;
  const book = args['price-book'] ? json(args, out, 'price-book') : null;
  if (estimate && estimate.schema !== 'estimate.v1') out.unmeasured.push('the estimate is not an estimate.v1');
  if (book && (!book.version || !Array.isArray(book.rows))) out.unmeasured.push('the price book needs a "version" and "rows"');
  else if (book?.rows.some((r) => !isText(r.currency))) out.unmeasured.push('every row of the price book needs a "currency"');
  if (text === null || out.unmeasured.length) return;
  // The totals of an estimate are money only when every item is: hours are not a price.
  const items = estimate?.items ?? [];
  const totals = items.every((i) => i.unit === 'eur') ? [estimate?.expected, ...Object.values(estimate?.confidenceInterval ?? {})] : [];
  const known = [
    ...[...totals, ...items.filter((i) => i.unit === 'eur').map((i) => i.likely)].map((value) => [value, estimate?.currency ?? 'EUR']),
    ...(book?.rows ?? []).map((r) => [r.price, r.currency]),
  ].filter(([value]) => isNumber(value));
  // "€20 100 times": after a leading sign, a space before three digits and then a word may be two numbers.
  const found = [...text.matchAll(AMOUNT)].map((m) => ({ sign: m[1] ?? m[4], written: m[2] ?? m[3], split: m[2] !== undefined && /\d[ \u00a0\u202f]\d{3}/.test(m[2]) && /^\s*\p{L}/u.test(text.slice(m.index + m[0].length)) }));
  if (!found.length) out.unmeasured.push('the proposal states no amount with a currency');
  for (const { sign, written, split } of found) {
    const currency = SIGNS[sign.toLowerCase()] ?? sign.toUpperCase();
    const got = split ? { why: 'can be read two ways: a number with a space, or two numbers' } : read(written, args.decimal);
    if (got.why) out.unmeasured.push(`${written} ${currency} ${got.why}`);
    else if (!known.some(([value, c]) => value === got.value && c.toUpperCase() === currency)) out.findings.push(`${written} ${currency} is in neither the estimate nor the price book`);
  }
  if (book) out.lines.push(`price book version ${book.version}`);
  out.checked = found.length;
});
