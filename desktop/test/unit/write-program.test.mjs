/** The program that sends a write, and the two records on the disk: what the rule against writing twice stands on. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRunning, runProgram } from '../../src/computer/tasks/program.mjs';
import { createHistory, HISTORY } from '../../src/services/tasks/history.mjs';
import { createOpenWrites, OPEN_WRITES } from '../../src/services/tasks/open-writes.mjs';
import { readingOf, writingOf } from '../../src/core/tasks/github-answer.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const node = (code, options) => runProgram(process.execPath, ['-e', code], { env: {}, timeoutMs: 20_000, ...options });

test('what is sent goes through the standard input, and who started the program learns its number and its end', async () => {
  const numbers = [];
  const { code, stdout, program, reason } = await node('process.stdin.pipe(process.stdout)', { input: 'è one\n', started: (number) => numbers.push(number) });
  assert.deepEqual([code, stdout, reason, numbers], [0, 'è one\n', null, [program]]);
  assert.equal(isRunning(program), false, 'it has ended when the answer comes');
  assert.equal(isRunning(process.pid), true);
  const early = await node('process.exit(3)', { input: 'x'.repeat(1024 * 1024) });
  assert.deepEqual([early.code, early.reason], [3, null], 'one that does not read its input is no error');
});

test('a program that takes too long or says too much is ended, and that is never "nothing was sent"', async () => {
  const slow = await node('setInterval(() => {}, 1000)', { timeoutMs: 300 });
  assert.deepEqual([slow.code, slow.reason, isRunning(slow.program)], [null, 'timeout', false]);
  assert.equal(writingOf(slow).arrived, 'unknown');
  const loud = await node("const part = 'x'.repeat(1024 * 1024); const go = () => process.stdout.write(part, go); go();");
  assert.deepEqual([loud.code, loud.reason, readingOf(loud).reason], [null, 'too-much', 'too-large']);
});

test('what the program started ends with it, so nothing is still sending when the answer is there', { skip: process.platform === 'win32' && 'Windows has no groups of programs' }, async () => {
  const both = await node("const { pid } = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' }); process.stdout.write(String(pid)); setInterval(() => {}, 1000);", { timeoutMs: 1500 });
  assert.deepEqual([both.reason, Number(both.stdout) > 0], ['timeout', true]);
  // The system may take a moment to forget one that has ended.
  for (let turn = 0; turn < 50 && isRunning(Number(both.stdout)); turn += 1) await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.equal(isRunning(Number(both.stdout)), false);
});

test('nobody waits for a program that left the group and holds the output open', { skip: process.platform === 'win32' && 'Windows has no groups of programs' }, async () => {
  for (const then of ['setInterval(() => {}, 1000)', 'child.unref()']) {
    const from = Date.now();
    const both = await node(`const child = require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 8000)'], { stdio: 'inherit', detached: true }); process.stdout.write(String(child.pid)); ${then};`, { timeoutMs: 1500 });
    const took = Date.now() - from;
    process.kill(Number(both.stdout), 'SIGKILL');
    assert.deepEqual([both.code, both.reason, took < 5000, isRunning(both.program)], [null, 'timeout', true, false], then);
  }
});

test('who no longer waits says so with a signal, and the program ends as after its time', async () => {
  const leaving = new AbortController();
  const asked = node('setInterval(() => {}, 1000)', { signal: leaving.signal, started: () => setTimeout(() => leaving.abort(), 100) });
  const { code, reason, program } = await asked;
  assert.deepEqual([code, reason, isRunning(program)], [null, 'stopped', false]);
  const never = await node('process.exit(0)', { signal: leaving.signal });
  assert.deepEqual([never.reason, never.program], ['stopped', null], 'nothing is started for somebody who left');
  const fine = await node('process.exit(0)', { signal: new AbortController().signal });
  assert.deepEqual([fine.code, fine.reason], [0, null]);
});

test('two answers printed one after the other are not a yes', () => {
  const one = 'HTTP/2.0 201 Created\r\nDate: Fri, 25 Dec 2026 10:00:00 GMT\r\n\r\n{"id":1}';
  const ended = (stdout) => ({ code: 0, stdout, stderr: '', reason: null, program: 1 });
  assert.equal(writingOf(ended(one)).arrived, 'yes');
  assert.deepEqual(writingOf(ended(one + one)), { arrived: 'unknown', reason: 'unexpected-answer' });
});

test('only what never started is certain not to have sent', async () => {
  const gone = await runProgram('/gone/program', [], { env: {}, timeoutMs: 1000 });
  assert.deepEqual([gone.reason, gone.program, writingOf(gone)], ['ENOENT', null, { arrived: 'never', reason: 'program-missing' }]);
  const odd = await runProgram(process.execPath, ['a\0b'], { env: {}, timeoutMs: 1000 });
  assert.deepEqual([odd.reason, odd.program], ['ERR_INVALID_ARG_VALUE', null]);
});

const now = () => new Date('2026-12-25T10:00:00Z');
test('the history of a task keeps its lines in order, one for each write, and is forgotten whole', async () => {
  const memory = createMemoryStore();
  const history = createHistory({ dataStore: memory.store, now });
  await Promise.all([history.add('t', { what: 'a', id: '1', n: 1 }), history.add('t', { what: 'b' }), history.add('t', { what: 'a', id: '1', n: 2 }), history.add('u', { what: 'c' })]);
  const at = '2026-12-25T10:00:00Z';
  assert.deepEqual(await history.read('t'), { state: 'found', entries: [{ at, what: 'a', id: '1', n: 2 }, { at, what: 'b' }] });
  await history.forget('t');
  assert.deepEqual([await history.read('t'), (await history.read('u')).entries.length], [{ state: 'absent', entries: [] }, 1]);
});

test('a history that cannot be read says so, and a new line does not lose the old text', async () => {
  const memory = createMemoryStore();
  const history = createHistory({ dataStore: memory.store, now });
  await memory.plant(HISTORY, 't', '{"broken');
  assert.deepEqual(await history.read('t'), { state: 'damaged', entries: [] });
  await history.add('t', { what: 'a' });
  assert.deepEqual([(await history.read('t')).entries.length, await memory.aside()], [1, ['{"broken']]);
  await memory.plant(HISTORY, 'n', JSON.stringify({ format: 99, id: 'n', value: [] }));
  await assert.rejects(history.add('n', { what: 'a' }));
  assert.equal((await history.read('n')).state, 'newer');
});

test('a list of the open writes of a newer app stops everything, and is never replaced', async () => {
  const memory = createMemoryStore();
  const open = createOpenWrites(memory.store);
  const text = JSON.stringify({ format: 99, id: null, value: [] });
  await memory.plant(OPEN_WRITES, undefined, text);
  assert.equal(await open.list(), null);
  await assert.rejects(open.begin());
  await assert.rejects(open.put({ writeId: 'w' }));
  assert.equal(await memory.raw(OPEN_WRITES, undefined), text);
});
