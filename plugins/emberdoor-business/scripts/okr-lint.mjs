#!/usr/bin/env node
/**
 * okr-lint — can every objective and key result be measured and answered for?
 *
 *   node okr-lint.mjs [--period <name>] [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * It reads the registers `objectives` and `key-results`, adds what one row alone cannot show (how many, who
 * serves whom, words that name an activity), and computes the grade of each key result from its three numbers.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no list of objectives or of key results,
 * no active objective in the period, or a range nobody chose. Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { args, createCheck } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { figures } from '../lib/figures.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { isDay } from '../lib/plain-values.mjs';

const LIMIT = 'It does not say whether an objective is worth reaching.';
const GUIDANCE = JSON.parse(fs.readFileSync(new URL('../data/okr-guidance.json', import.meta.url), 'utf8'));
const VERBS = [...GUIDANCE.activityVerbs.fromSource, ...GUIDANCE.activityVerbs.added];

/** assess, assesses, assessed, assessing; valutare, valuta, valutiamo, valutando, valutazione. */
const FORMS = new Map(VERBS.flatMap((v) => {
  const it = /^(\p{L}{4,})(?:are|ere|ire)$/u.exec(v);
  if (it) return ['are', 'ere', 'ire', 'a', 'e', 'o', 'i', 'iamo', 'ano', 'ono', 'ando', 'endo', 'ato', 'azione', 'iremo', 'eremo'].map((end) => [it[1] + end, v]);
  const root = v.replace(/e$/, '');
  return [v, `${v}s`, `${v}es`, `${root}ed`, `${root}ing`].map((w) => [w, v]);
}));

/** A figure one can count: not a year, a quarter (Q1), a day or a name such as B2B. */
const counted = (text) => figures(text).some((f) => f.kind === 'figure' && !(f.unit === null && f.readings.every((n) => Number.isInteger(n) && n >= 1900 && n <= 2100)));

/** An activity word with no figure beside it. A figure turns "help 40 schools open" into something one can count. */
export function activity(text) {
  if (counted(text)) return null;
  return text.normalize('NFC').toLowerCase().split(/[^\p{L}]+/u).map((w) => FORMS.get(w)).find(Boolean) ?? null;
}

/** 0 at the starting value, 1 at the target, by proportion, and never outside. */
export const grade = ({ baseline, target, actual }) => Math.min(1, Math.max(0, (actual - baseline) / (target - baseline)));

const isRange = (r) => Array.isArray(r) && r.length === 2 && r.every((n) => Number.isInteger(n) && n >= 0) && r[0] <= r[1];

function counts(check, range, objectives, results) {
  const outside = (n, [min, max]) => n < min || n > max;
  for (const period of new Set(objectives.map((o) => o.period))) {
    const n = objectives.filter((o) => o.period === period).length;
    if (outside(n, range.objectives)) check.find('objective-count', `${period} has ${n} objective(s), and you allow ${range.objectives.join(' to ')}`);
  }
  for (const o of objectives) {
    const n = results.filter((k) => k.objective === o.id).length;
    if (outside(n, range.keyResults)) check.find('key-result-count', `${o.id} has ${n} key result(s), and you allow ${range.keyResults.join(' to ')}`);
  }
}

function cascade(check, all, active, { orphans, depth }) {
  const byId = new Map(all.map((o) => [o.id, o]));
  for (const o of active) {
    const seen = new Set();
    let up = o;
    while (up && !seen.has(up.id)) { seen.add(up.id); up = up.parent ? byId.get(up.parent) : null; }
    if (up) check.find('circle', `${o.id} serves itself through ${[...seen].join(', ')}`);
    else if (depth !== undefined && seen.size > depth) check.find('too-deep', `${o.id} is ${seen.size} levels down, and you allow ${depth}`);
  }
  if (active.every((o) => o.top)) return;
  for (const o of active.filter((x) => x.top && !active.some((c) => c.parent === x.id))) {
    const message = `${o.id}: no active objective serves it`;
    if (orphans === 'review') check.fact(`to look at  ${message}`); else check.find('nobody-serves-it', message);
  }
}

function grades(check, objectives, results) {
  for (const o of objectives) {
    const mine = results.filter((k) => k.objective === o.id);
    const done = mine.filter((k) => [k.actual, k.baseline, k.target].every(Number.isFinite) && k.target !== k.baseline);
    for (const k of done) check.fact(`grade ${k.id}  ${grade(k).toFixed(2)}  (${k.baseline} to ${k.target} ${k.unit}, now ${k.actual} on ${k.measuredOn ?? 'an unknown day'})`);
    if (!mine.length) continue;
    const mean = done.reduce((sum, k) => sum + grade(k), 0) / done.length;
    check.fact(done.length === mine.length ? `grade ${o.id}  ${mean.toFixed(2)}  (plain mean of ${mine.length})` : `grade ${o.id}  not computed: ${mine.length - done.length} of ${mine.length} key result(s) not measured yet`);
  }
}

async function main(argv) {
  const o = args(argv, { values: ['period', 'on', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error) { check.unmeasured(o.error); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  if (o.on !== undefined && !isDay(o.on)) { check.unmeasured(`--on ${o.on} is not a day of the calendar, written YYYY-MM-DD`); return done(); }
  const now = o.on ? new Date(`${o.on}T12:00:00`) : new Date();
  const chosen = kernel.config(root)?.business ?? {};
  const range = chosen.okrRange;
  const ranged = isRange(range?.objectives) && isRange(range?.keyResults);
  if (!ranged) {
    check.unmeasured(`how many objectives in a period, and how many key results for each, do you allow? Set business.okrRange in .emberdoor/config.json, for example {"objectives": [1, 5], "keyResults": [1, 4]}. ${GUIDANCE.source.title} (${GUIDANCE.source.published}, read ${GUIDANCE.source.checkedOn}) says: ${GUIDANCE.source.says}`);
  }
  if (kernel.today(now) > GUIDANCE.source.expires) check.fact(`the advice from ${GUIDANCE.source.title} was last read on ${GUIDANCE.source.checkedOn}: read it again`);

  const objectives = readRegister(kernel, 'objectives', { root, now });
  const results = readRegister(kernel, 'key-results', { root, now });
  check.register('objectives', objectives);
  check.register('key-results', results);
  const active = objectives.rows.filter((r) => r.state === 'active' && (!o.period || r.period === o.period));
  if (objectives.rows.length && !active.length) check.unmeasured(`no active objective${o.period ? ` in ${o.period}` : ''}`);
  const mine = results.rows.filter((k) => active.some((a) => a.id === k.objective));

  for (const k of mine) {
    const verb = typeof k.keyResult === 'string' ? activity(k.keyResult) : null;
    if (verb) check.find('activity', `${k.id} says "${verb}" and has no figure: write what will have changed, not what you will do`);
  }
  if (mine.some((k) => k.metric)) {
    const registry = kernel.rowsFile(root, 'metric-registry').file ? readRegister(kernel, 'metric-registry', { root, now }) : null;
    const metrics = registry?.rows ?? [];
    const unread = registry !== null && !metrics.length;
    if (unread) registry.unmeasured.forEach((u) => check.unmeasured(`metric-registry: ${u}`));
    for (const k of mine) if (k.metric && !metrics.some((m) => m.metric === k.metric)) (unread ? check.doubt : check.find)('unknown-metric', `${k.id} uses the metric ${k.metric}, which metric-registry does not define`);
  }
  if (ranged) counts(check, range, active, mine);
  cascade(check, objectives.rows, active, { orphans: chosen.okrOrphans, depth: chosen.okrDepth });
  grades(check, active, mine);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
