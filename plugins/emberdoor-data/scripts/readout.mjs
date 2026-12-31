#!/usr/bin/env node
/**
 * readout — the result of an experiment, only if it was written down before it began and has run to its size.
 *
 *   node readout.mjs <registration.json> --export <file.csv> [--root <dir>] [--json]
 *   node readout.mjs <registration.json> --size          only checks the registration and prints the size it needs
 *
 * The registration is a committed JSON file; its fields are in the skill `run-experiment`. Significance and power
 * have no default. The export has one row for each unit: its id, its variant and its outcome.
 *
 * EXIT CODES: 0 effect and interval printed · 1 the registration came after the start, changed after it, or asks
 * for too few units · 2 no verdict: too few units yet, still running, or something that cannot be read. While the
 * size is not reached, no effect is printed. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, csvExport, decimal, projectText } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { difference, sampleSize } from '../lib/experiment.mjs';
import { loadKernel } from '../lib/kernel.mjs';
import { isDay, isText } from '../lib/plain-values.mjs';
import { cut } from '../lib/printable.mjs';

const LIMIT = 'It does not say why the variants differ, or that the units were assigned at random. The day of a commit is the one its author recorded.';
const within = (v, min, max) => Number.isFinite(v) && v > min && v < max;
const dayWanted = (key, v) => `${key} as a day of the calendar, YYYY-MM-DD${isText(v) ? ` (it says ${cut(v, 40)})` : ''}`;

function missing(r) {
  const out = [];
  const need = (ok, what) => { if (!ok) out.push(what); };
  for (const key of ['hypothesis', 'metric', 'stopRule', 'unitColumn', 'variantColumn', 'outcomeColumn']) need(isText(r?.[key]), key);
  need(isText(r?.variants?.a) && isText(r?.variants?.b) && r.variants.a !== r.variants.b, 'variants.a and variants.b');
  need(isDay(r?.startOn), dayWanted('startOn', r?.startOn));
  need(r?.endOn === undefined || isDay(r.endOn), dayWanted('endOn', r?.endOn));
  need(['share', 'mean'].includes(r?.type), 'type: share or mean');
  need(within(r?.significance, 0, 1), 'significance, between 0 and 1. You choose it');
  need(within(r?.power, 0, 1), 'power, between 0 and 1. You choose it');
  need(Number.isFinite(r?.minimumEffect) && r.minimumEffect !== 0, 'minimumEffect, the smallest difference worth acting on');
  need(Number.isInteger(r?.sampleSize) && r.sampleSize > 1, 'sampleSize, for each variant');
  if (r?.type === 'share') need(within(r.baseline, 0, 1) && within(r.baseline + r.minimumEffect, 0, 1), 'baseline, a share between 0 and 1 also after the effect');
  if (r?.type === 'mean') need(within(r.standardDeviation, 0, Infinity), 'standardDeviation, measured before the start');
  return out;
}

/** Was the file, as it is now, committed before the first day? */
function checkCommitted(check, kernel, root, file, text, startOn) {
  let day;
  let committed;
  try {
    day = kernel.runGit(root, ['log', '-1', '--format=%cs', '--', file]).trim();
    committed = day ? kernel.runGit(root, ['show', `HEAD:./${file}`]) : null;
  } catch { check.unmeasured('git cannot say when the registration was committed'); return; }
  if (!day) check.find('not-registered', `${file} was never committed`);
  else if (committed.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n') !== text.replace(/\r\n/g, '\n')) check.find('changed-after', `${file} differs from the committed one`);
  else if (day >= startOn) check.find('registered-late', `${file} was last committed on ${day}, and the experiment began on ${startOn}`);
}

function readUnits(check, kernel, root, file, r) {
  const read = csvExport(kernel, root, file, [r.unitColumn, r.variantColumn, r.outcomeColumn]);
  if (read.error) { check.unmeasured(read.error); return null; }
  const seen = new Map();
  const values = { a: [], b: [] };
  for (const [i, row] of read.rows.entries()) {
    const unit = row[r.unitColumn].trim();
    const variant = Object.keys(values).find((k) => row[r.variantColumn].trim() === r.variants[k]);
    const value = decimal(row[r.outcomeColumn], read.comma);
    const wrong = !unit || seen.has(unit) ? 'has no id, or one that is already there' : !variant ? 'has a variant that is not registered' : value === null || (r.type === 'share' && ![0, 1].includes(value)) ? `has an outcome that is not ${r.type === 'share' ? '0 or 1' : 'a number'}` : null;
    if (wrong) { check.unmeasured(`${file}: data row ${i + 1} ${wrong}`); return null; }
    seen.set(unit, variant);
    values[variant].push(value);
  }
  return values;
}

function report(check, r, values) {
  const d = difference(r.type, values.a, values.b, r.significance);
  const show = (n) => (r.type === 'share' ? `${(100 * n).toFixed(2)}%` : Number(n.toPrecision(5)).toString());
  const gap = (n) => (r.type === 'share' ? `${(100 * n).toFixed(2)} points` : show(n));
  check.fact(`${r.metric}  ${r.variants.a} ${show(d.a)} (n=${values.a.length})  ${r.variants.b} ${show(d.b)} (n=${values.b.length})`);
  check.fact(`effect  ${gap(d.effect)}, ${Number((100 * (1 - r.significance)).toFixed(3))}% interval ${gap(d.low)} to ${gap(d.high)}`);
  if (d.low <= 0 && d.high >= 0) check.fact('the interval includes no difference');
  else check.fact(`the interval does not include 0; the smallest effect you said was worth acting on is ${gap(r.minimumEffect)}`);
  return d;
}

async function main([file, ...argv]) {
  const o = args(argv, { values: ['export', 'on', 'root'], flags: ['json', 'size'] });
  const check = createCheck();
  let result;
  const done = () => check.finish({ limit: LIMIT, json: o.json, extra: result ? { result } : {} });
  if (o.error || !file || file.startsWith('--') || !(o.export || o.size)) { check.unmeasured(o.error ?? 'name the registration, then --export <file.csv> or --size'); return done(); }
  if (o.on !== undefined && !isDay(o.on)) { check.unmeasured(`--on ${cut(o.on, 40)} is not a day of the calendar, written YYYY-MM-DD`); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const read = projectText(root, file);
  let r;
  try { r = JSON.parse(read.text); } catch { check.unmeasured(read.error ?? `${file} is not JSON`); return done(); }
  const absent = missing(r);
  if (o.size && absent.every((m) => m.startsWith('sampleSize'))) check.fact(`needed for each variant  ${sampleSize(r)}`);
  if (absent.length) { check.unmeasured(`${file} lacks ${absent.join('; ')}`); return done(); }
  if (r.sampleSize < sampleSize(r)) check.find('too-small', `${r.sampleSize} units for each variant cannot show the effect you named with that power: it takes ${sampleSize(r)}`);
  checkCommitted(check, kernel, root, file, read.text, r.startOn);
  if (o.size) return done();
  const today = o.on ?? kernel.today(new Date());
  if (r.endOn && today <= r.endOn) check.unmeasured(`the experiment runs until ${r.endOn}`);
  const values = readUnits(check, kernel, root, o.export, r);
  for (const k of ['a', 'b']) if (values && values[k].length < r.sampleSize) check.unmeasured(`${r.variants[k]} has ${values[k].length} of ${r.sampleSize} units`);
  if (values && r.sampleSize <= Math.min(values.a.length, values.b.length) && !(r.endOn && today <= r.endOn)) result = report(check, r, values);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
