#!/usr/bin/env node
/**
 * Is the newest load of each data product as fresh as its owner asked, and did every row arrive?
 *
 *   node check-data-loads.mjs --products <data-products.json> --loads <loads.json> [--now <date and time with a zone>]
 *
 * products: the register `data-products`, where freshMinutes is the owner's target. loads: a list of
 * { "product": "orders", "endedAt": "2026-12-31T06:00:00Z", "ok": true, "sourceRows": 100, "loadedRows": 98, "rejectedRows": 2 }
 * Only loads that ended well count for the age. Exit 0: each product is in time and adds up. 1: one is late, or its rows do
 * not add up. 2: could not measure: a product has no load, or a time has no zone.
 */
import fs from 'node:fs';

const ZONED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const time = (v) => (typeof v === 'string' && ZONED.test(v) ? Date.parse(v) : NaN);
const count = (v) => Number.isInteger(v) && v >= 0;
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

function judge(product, loads, now) {
  const mine = loads.filter((l) => l?.product === product.id && l.ok === true);
  if (!(product.freshMinutes > 0)) return { unmeasured: `${product.id} has no freshMinutes` };
  if (!mine.length) return { unmeasured: `${product.id} has no load that ended well` };
  if (mine.some((l) => Number.isNaN(time(l.endedAt)))) return { unmeasured: `a load of ${product.id} has no time with a zone` };
  const newest = mine.reduce((a, b) => (time(b.endedAt) > time(a.endedAt) ? b : a));
  const age = Math.ceil((now - time(newest.endedAt)) / 60_000);
  if (age < 0) return { unmeasured: `the newest load of ${product.id} ends in the future` };
  if (!count(newest.sourceRows) || !count(newest.loadedRows)) return { unmeasured: `the newest load of ${product.id} does not say how many rows it read and wrote` };
  const lost = newest.sourceRows - newest.loadedRows - (count(newest.rejectedRows) ? newest.rejectedRows : 0);
  const findings = [];
  if (now - time(newest.endedAt) > product.freshMinutes * 60_000) findings.push(`${product.id}: ${age} minutes old, the target is ${product.freshMinutes}`);
  if (lost !== 0) findings.push(`${product.id}: unreconciled: read ${newest.sourceRows}, wrote ${newest.loadedRows}, rejected ${newest.rejectedRows ?? 'not recorded'}`);
  return { findings };
}

function main(argv) {
  const opt = Object.fromEntries(argv.map((a, i) => [a, argv[i + 1]]).filter((_, i) => i % 2 === 0));
  const now = opt['--now'] === undefined ? Date.now() : time(opt['--now']);
  if (![4, 6].includes(argv.length) || !opt['--products'] || !opt['--loads'] || Number.isNaN(now)) { console.error('usage: check-data-loads.mjs --products <data-products.json> --loads <loads.json> [--now 2026-12-31T06:00:00Z]'); return 2; }
  const products = json(opt['--products'])?.rows;
  const loads = json(opt['--loads']);
  if (!Array.isArray(products) || !products.length || !Array.isArray(loads)) { console.error('could not measure: there is no product, or the loads are not a list'); return 2; }
  const judged = products.map((p) => judge(p ?? {}, loads, now));
  for (const f of judged.flatMap((j) => j.findings ?? [])) console.log(oneLine(f));
  const unmeasured = judged.map((j) => j.unmeasured).filter(Boolean);
  for (const u of unmeasured) console.error(`could not measure: ${oneLine(u)}`);
  if (unmeasured.length) return 2;
  if (judged.some((j) => j.findings.length)) return 1;
  console.log(`${products.length} product${products.length === 1 ? '' : 's'} in time, every row accounted for. This does not say that the rows are right.`);
  return 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(`could not measure: ${e.code ? `a file cannot be read (${e.code})` : 'a file is not JSON'}`); process.exitCode = 2; }
