#!/usr/bin/env node
/**
 * programme-health — does the command that proves each milestone of the plan agree with the last report?
 *
 *   node programme-health.mjs [--plan <plan.json>] [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * It joins the register `programme-checks` with the waves of each plan.v1 its rows name, and of --plan. The gate of a wave says its
 * commands in `command`, `commands`, `check` or `checks`. Every command needs a row, and every row a wave and a command of the
 * plan. The commands are not run here: a person or a verifier runs them, and programme-record.mjs writes what they answered.
 *
 * It also gives the verdict of the review: `block` when anything was found, also beside something not measured; `pass` when
 * everything was measured and nothing was found; none otherwise.
 *
 * EXIT CODES: 0 every command of the plan passed · 1 a command failed, whatever the report says, or nobody ran it, or a wave has
 * none · 2 could not measure: no plan, one that is not a valid plan.v1, or no register although the plan has commands. Node >= 22,
 * standard library only.
 */
import path from 'node:path';

import { args, createCheck } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { commandsOf, readPlan } from '../lib/plans.mjs';
import { isDay } from '../lib/plain-values.mjs';

const LIMIT = 'It compares what was written down: it runs no command, and it does not say that the right things are being built.';

function checkPlan(check, file, plan, rows, { recorded }) {
  const notChecked = recorded ? check.find : check.doubt;
  const waves = new Map(plan.waves.map((w) => [w.id, commandsOf(w.gate)]));
  for (const [id, commands] of waves) {
    if (!commands.length) check.find('no-verifiable-gate', `${file}: ${id} has no command that proves it, so nobody can say it is healthy`);
    for (const command of commands) if (!rows.some((r) => r.milestone === id && r.command?.trim() === command)) notChecked('gate-not-checked', `${file}: ${id}, "${command}" has no row: nobody wrote what it answered`);
  }
  for (const r of rows) {
    if (!waves.has(r.milestone)) check.find('orphan-check', `${r.id}: ${file} has no wave ${r.milestone}`);
    else if (waves.get(r.milestone).length && !waves.get(r.milestone).includes(r.command?.trim())) check.find('another-command', `${r.id}: "${r.command}" is not a command of the gate of ${r.milestone}`);
  }
  const passed = rows.filter((r) => r.exitCode === 0).length;
  check.fact(`${file}: ${plan.waves.length} wave(s), ${rows.length} row(s), ${passed} passed`);
}

async function main(argv) {
  const o = args(argv, { values: ['plan', 'on', 'root'], flags: ['json'] });
  const check = createCheck();
  const said = { findings: 0, unmeasured: 0 };
  const find = (rule, message) => { said.findings += 1; check.find(rule, message); };
  const doubt = (rule, message) => { said.findings += 1; check.doubt(rule, message); };
  const unmeasured = (message) => { said.unmeasured += 1; check.unmeasured(message); };
  const done = () => {
    const verdict = said.findings ? 'block' : said.unmeasured ? null : 'pass';
    check.fact(`verdict of the review: ${verdict ?? 'none, because something was not measured'}`);
    return check.finish({ limit: LIMIT, json: o.json, extra: { verdict } });
  };
  if (o.error) { unmeasured(o.error); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { unmeasured(kernel.error); return done(); }
  if (o.on !== undefined && !isDay(o.on)) { unmeasured(`--on ${o.on} is not a day of the calendar, written YYYY-MM-DD`); return done(); }
  const now = o.on ? new Date(`${o.on}T12:00:00`) : new Date();
  const register = readRegister(kernel, 'programme-checks', { root, now });
  const files = new Set([o.plan, ...register.rows.map((r) => r.plan)].filter(Boolean).map((f) => path.posix.normalize(f)));
  if (!files.size) unmeasured('no plan is named, so no milestone was compared with it');
  let commands = 0;
  for (const file of files) {
    const { plan, error } = readPlan(kernel, root, file);
    if (error) { unmeasured(error); continue; }
    commands += plan.waves.flatMap((w) => commandsOf(w.gate)).length;
    checkPlan({ find, doubt, fact: check.fact }, file, plan, register.rows.filter((r) => r.plan && path.posix.normalize(r.plan) === file), { recorded: register.rows.length > 0 });
  }
  // A plan with no command at all has nothing to record: the missing register is then not a gap in the measurement.
  if (kernel.rowsFile(root, 'programme-checks').missing && !commands && said.findings) check.fact('no programme-checks register: the plan has no command to record');
  else {
    check.register('programme-checks', register);
    said.findings += register.findings.length;
    said.unmeasured += register.unmeasured.length;
  }
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
