#!/usr/bin/env node
/**
 * cost-base-lint — is every cost there for a reason somebody can name, and what does each class add up to?
 *
 *   node cost-base-lint.mjs [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * It checks the register `cost-lines` and prints a yearly total for each class and currency. Currencies are never
 * added together.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no register, or a line with no currency, no
 * amount, or one that can be read two ways (12.000), and then no total is printed. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, doubtfulFigures } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { isDay } from '../lib/plain-values.mjs';

const LIMIT = 'It does not say which cost is too high. Tax is in or out as you wrote it.';
const IN_A_YEAR = { month: 12, quarter: 4, year: 1 };

async function main(argv) {
  const o = args(argv, { values: ['on', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error) { check.unmeasured(o.error); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  if (o.on !== undefined && !isDay(o.on)) { check.unmeasured(`--on ${o.on} is not a day of the calendar, written YYYY-MM-DD`); return done(); }
  const now = o.on ? new Date(`${o.on}T12:00:00`) : new Date();
  const register = readRegister(kernel, 'cost-lines', { root, now });
  check.register('cost-lines', register);
  const unread = register.rows.filter((r) => !/^[A-Z]{3}$/.test(r.currency ?? '') || !Number.isFinite(r.amount) || !IN_A_YEAR[r.period]);
  for (const r of unread) check.unmeasured(`${r.id}: with no readable amount, currency code or period there is no total`);
  const doubtful = doubtfulFigures(kernel, root, 'cost-lines', ['amount']);
  doubtful.forEach(check.unmeasured);
  if (unread.length || doubtful.length || !register.rows.length) return done();
  const totals = new Map();
  for (const r of register.rows) {
    const key = `${r.class}  ${r.currency}`;
    totals.set(key, (totals.get(key) ?? 0) + Math.round(r.amount * 100) * IN_A_YEAR[r.period]);
  }
  for (const [key, cents] of [...totals].sort()) check.fact(`${key}  ${(cents / 100).toFixed(2)} a year`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
