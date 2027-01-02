/**
 * Emberdoor gives up on a git that does not answer in time. Such a run started nothing, and says nothing about what git would
 * have done: a test that only looks for a program that ran would take it for a pass. This tells the two apart.
 *
 * Loaded before everything else in a process (`LOADED`, or a plain import), it writes down in the file that EMBERDOOR_TEST_LATE
 * names that a git was stopped because it took too long.
 *
 *   LOADED           the value of NODE_OPTIONS that loads this file into a Node that the test starts
 *   inTime(work)     { answer, late }: what `work` gives, once more when a git was late; `late` when it was late again
 *   NOT_MEASURED     what a test says then
 */
import cp from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

export const LOADED = `--import=${import.meta.url}`;
export const NOT_MEASURED = 'not measured: git did not answer within the limit of Emberdoor, also the second time';

const { execFileSync, spawnSync } = cp;
function note(program, error) {
  const file = process.env.EMBERDOOR_TEST_LATE;
  if (file && error?.code === 'ETIMEDOUT' && /git(?:\.exe)?$/i.test(program)) fs.appendFileSync(file, 'late\n');
}
cp.execFileSync = (program, ...rest) => { try { return execFileSync(program, ...rest); } catch (error) { note(program, error); throw error; } };
cp.spawnSync = (program, ...rest) => { const r = spawnSync(program, ...rest); note(program, r.error); return r; };
syncBuiltinESMExports();

export function inTime(work) {
  const file = process.env.EMBERDOOR_TEST_LATE;
  const once = () => { fs.rmSync(file, { force: true }); const answer = work(); return { answer, late: fs.existsSync(file) }; };
  const first = once();
  return first.late ? once() : first;
}
