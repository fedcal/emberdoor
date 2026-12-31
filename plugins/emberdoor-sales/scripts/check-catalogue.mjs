#!/usr/bin/env node
// Does the shop's product export show the prices of the price book? Reads, changes nothing.
//
//   node check-catalogue.mjs --export <products.csv|json> [--root <project>] [--json]
//
// The export has the columns product, price, currency, availability, plus the ones you require.
// Exit 0 it matches, 1 it does not, 2 something could not be measured.
import fs from 'node:fs';
import path from 'node:path';
import { parseCsv } from '../lib/csv.mjs';
import { finish, parseArgs } from '../lib/check-program.mjs';
import { isObject, readJson, salesConfig } from '../lib/report.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { stateBase, stateName } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: this compares one export with the price book as it is today. It does not look at the live shop, and it does not say a price is right or lawful.';
const filled = (v) => v !== undefined && v !== null && String(v).trim() !== '';
const strings = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string');

function readExport(file) {
  if (/\.json$/i.test(file)) {
    const got = readJson(file);
    if (got.error) return got;
    return Array.isArray(got.value) && got.value.every(isObject) ? { rows: got.value } : { error: 'must be a list of products' };
  }
  try { return parseCsv(fs.readFileSync(file, 'utf8')); } catch (e) { return { error: `cannot be read (${e.code ?? e.message})` }; }
}

export function run(argv) {
  const args = parseArgs(argv, ['on', 'export']);
  const findings = [];
  const unmeasured = args.unknown.map((a) => `unknown argument ${a}`);
  const book = readJson(path.join(stateBase(args.root), 'registers', 'price-book.json'));
  const prices = Array.isArray(book.value?.rows) ? book.value.rows.filter(isObject) : [];
  if (!prices.length) unmeasured.push(`no price book: ${stateName(args.root)}/registers/price-book.json ${book.error ?? 'has no rows'}`);
  const settings = salesConfig(args.root).catalogue ?? {};
  if (!strings(settings.requiredAttributes)) unmeasured.push('which columns must every product fill? Set sales.catalogue.requiredAttributes in .emberdoor/config.json');
  if (!strings(settings.availability)) unmeasured.push('which availability values do you allow? Set sales.catalogue.availability in .emberdoor/config.json');
  const sheet = args.export ? readExport(path.resolve(args.root, args.export)) : { error: 'no --export <file> was given' };
  if (sheet.error) unmeasured.push(`export: ${sheet.error}`);
  else if (!sheet.rows.length) unmeasured.push('the export has no products');
  if (unmeasured.length) return finish({ findings, unmeasured, boundary: BOUNDARY, checked: 0 }, args.json);

  const required = [...new Set(['product', 'price', 'currency', 'availability', ...settings.requiredAttributes])];
  const seen = new Set();
  sheet.rows.forEach((row, i) => {
    const who = filled(row.product) ? row.product : `product number ${i + 1}`;
    for (const column of required) if (!filled(row[column])) findings.push(`${who}: ${column} is empty`);
    if (filled(row.availability) && !settings.availability.includes(row.availability)) findings.push(`${who}: availability "${row.availability}" is not one of ${settings.availability.join(', ')}`);
    if (!filled(row.product) || !filled(row.price) || !filled(row.currency)) return;
    const key = `${row.product}\u0000${row.currency}`;
    if (seen.has(key)) findings.push(`${who}: listed twice in ${row.currency}`);
    seen.add(key);
    const entry = prices.find((p) => p.product === row.product && p.currency === row.currency);
    if (!entry) { findings.push(`${who}: the price book has no ${row.currency} price for it`); return; }
    // "19,90" is how a European spreadsheet writes 19.90; "1,299.00" is refused, not guessed.
    const text = String(row.price).trim();
    const price = /^\d+([.,]\d{1,4})?$/.test(text) ? Number(text.replace(',', '.')) : null;
    if (price === null) findings.push(`${who}: price "${text}" is not a plain number`);
    else if (price !== entry.price) findings.push(`${who}: the export shows ${price} ${row.currency}, the price book says ${entry.price}`);
  });
  const listed = new Set(sheet.rows.map((r) => `${r.product}\u0000${r.currency}`));
  for (const p of prices) {
    if (!listed.has(`${p.product}\u0000${p.currency}`)) findings.push(`${p.product}: the price book has a ${p.currency} price for it, and it is not in the export`);
  }
  return finish({ findings, unmeasured, boundary: BOUNDARY, checked: sheet.rows.length }, args.json);
}

if (startedDirectly(import.meta.url)) process.exitCode = run(process.argv.slice(2));
