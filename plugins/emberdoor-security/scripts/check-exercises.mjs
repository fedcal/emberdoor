#!/usr/bin/env node
/**
 * check-exercises: would an attack be seen, and would the team know what to do? From saved records only.
 *
 *   node check-exercises.mjs --what hunt|tabletop|purple [--id <row id>] [--root <dir>] [--json]
 *
 *   hunt       hunts and hunt-sources: do the logs cover the time that was asked about, and does a find lead anywhere?
 *   tabletop   exercises and exercise-decisions: is the newest one recent enough, are its actions done, do its steps exist?
 *   purple     purple-results: does each finding of an authorised test have an alert, a log line, or a task to detect it?
 *
 * With --json, tabletop also gives `artifacts`: each exercise as a review.v1, and its missing steps as a plan.v1. An exercise whose rows are
 * wrong gives none; one that is only old, or has a late action, does.
 * For purple, --id is a row of test-rules; for the others, a row of hunts or exercises.
 * EXIT CODES: 0 nothing to correct · 1 findings, also when something else was not read · 2 no finding, and something not measured.
 * What was not read is always named. It searches no log, replays nothing and starts nothing.
 */
import fs from 'node:fs';
import path from 'node:path';

import { checkScript, startCheck, wrongIn } from '../lib/check-run.mjs';
import { findingLine } from '../lib/cli.mjs';
import { readRuns, trail } from '../lib/test-report.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { judgeExercise, judgeHunt, judgePurple, planOf, reviewOf } from '../lib/exercises.mjs';

const only = (rows, id) => (id === undefined ? rows : rows.filter((r) => r.id === id));
const AGE = new Set(['exercise-too-old', 'action-late']);
const setting = (kernel, root, name, key, ask) => {
  const v = kernel.config(root).security?.[name]?.[key];
  return typeof v === 'number' && v > 0 ? { value: v } : { ask: `${ask} (set security.${name}.${key} in .emberdoor/config.json)` };
};

function hunt({ read, kernel, args }) {
  const [hunts, sources] = [read('hunts'), read('hunt-sources')];
  const { findings, unmeasured } = wrongIn({ hunts, 'hunt-sources': sources });
  const rows = only(hunts.rows, args.id);
  if (!rows.length && !hunts.unmeasured.length) unmeasured.push('no such hunt is written');
  const judged = rows.map((h) => judgeHunt(h, sources.rows.filter((s) => s.hunt === h.id), kernel.instant));
  return { findings: [...findings, ...judged.flatMap((j) => j.findings)], unmeasured: [...unmeasured, ...judged.flatMap((j) => j.unmeasured)], lines: rows.map((h) => `${h.id}: ${h.result}. ${h.hypothesis}`) };
}

function tabletop({ read, kernel, args, root, now }) {
  const [exercises, decisions] = [read('exercises'), read('exercise-decisions')];
  const { findings, unmeasured } = wrongIn({ exercises, 'exercise-decisions': decisions });
  const rows = only(exercises.rows, args.id);
  const newest = [...rows].sort((a, b) => (a.heldOn < b.heldOn ? 1 : -1))[0];
  if (!newest) return { findings, unmeasured: unmeasured.length ? unmeasured : ['no such exercise is written'] };
  const max = setting(kernel, root, 'exercise', 'maxAgeDays', 'How many days old may the newest exercise be?');
  if (max.ask) unmeasured.push(max.ask);
  const days = Math.floor((Date.parse(kernel.today(now)) - Date.parse(newest.heldOn)) / 86_400_000);
  if (days > max.value) findings.push({ id: newest.id, rule: 'exercise-too-old', message: `the newest exercise was held ${days} days ago, and you allow ${max.value}`, why: 'People and systems have changed since.' });
  const artifacts = [];
  const absent = new Set();
  for (const e of rows) {
    let text;
    try { text = fs.readFileSync(path.resolve(root, e.runbook), 'utf8'); } catch { absent.add(e.id); unmeasured.push(`no-runbook: ${e.runbook} of ${e.id} cannot be read, so no step can be compared`); continue; }
    const mine = decisions.rows.filter((d) => d.exercise === e.id);
    const own = judgeExercise(e, mine, text);
    // With no row of decisions at all, a missing decision was not measured.
    if (decisions.rows.length) findings.push(...own); else unmeasured.push(...own.map(findingLine));
    // Rows the register refuses, other than for a day that has passed, are not turned into an artifact.
    const sound = !own.length && !exercises.unmeasured.length && !decisions.unmeasured.length && !findings.some((f) => !AGE.has(f.rule) && (f.id === null || f.id === e.id || mine.some((d) => d.id === f.id)));
    if (sound) artifacts.push({ exercise: e.id, review: reviewOf(e, mine), ...(planOf(e, mine) ? { plan: planOf(e, mine) } : {}) });
  }
  // The register says too that the runbook is not there: one fact, and it is what could not be read.
  const known = findings.filter((f) => !(absent.has(f.id) && f.field === 'runbook'));
  return { findings: known, unmeasured, lines: [`newest exercise: ${newest.id}, ${days} days ago`], extra: { artifacts } };
}

function purple({ read, kernel, args, root }) {
  const of = Object.fromEntries(['test-rules', 'test-authorisations', 'test-findings', 'purple-results', 'alert-queue'].map((id) => [id, read(id)]));
  // The state of an alert or an ended permission is not what is asked here. Only the shape of our own rows is.
  const { findings } = wrongIn({ 'purple-results': of['purple-results'], 'test-findings': of['test-findings'] });
  const needed = Object.entries(of).filter(([id]) => id !== 'alert-queue' || of['purple-results'].rows.some((r) => r.result === 'detected'));
  const unmeasured = needed.filter(([, r]) => !r.rows.length).map(([id, r]) => `${id}: ${r.unmeasured[0] ?? 'it holds no row'}`);
  const max = setting(kernel, root, 'purpleLoop', 'toleranceMinutes', 'How many minutes may lie between the command of a test and its alert?');
  if (max.ask) unmeasured.push(max.ask);
  if (unmeasured.length) return { findings, unmeasured };
  const { runs = [], unread, error } = readRuns(kernel.auditFile(kernel.stateBase(root)));
  if (error || unread) return { findings, unmeasured: [error ?? `${unread} lines of the record of the runs cannot be read`] };
  const programme = of['purple-results'].rows.some((r) => r.acceptedRisk) ? read('security-programme') : { rows: [], unread: false };
  const works = only(of['test-rules'].rows, args.id).filter((r) => ['signed', 'closed'].includes(r.state));
  if (!works.length) return { findings, unmeasured: ['no rules are signed or closed under that name'] };
  const counts = { detected: 0, 'logged-not-detected': 0, 'not-logged': 0 };
  for (const work of works) {
    const permission = of['test-authorisations'].rows.find((p) => p.id === work.authorisation);
    const mine = of['test-findings'].rows.filter((f) => f.rules === work.id);
    if (!permission || !mine.length) { unmeasured.push(`${work.id} has no ${permission ? 'finding' : 'permission'} to compare`); continue; }
    for (const f of mine) {
      const t = trail(f, { runs, permission, kernel });
      if (t.problem) { findings.push({ id: f.id, rule: 'no-trail', message: t.problem, why: 'A finding with no run under a permission has no time to compare with.' }); continue; }
      const result = of['purple-results'].rows.find((r) => r.finding === f.id);
      if (result) counts[result.result] += 1;
      const judged = judgePurple(f, result, { at: t.at, alert: of['alert-queue'].rows.find((a) => a.id === result?.alert), risk: programme.rows.find((r) => r.id === result?.acceptedRisk), maxMinutes: max.value, instant: kernel.instant });
      if (programme.unread && result?.acceptedRisk) unmeasured.push(...judged.map((j) => `${findingLine(j)}. The risk ${result.acceptedRisk} could not be looked up`));
      else findings.push(...judged);
    }
  }
  return { findings, unmeasured, lines: [Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(', ')], extra: { counts } };
}

const KINDS = { hunt, tabletop, purple };
export const run = checkScript({
  usage: 'usage: check-exercises.mjs --what hunt|tabletop|purple [--id <row id>] [--root <dir>] [--json]', values: ['what', 'id'],
  boundary: 'It compares records somebody wrote. It never says that a system is secure, watched or free of an attacker.',
}, (ctx) => (Object.hasOwn(KINDS, ctx.args.what ?? '') ? KINDS[ctx.args.what](ctx) : { unmeasured: ['say which with --what: hunt, tabletop or purple'] }));

if (startedDirectly(import.meta.url)) process.exitCode = await startCheck(run);
