#!/usr/bin/env node
/**
 * learning-plan-check — is there a gap to learn for, and does the plan end with something to show?
 *
 *   node learning-plan-check.mjs --need <id of a row of skill-needs> [--plan <plan.json>] [--root <dir>] [--json]
 *
 * Without --plan it answers one question: does the plan of the project need this and nobody hold it? With --plan it
 * reads a plan.v1: each wave's `gate` names an `exercise`, a file or folder of this repository, and a `check`, the
 * command that shows it done; the last one has `updates`: "skills-held:<need>". It runs no command.
 *
 * EXIT CODES: 0 the gap is there, and the plan holds · 1 there is no gap, or the plan lacks something · 2 could not
 * measure: no register, no such need, no readable plan. Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { args, createCheck, projectText } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';

const LIMIT = 'This reads the plan. Whether somebody learned something is shown by the exercise, not by this check.';
const filled = (v) => typeof v === 'string' && v.trim() !== '';

/** A path of the project that exists, link targets included, and is not the project itself. */
function inProject(root, rel) {
  try { return fs.realpathSync(path.resolve(root, rel)).startsWith(fs.realpathSync(root) + path.sep); } catch { return false; }
}

function readPlan(check, root, need, plan) {
  if (plan?.schema !== 'plan.v1' || !Array.isArray(plan.waves) || !plan.waves.length) return check.unmeasured('the plan is not a plan.v1 with waves');
  plan.waves.forEach((w, i) => {
    const at = `wave ${w?.id ?? i + 1}`;
    if (!filled(w?.gate?.exercise)) check.find('no-exercise', `${at} names no exercise in this repository`);
    else if (!inProject(root, w.gate.exercise)) check.find('exercise-elsewhere', `${at}: ${w.gate.exercise} is not in this repository`);
    if (!filled(w?.gate?.check)) check.find('no-check', `${at} names no command that shows the exercise done`);
  });
  if (plan.waves.at(-1)?.gate?.updates !== `skills-held:${need}`) check.find('register-not-updated', `the last wave does not say "updates": "skills-held:${need}"`);
  return null;
}

async function main(argv) {
  const o = args(argv, { values: ['need', 'plan', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || !o.need) { check.unmeasured(o.error ?? 'name the need with --need'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const needs = readRegister(kernel, 'skill-needs', { root }).rows;
  if (!needs.some((n) => n.id === o.need)) { check.unmeasured(needs.length ? `skill-needs has no row ${o.need}` : 'there is no skill-needs register: run plan-capacity first'); return done(); }
  // Nobody holds anything yet: there is no such file, and every need is a gap.
  const kept = Boolean(kernel.rowsFile(root, 'skills-held').file);
  const held = kept ? readRegister(kernel, 'skills-held', { root }) : { rows: [], unmeasured: [], findings: [] };
  if (kept && !held.rows.length) { check.unmeasured(`skills-held: ${held.unmeasured.join('; ')}`); return done(); }
  // A holder with nothing to show does not close a gap: the register says so itself (nothing-to-show).
  if (held.rows.some((r) => r.need === o.need && r.evidence)) check.find('no-gap', `${o.need} is held by somebody with work to show: there is nothing to plan`);
  else check.fact(`gap: ${o.need}, ${needs.find((n) => n.id === o.need).skill}`);
  if (o.plan) {
    const text = projectText(root, o.plan);
    if (text.error) check.unmeasured(text.error);
    else { try { readPlan(check, root, o.need, JSON.parse(text.text)); } catch { check.unmeasured(`${o.plan} is not valid JSON`); } }
  }
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
