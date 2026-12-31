/**
 * The Tier 0 fallback of a consumer check (ROADMAP M70, sections 2.3 and 4.13): with no connector,
 * the check reads a dated export the user supplies, `{ source, retrieved, expires, data }`.
 * Exit 0 clean, 1 findings, 2 could-not-measure. With no export it is 2, never 0. It prints one
 * JSON object that records the tier and the connector used, and no row of the export.
 */
import fs from 'node:fs';
import { isDay } from './plain-values.mjs';
import { visibleLine } from './printable.mjs';

function readExport(file, today) {
  if (!isDay(today)) return { error: `--today must be a day of the calendar, YYYY-MM-DD, not ${visibleLine(String(today))}` };
  if (!file) return { error: 'no connector and no dated export' };
  let doc;
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch (e) { return { error: `the export cannot be read: ${e.code || 'not JSON'}` }; }
  const dated = typeof doc?.source === 'string' && doc.source && isDay(doc.retrieved) && isDay(doc.expires);
  if (!dated) {
    const wrong = ['retrieved', 'expires'].filter((k) => doc?.[k] && !isDay(doc[k])).map((k) => `; "${k}" says ${visibleLine(JSON.stringify(doc[k]))}, which is not a day of the calendar`);
    return { error: `the export needs "source", "retrieved" and "expires"${wrong.join('')}` };
  }
  if (doc.expires < today) return { error: `the export expired on ${doc.expires}` };
  if (doc.data === null || typeof doc.data !== 'object') return { error: 'the export has no "data" object' };
  return { doc };
}

/**
 * @param {string[]} argv `--export <file>` and, for tests, `--today YYYY-MM-DD`
 * @param {(data: object) => string[]} evaluate returns one message per finding
 * @returns {0|1|2}
 */
export function runTierZeroCheck(argv, evaluate, write = (line) => process.stdout.write(`${line}\n`)) {
  const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const today = value('--today') ?? new Date().toISOString().slice(0, 10);
  const { doc, error } = readExport(value('--export'), today);
  const base = { tier: 0, connector: null };
  if (error) {
    write(JSON.stringify({ ...base, status: 'could-not-measure', reason: error }));
    return 2;
  }
  let findings;
  try { findings = evaluate(doc.data); } catch (e) {
    write(JSON.stringify({ ...base, status: 'could-not-measure', reason: e.message }));
    return 2;
  }
  const used = { source: doc.source, retrieved: doc.retrieved, expires: doc.expires };
  write(JSON.stringify({ ...base, export: used, status: findings.length ? 'fail' : 'pass', findings }));
  return findings.length ? 1 : 0;
}
