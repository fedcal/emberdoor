#!/usr/bin/env node
/**
 * Can each wave of a migration be undone, and was the switch tried before the day?
 *
 *   node check-cutover.mjs <migration.json> [--on YYYY-MM-DD] [--root <project>]
 *
 * { "waves": [{ "id": "w1", "movesData": true,
 *     "steps": [{ "id": "s1", "kind": "cutover", "what": "..." }],
 *     "irreversible": { "reason": "...", "backup": "...", "backupOn": "2026-12-30" },
 *     "rehearsals": [{ "steps": [{ "step": "s1", "startedAt": "2026-12-20T10:00:00Z", "endedAt": "2026-12-20T10:12:00Z" }] }] }] }
 *
 * kind: prepare, cutover, verify, rollback or data-reconcile. `irreversible` only where there is no way back. How old a
 * rehearsal may be is `migration.rehearsal.maxAgeDays` in .emberdoor/config.json. Exit 0: each wave has its steps and a
 * rehearsal young enough; the rehearsed minutes are printed. 1: the wave is named. 2: could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';

import { stateBase } from '../lib/state-folders.mjs';

const DAY = 86_400_000;
const KINDS = ['prepare', 'cutover', 'verify', 'rollback', 'data-reconcile'];
const ZONED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 220);
const unread = (s) => { console.error(`could not measure: ${oneLine(s)}`); return 2; };
const text = (v) => typeof v === 'string' && v.trim() !== '';
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const time = (v) => (ZONED.test(v ?? '') ? Date.parse(v) : NaN);
const day = (v) => { const t = /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') ? Date.parse(`${v}T00:00:00Z`) : NaN; return !Number.isNaN(t) && new Date(t).toISOString().startsWith(v) ? t : NaN; };

function planned(w, on) {
  const has = (kind) => w.steps.some((s) => s.kind === kind);
  const out = ['cutover', 'verify'].filter((k) => !has(k)).map((k) => `has no ${k} step`);
  if (w.movesData && !has('data-reconcile')) out.push('moves data and has no data-reconcile step');
  if (has('rollback')) return out;
  const i = w.irreversible;
  if (!i) return [...out, 'has no rollback step, and does not say that there is no way back'];
  return text(i.reason) && text(i.backup) && day(i.backupOn) <= on ? out : [...out, 'has no way back, and needs a reason and a backup with its day'];
}

/** The newest rehearsal of a wave: what is wrong with it, and how long it took. */
function rehearsed(w, on, maxAge) {
  const all = (w.rehearsals ?? []).map((r) => (r.steps ?? []).map((s) => ({ step: s.step, from: time(s.startedAt), to: time(s.endedAt) })));
  if (!all.length) return { out: ['was never rehearsed'] };
  if (all.some((r) => !r.length || r.some((s) => !(s.to >= s.from)))) return { unread: `the rehearsal of ${w.id} has a step with no start and end, each with its zone` };
  const end = (r) => Math.max(...r.map((s) => s.to));
  const newest = all.reduce((a, b) => (end(b) > end(a) ? b : a));
  const age = Math.floor((on + DAY - 1 - end(newest)) / DAY);
  if (age < 0) return { unread: `the rehearsal of ${w.id} is in the future` };
  const done = new Set(newest.map((s) => s.step));
  const skipped = w.steps.filter((s) => s.kind !== 'prepare' && !done.has(s.id));
  const out = skipped.map((s) => (s.kind === 'rollback' ? `rollback-not-rehearsed: ${s.id}` : `the rehearsal skipped ${s.id}`));
  if (age > maxAge) out.push(`was rehearsed ${age} days ago, the limit is ${maxAge}`);
  return { out, minutes: Math.round((end(newest) - Math.min(...newest.map((s) => s.from))) / 60_000) };
}

function configured(root) {
  const file = path.join(stateBase(root), 'config.json');
  return fs.existsSync(file) ? json(file)?.migration?.rehearsal?.maxAgeDays : undefined;
}

/** Why the plan cannot be judged at all, or null. */
function shape(waves) {
  if (!Array.isArray(waves) || !waves.length) return 'the plan has no wave';
  const odd = waves.find((w) => !text(w?.id) || !Array.isArray(w.steps) || !w.steps.every((s) => text(s?.id) && KINDS.includes(s.kind)));
  if (odd) return `the wave ${odd?.id} has a step with no id, or of an unknown kind`;
  return waves.some((w) => typeof w.movesData !== 'boolean') ? 'does each wave move data? (movesData: true or false)' : null;
}

function main([file, ...more]) {
  const opt = Object.fromEntries(more.map((a, i) => [a, more[i + 1]]).filter((_, i) => i % 2 === 0));
  const on = day(opt['--on'] ?? new Date().toISOString().slice(0, 10));
  if (!file || file.startsWith('--') || more.length % 2 || Number.isNaN(on) || Object.keys(opt).some((k) => !['--on', '--root'].includes(k))) { console.error('usage: check-cutover.mjs <migration.json> [--on YYYY-MM-DD] [--root <project>]'); return 2; }
  const waves = json(file)?.waves;
  const wrong = shape(waves);
  if (wrong) return unread(wrong);
  const maxAge = configured(path.resolve(opt['--root'] ?? '.'));
  if (!Number.isInteger(maxAge) || maxAge < 0) return unread('how old may a rehearsal be? (migration.rehearsal.maxAgeDays in the project configuration)');
  const judged = waves.map((w) => ({ w, plan: planned(w, on), tried: rehearsed(w, on, maxAge) }));
  for (const { w, plan, tried } of judged) for (const f of [...plan, ...(tried.out ?? [])]) console.log(oneLine(`${w.id}: ${f}`));
  const holes = judged.map((j) => j.tried.unread).filter(Boolean);
  for (const h of holes) unread(h);
  if (holes.length) return 2;
  if (judged.some((j) => j.plan.length || j.tried.out.length)) return 1;
  for (const { w, tried } of judged) console.log(oneLine(`${w.id}: rehearsed in ${tried.minutes} minutes`));
  console.log('Each wave has its steps and a rehearsal. The real switch meets real traffic, and a rehearsal does not.');
  return 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread(e.code ? `a file cannot be read (${e.code})` : e instanceof SyntaxError ? 'a file is not JSON' : e.message); }
