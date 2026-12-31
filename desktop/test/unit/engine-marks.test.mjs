/**
 * What a crash of the app has left (src/computer/engine/claude/marks.mjs): a folder is free only when it is known that nothing
 * of its run is there any more. What nobody can say holds it, and then a person frees it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createMarks } from '../../src/computer/engine/claude/marks.mjs';
import { ORDER_VARIABLE } from '../../src/computer/engine/claude/options.mjs';
import { until } from '../engine/claude-bench.mjs';

const WINDOWS = process.platform === 'win32' && 'nobody can look at the environment of a program there';
const RUN = 'c1b2a3d4-0f0f-4a44-8a7b-5f7f3a521b11';
const ORDER = Object.freeze({ taskId: 'github:example/orders#70', phase: 'analysis', folder: '/work/pre-70' });
/** Larger than any number that a system gives. */
const GONE = 2 ** 22 + 7;

async function kept(t, pid = GONE) {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-marks-')));
  t.after(() => rm(home, { recursive: true, force: true }));
  await createMarks(home).keep({ runId: RUN, order: ORDER, pid, born: null, since: '2026-12-31T09:00:00.000Z' });
  return { home, files: () => readdir(home) };
}

test('when nobody can say whether something of a run is left, its folder stays held, and the mark stays until a person frees it', { skip: WINDOWS }, async (t) => {
  const { home, files } = await kept(t);
  const marks = createMarks(home, { carrying: async () => null });
  assert.deepEqual((await marks.left()).map(({ runId, folder }) => [runId, folder]), [[RUN, ORDER.folder]]);
  assert.equal(await marks.isGone(RUN), false);
  assert.equal((await files()).length, 1);
  await marks.forget(RUN);
  assert.deepEqual([await marks.left(), await files()], [[], []]);
});

test('one look without an answer is not the last: the next one that says nothing is left frees the folder', { skip: WINDOWS }, async (t) => {
  const { home, files } = await kept(t);
  const answers = [null, []];
  assert.deepEqual([await createMarks(home, { carrying: async () => answers.shift() }).left(), answers, await files()], [[], [], []]);
});

test('a program that the run had started holds the folder after its own has ended, and frees it when it ends too', { skip: WINDOWS }, async (t) => {
  const { home, files } = await kept(t);
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', detached: true, env: { ...process.env, [ORDER_VARIABLE]: JSON.stringify({ run: RUN }) } });
  const ended = new Promise((resolve) => { child.once('exit', resolve); });
  t.after(() => child.kill('SIGKILL'));
  const marks = createMarks(home);
  assert.deepEqual([(await marks.left()).length, await marks.isGone(RUN)], [1, false]);
  child.kill('SIGKILL');
  await ended;
  await until(() => marks.isGone(RUN));
  assert.deepEqual([await marks.left(), await files()], [[], []]);
});
