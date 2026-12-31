#!/usr/bin/env node
/**
 * vendor-score — spend by supplier and category, and the credit a missed service level is worth.
 *
 *   node vendor-score.mjs [--spend <spend.csv>] [--availability <availability.csv>] [--root <dir>] [--json]
 *
 * spend.csv         vendor, amount, currency        one row for each payment; a refund is negative
 * availability.csv  vendor, service, month, availability   per cent measured, month as YYYY-MM
 *
 * A vendor is matched by the id, the name or another name of its row in the `vendors` register. A credit comes from
 * the `service-terms` register: among the steps the month is below, the lowest one, times the monthly fee.
 * Suppliers that share a category are listed, not reported: two may be right. Two currencies are never added up.
 *
 * EXIT CODES: 0 nothing found · 1 a credit is due by your own terms, or an export names a supplier with no row, or a
 * category outside `procurement.categories` · 2 could not measure. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, csvExport, decimal, doubtfulFigures, sameName } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';

const LIMIT = 'A credit is arithmetic on the terms you recorded: the contract may ask you to claim it in time.';
const money = (cents, currency) => `${(cents / 100).toFixed(2)} ${currency}`;
/** Cents, or null for a figure with more than two decimals: rounding it would hide a wrong export. */
const toCents = (s, comma) => { const n = decimal(s, comma); return n === null || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6 || (!comma && /\.\d{3,}$/.test(String(s).trim())) ? null : Math.round(n * 100); };
const add = (map, key, n) => new Map([...map, [key, (map.get(key) ?? 0) + n]]);

function spend(check, { rows, comma }, find) {
  let byVendor = new Map();
  let byCategory = new Map();
  rows.forEach((r, i) => {
    const cents = toCents(r.amount, comma);
    const currency = r.currency.trim();
    if (cents === null || !/^[A-Z]{3}$/.test(currency)) return check.unmeasured(`spend row ${i + 1}: the amount or the currency cannot be read`);
    const v = find(r.vendor);
    if (!v) return check.find('vendor-not-recorded', `spend row ${i + 1} pays ${r.vendor || '(nobody)'}, who has no row in the vendors register`);
    byVendor = add(byVendor, `${v.name}|${currency}`, cents);
    byCategory = add(byCategory, `${v.category}|${currency}`, cents);
    return null;
  });
  const print = (title, map) => [...map].sort(([, a], [, b]) => b - a).forEach(([k, n]) => { const [name, cur] = k.split('|'); check.fact(`${title}  ${name}  ${money(n, cur)}`); });
  print('spend by vendor', byVendor);
  print('spend by category', byCategory);
}

function credits(check, { rows, comma }, find, terms) {
  const seen = new Set();
  rows.forEach((r, i) => {
    const measured = decimal(r.availability, comma);
    const v = find(r.vendor);
    if (!v) return check.find('vendor-not-recorded', `availability row ${i + 1} names ${r.vendor || '(nobody)'}, who has no row in the vendors register`);
    if (measured === null || measured < 0 || measured > 100 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month.trim())) return check.unmeasured(`availability row ${i + 1}: the month or the per cent cannot be read`);
    // 0.999 is a share, or a service that was down all month: the export does not say.
    if (measured > 0 && measured <= 1) return check.unmeasured(`availability row ${i + 1}: ${r.availability} can be a share or a per cent. Write 99.9 for 99.9%`);
    const month = [v.id, r.service.trim(), r.month.trim()].join('|');
    if (seen.has(month)) return check.unmeasured(`availability row ${i + 1}: ${v.name}, ${r.service}, ${r.month} is there twice, so the month was credited once`);
    seen.add(month);
    const steps = terms.filter((t) => t.vendor === v.id && t.service === r.service.trim());
    if (!steps.length) return check.unmeasured(`${v.name}, ${r.service}: no service level is recorded, so a miss would not be seen`);
    const [step] = steps.filter((t) => measured < t.below).sort((a, b) => a.below - b.below);
    if (!step) return null;
    const cents = Math.round(step.monthlyFee * step.creditPercent);
    return check.find('credit', `${v.name}, ${r.service}, ${r.month}: ${measured}% is below ${step.below}% (${step.clause}): ${step.creditPercent}% of ${step.monthlyFee} ${step.currency} = ${money(cents, step.currency)}`);
  });
}

async function main(argv) {
  const o = args(argv, { values: ['spend', 'availability', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || (!o.spend && !o.availability)) { check.unmeasured(o.error ?? 'name an export with --spend or --availability'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const { rows: vendors, unmeasured } = readRegister(kernel, 'vendors', { root });
  if (!vendors.length) { check.unmeasured(`vendors: ${unmeasured.join('; ') || 'no row'}`); return done(); }
  const names = (v) => [v.id, v.name, ...[].concat(v.alsoKnownAs ?? [])].map(sameName);
  const find = (name) => vendors.find((v) => names(v).includes(sameName(name)));

  const allowed = kernel.config(root)?.procurement?.categories;
  if (Array.isArray(allowed)) for (const v of vendors) if (!allowed.includes(v.category)) check.find('unknown-category', `${v.name}: ${v.category} is not one of your categories`);
  const active = vendors.filter((v) => v.state === 'active');
  for (const c of new Set(active.map((v) => v.category))) {
    const same = active.filter((v) => v.category === c).map((v) => v.name);
    if (same.length > 1) check.fact(`same category  ${c}: ${same.join(', ')}`);
  }
  if (o.spend) {
    const read = csvExport(kernel, root, o.spend, ['vendor', 'amount', 'currency']);
    if (read.error) check.unmeasured(read.error); else spend(check, read, find);
  }
  if (o.availability) {
    const read = csvExport(kernel, root, o.availability, ['vendor', 'service', 'month', 'availability']);
    const terms = readRegister(kernel, 'service-terms', { root });
    const doubtful = doubtfulFigures(kernel, root, 'service-terms', ['monthlyFee']);
    doubtful.forEach(check.unmeasured);
    if (read.error) check.unmeasured(read.error);
    else if (doubtful.length) check.fact('no credit was computed');
    else if (terms.code !== 0) check.register('service-terms', terms);
    else credits(check, read, find, terms.rows);
  }
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
