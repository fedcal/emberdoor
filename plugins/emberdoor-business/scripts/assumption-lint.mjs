#!/usr/bin/env node
/**
 * assumption-lint — can every assumption be proved false, and is each weak one also a risk?
 *
 *   node assumption-lint.mjs [--plan <name>] [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * It checks the register `assumptions`. An assumption whose evidence has a grade in `business.killCriterionGrades`
 * (D and E when you chose nothing) and that is still open must point at a valid risk.v1 file.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no register, no row for the plan, or a
 * risk file that cannot be read. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, projectText, sameName } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { isDay } from '../lib/plain-values.mjs';

const LIMIT = 'It does not say that an assumption is true, or that none is missing.';
const GRADES = ['A', 'B', 'C', 'D', 'E', 'UNKNOWN'];

function riskProblem(kernel, root, file) {
  const read = projectText(root, file);
  if (read.error) return { unread: read.error };
  let data;
  try { data = JSON.parse(read.text); } catch { return { unread: `${file} is not JSON` }; }
  const wrong = kernel.contractProblems('risk.v1', data);
  return wrong.length ? { found: `${file} is not a valid risk.v1: ${wrong.slice(0, 3).join('; ')}` } : {};
}

async function main(argv) {
  const o = args(argv, { values: ['plan', 'on', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error) { check.unmeasured(o.error); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  if (o.on !== undefined && !isDay(o.on)) { check.unmeasured(`--on ${o.on} is not a day of the calendar, written YYYY-MM-DD`); return done(); }
  const now = o.on ? new Date(`${o.on}T12:00:00`) : new Date();
  const weak = kernel.config(root)?.business?.killCriterionGrades ?? ['D', 'E'];
  if (!Array.isArray(weak) || weak.some((g) => !GRADES.includes(g))) { check.unmeasured(`business.killCriterionGrades must be a list of ${GRADES.join(', ')}`); return done(); }

  const register = readRegister(kernel, 'assumptions', { root, now });
  check.register('assumptions', register);
  const rows = register.rows.filter((r) => !o.plan || sameName(r.plan) === sameName(o.plan));
  if (register.rows.length && !rows.length) check.unmeasured(`no assumption is written for ${o.plan}`);
  for (const r of rows.filter((x) => weak.includes(x.grade) && !x.measuredOn)) {
    if (!r.risk) { check.find('no-risk', `${r.id} rests on evidence of grade ${r.grade} and is not a risk: write a risk.v1 and name the file in "risk"`); continue; }
    const p = riskProblem(kernel, root, r.risk);
    if (p.unread) check.unmeasured(`${r.id}: ${p.unread}`);
    if (p.found) check.find('risk-not-valid', `${r.id}: ${p.found}`);
  }
  check.fact(`${rows.length} assumption(s), ${rows.filter((r) => r.measuredOn).length} measured`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
