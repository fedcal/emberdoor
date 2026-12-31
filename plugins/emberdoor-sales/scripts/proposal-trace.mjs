#!/usr/bin/env node
// Does every amount of a proposal come from the estimate or from the version of the price book it names?
//
//   node proposal-trace.mjs --proposal <file.md> [--estimate <estimate.v1.json>] [--price-book <versioned.json>]
//
// An amount is a number beside a currency sign or code. The price book given is a file of one version:
// { "version": "...", "rows": [ { "price": 20, "currency": "EUR" } ] }.
import { isNumber, json, file, program } from '../lib/inputs.mjs';

const BOUNDARY = 'Boundary: an amount written without a currency sign or code is not seen, and a traced amount may still be used for the wrong thing.';
const AMOUNT = /(?:[€$£]|\b(?:EUR|USD|GBP|CHF)\b)\s?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s?(?:€|\b(?:EUR|USD|GBP|CHF)\b|\beuros?\b)/giu;

program(import.meta.url, ['proposal', 'estimate', 'price-book'], BOUNDARY, (args, out) => {
  const text = file(args, out, 'proposal');
  if (!args.estimate && !args['price-book']) out.unmeasured.push('give --estimate or --price-book: there is nothing to trace to');
  const estimate = args.estimate ? json(args, out, 'estimate') : null;
  const book = args['price-book'] ? json(args, out, 'price-book') : null;
  if (estimate && estimate.schema !== 'estimate.v1') out.unmeasured.push('the estimate is not an estimate.v1');
  if (book && (!book.version || !Array.isArray(book.rows))) out.unmeasured.push('the price book needs a "version" and "rows"');
  if (text === null || out.unmeasured.length) return;
  const known = [
    estimate?.expected, ...Object.values(estimate?.confidenceInterval ?? {}),
    ...(estimate?.items ?? []).filter((i) => i.unit === 'eur').map((i) => i.likely),
    ...(book?.rows ?? []).map((r) => r.price),
  ].filter(isNumber);
  const found = [...text.matchAll(AMOUNT)].map((m) => (m[1] ?? m[2]));
  if (!found.length) out.unmeasured.push('the proposal states no amount with a currency');
  for (const written of found) {
    if (!known.includes(Number(written.replaceAll(',', '')))) out.findings.push(`${written} is in neither the estimate nor the price book`);
  }
  if (book) out.lines.push(`price book version ${book.version}`);
  out.checked = found.length;
});
