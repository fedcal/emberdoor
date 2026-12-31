/** The app never ends without it being said: what was not closed in the usual way is told at the next start, with what is known. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, utimes } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createEnding, watchEnding } from '../../src/main/ending.mjs';

async function place(t) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-ending-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return path.join(folder, 'running');
}

test('a run that was closed leaves nothing to say, and one that was not is told once', async (t) => {
  const file = await place(t);
  assert.equal(createEnding(file).begun(), null, 'the first run ever');
  const second = createEnding(file);
  assert.equal(second.begun().reason, 'not-closed', 'the first did not say that it closed');
  assert.deepEqual([second.takeNews(), second.takeNews()], [true, false]);
  second.closed();
  const third = createEnding(file);
  assert.deepEqual([third.begun(), third.takeNews()], [null, false]);
});

test('what is known of the end is kept, and a file that cannot be written stops nothing', async (t) => {
  const file = await place(t);
  const first = createEnding(file);
  first.begun();
  first.because('graphics');
  first.because('page-keeps-ending');
  assert.equal(createEnding(file).begun().reason, 'page-keeps-ending', 'the last thing known');
  const nowhere = createEnding(path.join(file, 'no', 'such'));
  assert.equal(nowhere.begun(), null);
  assert.doesNotThrow(() => { nowhere.because('x'); nowhere.closed(); });
});

test('every way out writes a line, and only an ordinary quit counts as closed', async (t) => {
  const file = await place(t);
  const heard = new Map();
  const on = (name, listener) => heard.set(name, listener);
  const said = [];
  const ending = createEnding(file);
  ending.begun();
  watchEnding({ ending, app: { on }, process: { on }, say: (line) => said.push(line) });
  heard.get('child-process-gone')({}, { type: 'GPU', reason: 'crashed', exitCode: 139 });
  heard.get('uncaughtExceptionMonitor')(Object.assign(new TypeError('a private path'), { code: 'EX' }));
  heard.get('quit')({}, 1);
  assert.equal(createEnding(file).begun().reason, 'exit-1');
  heard.get('quit')({}, 0);
  assert.equal(createEnding(file).begun(), null);
  assert.deepEqual(said, ['app: a process of the app ended: GPU crashed 139', 'app: an error nobody caught: TypeError: EX', 'app: ends with code 1', 'app: ends with code 0']);
});

test('the time said for a run that did not close is the last at which it was there, not the next start', async (t) => {
  const file = await place(t);
  const first = createEnding(file);
  first.begun();
  const then = new Date('2026-05-01T10:00:00.000Z');
  await utimes(file, then, then);
  assert.deepEqual(createEnding(file).begun(), { reason: 'not-closed', at: then.toISOString() });
  await utimes(file, then, then);
  first.alive();
  assert.ok(createEnding(file).begun().at > then.toISOString());
});
