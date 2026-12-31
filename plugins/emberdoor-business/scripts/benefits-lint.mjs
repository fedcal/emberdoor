#!/usr/bin/env node
/**
 * benefits-lint — was each initiative measured against the benefit it was paid for?
 *
 *   node benefits-lint.mjs [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * It joins the register `benefits` with `key-results`, which holds the numbers once for this check and for
 * okr-lint.mjs, and with the plan.v1 each row names. The state is computed: not-due, due, met, missed, unmeasured.
 *
 * EXIT CODES: 0 nothing found · 1 an initiative the plan does not have, a benefit missed, or one nobody measured
 * after its day · 2 could not measure: no register, or a plan that cannot be read. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, projectText } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';

const LIMIT = 'A benefit that was met does not prove that the initiative caused it.';

/** `measuredOn` before the day of the benefit is a value from before delivery, so it does not count. */
export function stateOf({ measureOn }, result, today) {
  const measured = Number.isFinite(result?.actual) && result.measuredOn >= measureOn;
  if (measured) return (result.target > result.baseline ? result.actual >= result.target : result.actual <= result.target) ? 'met' : 'missed';
  return today < measureOn ? 'not-due' : today === measureOn ? 'due' : 'unmeasured';
}

/** Every id in the waves and tasks of a plan, or why it was not read. */
function planIds(kernel, root, file) {
  const read = projectText(root, file);
  if (read.error) return { error: read.error };
  let plan;
  try { plan = JSON.parse(read.text); } catch { return { error: `${file} is not JSON` }; }
  const wrong = kernel.contractProblems('plan.v1', plan);
  if (plan?.schema !== 'plan.v1' || wrong.length) return { error: `${file} is not a valid plan.v1` };
  return { ids: new Set(plan.waves.flatMap((w) => [w.id, ...w.tasks.map((t) => t.id)])) };
}

async function main(argv) {
  const o = args(argv, { values: ['on', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error) { check.unmeasured(o.error); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const now = o.on ? new Date(`${o.on}T12:00:00`) : new Date();
  if (Number.isNaN(now.getTime())) { check.unmeasured('--on is not a date'); return done(); }
  const benefits = readRegister(kernel, 'benefits', { root, now });
  const results = readRegister(kernel, 'key-results', { root, now });
  check.register('benefits', benefits);
  // `never-measured` is about the day of the key result; the day of the benefit is judged here.
  check.register('key-results', { ...results, findings: results.findings.filter((f) => f.rule !== 'never-measured') });
  const plans = new Map();
  for (const b of benefits.rows) {
    if (b.plan && !plans.has(b.plan)) plans.set(b.plan, planIds(kernel, root, b.plan));
    const plan = plans.get(b.plan);
    if (plan?.error) check.unmeasured(`${b.id}: ${plan.error}`);
    else if (plan && !plan.ids.has(String(b.initiative))) check.find('orphan-benefit', `${b.id}: ${b.plan} has no wave or task ${b.initiative}`);
    const result = results.rows.find((k) => k.id === b.keyResult);
    if (!result || !b.measureOn) continue;
    const state = stateOf(b, result, kernel.today(now));
    check.fact(`${b.id}  ${state}  ${b.benefit}: ${result.baseline} to ${result.target} ${result.unit}${Number.isFinite(result.actual) ? `, ${result.actual} on ${result.measuredOn}` : ''}`);
    if (state === 'missed') check.find('missed', `${b.id}: ${result.actual} ${result.unit}, and the promise was ${result.target}. ${b.decision} goes back to the person who took it`);
    if (state === 'unmeasured') check.find('unmeasured', `${b.id}: the day was ${b.measureOn} and nobody measured since. It is not met`);
  }
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
