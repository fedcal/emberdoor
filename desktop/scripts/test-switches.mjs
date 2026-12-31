#!/usr/bin/env node
/**
 * The unit tests in each state of the two switches: npm run test:switches. A run of the sources takes its switches from
 * out/switches.json (src/core/switches.mjs), so this makes that file and removes it. Whoever has one of their own keeps
 * it: nothing starts. With --others the state that is committed is left out, for a job that has run the tests in it.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../', import.meta.url));
export const STATES = Object.freeze([
  { name: 'both switches off', on: { tasks: false, engine: false } },
  { name: 'tasks on', on: { tasks: true, engine: false } },
  { name: 'tasks and engine on', on: { tasks: true, engine: true } },
]);
const choiceIn = (app) => path.join(app, 'out', 'switches.json');

function choose(app, on) {
  mkdirSync(path.join(app, 'out'), { recursive: true });
  try {
    writeFileSync(choiceIn(app), `${JSON.stringify({ format: 1, ...on })}\n`, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error('there is a choice of switches in out/switches.json already: remove it, then run this again', { cause: error });
  }
}

/** The states other than the one that `src/data/switches.json` holds, which a run of the tests with no choice is in. */
export function otherStates(app) {
  const committed = JSON.parse(readFileSync(path.join(app, 'src', 'data', 'switches.json'), 'utf8'));
  return STATES.filter(({ on }) => on.tasks !== committed.tasks || on.engine !== committed.engine);
}

/** The names of the states in which `run` did not answer true. Every state is run. */
export async function runInEachState(app, run, states = STATES) {
  const failed = [];
  for (const { name, on } of states) {
    choose(app, on);
    try { if (!await run(name)) failed.push(name); } finally { rmSync(choiceIn(app), { force: true }); }
  }
  return failed;
}

/**
 * Whether the system asked to stop: Ctrl+C, a request to end, or a terminal that was closed. Each of them would end this
 * at once and leave the file. They reach the tests too, so this waits for those to end, and then takes the file away.
 */
export function stoppedBy(system) {
  let isStopped = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) system.on(signal, () => { isStopped = true; });
  return () => isStopped;
}

const unitTests = (name) => new Promise((resolve, reject) => {
  console.log(`\n== ${name}`);
  spawn(process.execPath, ['--test', 'test/unit/*.test.mjs'], { cwd: APP, stdio: 'inherit' }).once('error', reject).once('exit', (code) => resolve(code === 0));
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const isStopped = stoppedBy(process);
  const others = process.argv.includes('--others');
  const failed = await runInEachState(APP, async (name) => !isStopped() && unitTests(name), others ? otherStates(APP) : STATES);
  console.log(failed.length === 0 ? `\nthe unit tests pass in ${others ? 'each other' : 'each'} state of the switches` : `\nnot passed: ${failed.join(', ')}`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}
