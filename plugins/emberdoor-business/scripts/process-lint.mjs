#!/usr/bin/env node
/**
 * process-lint — how long does each process take, and how much of that is waiting?
 *
 *   node process-lint.mjs [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * It checks the registers `processes` and `process-steps`, and adds up minutes of work and of waiting for each
 * process, with measured and estimated minutes apart.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no register, or business.processRunbookAbove
 * is not set. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { isDay } from '../lib/plain-values.mjs';

const LIMIT = 'An estimate stays an estimate, and a step nobody wrote is not in the total.';

const minutes = (steps, field, basis) => steps.filter((s) => s.timeBasis === basis && Number.isFinite(s[field])).reduce((sum, s) => sum + s[field], 0);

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
  const processes = readRegister(kernel, 'processes', { root, now });
  const steps = readRegister(kernel, 'process-steps', { root, now });
  check.register('processes', processes);
  check.register('process-steps', steps);
  for (const p of processes.rows) {
    const own = steps.rows.filter((s) => s.process === p.id);
    for (const [name, field] of [['work', 'touchMinutes'], ['waiting', 'waitMinutes']]) check.fact(`${p.id}  ${name}: ${minutes(own, field, 'measured')} min measured, ${minutes(own, field, 'estimated')} min estimated`);
  }
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
