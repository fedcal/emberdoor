/** A page whose end the system says late, or never: the app looks for itself, and stops what it finds. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ASK_MS, DYING_MS, isDying, UNANSWERED, watchPage } from '../../src/main/page-watch.mjs';

const PAGE = 4242;

/** A window's page that answers while `answers` is true, and a system that is told what to do with its process. */
function watched(t, { platform = 'linux' } = {}) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const state = { pid: PAGE, answers: true, tools: false, dying: false, stopped: [], said: [], refuse: null };
  const contents = Object.assign(new EventEmitter(), {
    getOSProcessId: () => state.pid,
    isDevToolsOpened: () => state.tools,
    executeJavaScript: () => (state.answers ? Promise.resolve(0) : new Promise(() => {})),
  });
  watchPage(contents, {
    platform, dying: (pid) => pid === PAGE && state.dying, log: (line) => state.said.push(line),
    kill: (pid, signal) => { if (state.refuse) throw Object.assign(new Error('no'), { code: state.refuse }); state.stopped.push([pid, signal]); },
  });
  const pass = async (ms, times = 1) => { for (let i = 0; i < times; i += 1) { t.mock.timers.tick(ms); await new Promise(setImmediate); } };
  return { state, contents, pass };
}

test('a page that crashed and that Linux still holds is stopped at the next look', async (t) => {
  const { state, pass } = watched(t);
  await pass(DYING_MS, 8);
  assert.deepEqual(state.stopped, []);
  state.dying = true;
  await pass(DYING_MS);
  assert.deepEqual(state.stopped, [[PAGE, 'SIGKILL']]);
  assert.match(state.said[0], /still holds it/);
});

test('what says it is a line of Linux: elsewhere nobody looks for it, and with no answer nothing is known', async (t) => {
  assert.equal(isDying(PAGE, () => 'Name:\telectron\nCoreDumping:\t1\nTHP_enabled:\t1\n'), true);
  assert.equal(isDying(PAGE, () => 'Name:\telectron\nCoreDumping:\t0\nTHP_enabled:\t1\n'), false);
  assert.equal(isDying(PAGE, () => { throw new Error('ENOENT'); }), false);
  const { state, pass } = watched(t, { platform: 'darwin' });
  state.dying = true;
  await pass(DYING_MS, 8);
  assert.deepEqual(state.stopped, []);
});

test('a page that does not answer is stopped after three questions, once; one late answer begins again', async (t) => {
  const { state, pass } = watched(t);
  await pass(ASK_MS, 20);
  state.answers = false;
  await pass(ASK_MS, UNANSWERED - 1);
  state.answers = true;
  await pass(ASK_MS);
  state.answers = false;
  await pass(ASK_MS, UNANSWERED);
  assert.deepEqual(state.stopped, []);
  await pass(ASK_MS);
  assert.deepEqual(state.stopped, [[PAGE, 'SIGKILL']]);
});

test('a page that is being looked at in the developer tools may stand still', async (t) => {
  const { state, pass } = watched(t);
  Object.assign(state, { answers: false, tools: true });
  await pass(ASK_MS, 10);
  assert.deepEqual(state.stopped, []);
});

test('no process is no number to stop, a refusal is said, and a window that is gone is not watched', async (t) => {
  const { state, contents, pass } = watched(t);
  Object.assign(state, { answers: false, pid: 0 });
  await pass(ASK_MS, UNANSWERED + 1);
  assert.deepEqual(state.stopped, []);
  Object.assign(state, { pid: PAGE, dying: true, refuse: 'EPERM' });
  await pass(DYING_MS);
  assert.match(state.said.at(-1), /not stopped: EPERM/);
  state.refuse = null;
  contents.emit('destroyed');
  await pass(ASK_MS, 10);
  assert.deepEqual(state.stopped, []);
});
