#!/usr/bin/env node
/**
 * combination-lint — is everything ready for the day two projects become one, or one becomes two?
 *
 *   node combination-lint.mjs [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * It checks the register `combination-items`. Before day one it also names each person who must lose access and still
 * has it: a warning then, a finding from day one on.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no register. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { isDay } from '../lib/plain-values.mjs';

const LIMIT = 'It reads what the register says. It does not look at who really has access.';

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
  const items = readRegister(kernel, 'combination-items', { root, now });
  check.register('combination-items', items);
  for (const r of items.rows) if (r.group === 'access' && r.losesAccess && r.state === 'to-do' && r.dayOne > kernel.today(now)) check.fact(`WARNING  ${r.id}: access to take away before ${r.dayOne}, and it is still there`);
  const open = items.rows.filter((r) => r.state === 'to-do').length;
  check.fact(`${items.rows.length} item(s), ${open} still to do`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
