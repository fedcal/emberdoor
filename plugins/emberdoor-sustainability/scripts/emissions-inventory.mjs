#!/usr/bin/env node
/**
 * emissions-inventory — what do your activity data come to, with your own factors, and which rows could not be computed?
 *
 *   node emissions-inventory.mjs <activity.csv> [--factors <factors.json>] [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * Columns of the activity file: activity, quantity, unit, period, source. The factors file is
 * { "factors": [{ "activity", "unit", "kgCO2ePerUnit", "source", "retrieved", "expires" }] }, named by --factors or by
 * `sustainability.factorsFile`. No factor is shipped, no unit is converted, and no gap is filled with an average.
 * --json prints the inventory: keep it as a file, and copy that makes a climate claim can point at it.
 *
 * EXIT CODES: 0 every row computed · 1 a row that could not be computed or is there twice, or a factor that expired or has no dated
 * source · 2 could not measure: no factors file, no activity file, or one with no rows.
 * Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, csvExport, decimal, projectText, sameName, twoWays } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel } from '../lib/kernel.mjs';

const LIMIT = 'It multiplies your data by your factors. It does not say that they are the right ones, or that every activity is there.';
const COLUMNS = ['activity', 'quantity', 'unit', 'period', 'source'];

const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(Date.parse(v)).toISOString().startsWith(v);

function readFactors(root, file) {
  if (typeof file !== 'string' || !file) return { error: 'there is no factors file: name it with --factors or sustainability.factorsFile. No factor is shipped' };
  const read = projectText(root, file);
  if (read.error) return read;
  try {
    const { factors } = JSON.parse(read.text);
    return Array.isArray(factors) && factors.length ? { factors } : { error: `${file} has no list "factors"` };
  } catch { return { error: `${file} is not JSON` }; }
}

/** Why a factor cannot be used, or null. On the day it expires it is still good. */
function factorProblem(f, today) {
  if (typeof f.kgCO2ePerUnit !== 'number' || !Number.isFinite(f.kgCO2ePerUnit) || f.kgCO2ePerUnit < 0) return ['factor-unreadable', 'its factor is not a number, or is below zero'];
  if (typeof f.source !== 'string' || !f.source.trim() || !isDay(f.retrieved) || !isDay(f.expires) || f.retrieved > today) return ['factor-without-source', 'its factor lacks a source, the day it was read or the day it expires'];
  return f.expires < today ? ['factor-expired', `its factor expired on ${f.expires}`] : null;
}

/** { kg, factor } or { rule, why }. */
function compute(row, comma, factors, today) {
  const quantity = decimal(row.quantity, comma);
  if (quantity === null || twoWays(row.quantity, comma)) return { rule: 'could-not-measure', why: 'its quantity is empty or can be read two ways' };
  if (quantity < 0) return { rule: 'could-not-measure', why: 'its quantity is below zero, and nothing here says what it takes away' };
  if (!row.source?.trim() || !row.period?.trim()) return { rule: 'could-not-measure', why: 'it has no source or no period' };
  const same = factors.filter((f) => sameName(f?.activity) === sameName(row.activity) && String(f?.unit ?? '').trim() === String(row.unit ?? '').trim());
  if (!same.length) return { rule: 'could-not-measure', why: `there is no factor for this activity in ${row.unit?.trim() || 'a unit nobody wrote'}` };
  if (same.length > 1) return { rule: 'could-not-measure', why: 'there are two factors for it' };
  const problem = factorProblem(same[0], today);
  return problem ? { rule: problem[0], why: problem[1] } : { kg: quantity * same[0].kgCO2ePerUnit, factor: same[0] };
}

async function main([file, ...argv]) {
  const o = args(argv, { values: ['factors', 'on', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = (extra) => check.finish({ limit: LIMIT, json: o.json, extra });
  if (o.error || !file || file.startsWith('--')) { check.unmeasured(o.error ?? 'name the activity file first'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  if (o.on && !isDay(o.on)) { check.unmeasured('--on is not a date'); return done(); }
  const today = o.on ?? kernel.today(new Date());
  const factors = readFactors(root, o.factors ?? kernel.config(root)?.sustainability?.factorsFile);
  if (factors.error) check.unmeasured(factors.error);
  const activity = csvExport(kernel, root, file, COLUMNS);
  if (activity.error) check.unmeasured(activity.error);
  if (factors.error || activity.error) return done();
  const key = (row) => JSON.stringify(COLUMNS.map((c) => sameName(row[c])));
  const first = new Map(activity.rows.map((row, i) => [key(row), i]).reverse());
  const rows = activity.rows.map((row, i) => ({ line: i + 2, row, ...(first.get(key(row)) < i ? { rule: 'row-twice', why: `it is the same as row ${first.get(key(row)) + 2}` } : compute(row, activity.comma, factors.factors, today)) }));
  for (const r of rows) {
    if (r.rule) check.find(r.rule, `row ${r.line}, ${r.row.activity}: could not measure, ${r.why}`);
    else check.fact(`row ${r.line}, ${r.row.activity}, ${r.row.period}: ${r.kg.toFixed(3)} kg CO2e  (${r.factor.source}, read ${r.factor.retrieved})`);
  }
  const computed = rows.filter((r) => !r.rule);
  const partial = computed.length < rows.length;
  const total = Math.round(computed.reduce((sum, r) => sum + r.kg, 0) * 1000) / 1000;
  check.fact(`total ${total.toFixed(3)} kg CO2e${partial ? `, partial: ${computed.length} of ${rows.length} rows` : `, ${rows.length} rows`}`);
  return done({ format: 'emissions-inventory.1', on: today, activityFile: file, totalKgCO2e: total, partial, rows: rows.length, computed: computed.length });
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
