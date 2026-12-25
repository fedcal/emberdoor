/** Nothing on this computer may lock a person out of a write that is unknown: not a damaged line, and not a clock that was wrong (T32). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { isRunning, runProgram } from '../../src/computer/tasks/program.mjs';
import { createHistory, HISTORY } from '../../src/services/tasks/history.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { app, PLACE, TASK } from '../tasks/writes-app.mjs';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const AT = '2026-12-25T10:00:00Z';
const SAY = { kind: 'comment', place: PLACE, target: TASK, with: { text: 'Done' } };
const call = { what: 'comment', before: null, after: 'Done', readBack: 'Done', outcome: 'done', made: '900' };
const told = { at: AT, what: 'write', id: 'w-0', write: { place: PLACE, calls: [call] } };
const BROKEN = [
  null, 7, 'x', [], {}, { at: AT }, { at: 'soon', what: 'a' }, { at: AT, what: 5 }, { at: AT, what: 'a', id: 5 }, { at: AT, what: 'write', id: 'w-1' }, { ...told, write: null }, { ...told, write: { place: 7, calls: [] } },
  { ...told, write: { place: PLACE } }, { ...told, write: { place: PLACE, calls: [null] } }, { ...told, write: { place: PLACE, calls: [{ ...call, made: 5 }] } },
];
const plant = (memory, value) => memory.plant(HISTORY, TASK, JSON.stringify({ format: 1, id: TASK, value }));
const lost = (more = {}) => app({ steps: [{ what: 'comment', after: 'Done' }], values: {}, goes: { comment: 'lost' }, ...more });

test('a line that is not one is told and left where it is, and the others are read', async () => {
  for (const broken of BROKEN) {
    const memory = createMemoryStore();
    const history = createHistory({ dataStore: memory.store, now: () => new Date(AT) });
    await plant(memory, [broken, told]);
    const what = JSON.stringify(broken);
    assert.deepEqual(await history.read(TASK), { state: 'damaged', entries: [told] }, what);
    await history.add(TASK, { what: 'a', id: 'w-0' });
    await history.add(TASK, { what: 'b' });
    assert.deepEqual(await history.read(TASK), { state: 'damaged', entries: [{ at: AT, what: 'a', id: 'w-0' }, { at: AT, what: 'b' }] }, what);
    assert.deepEqual(JSON.parse(await memory.raw(HISTORY, TASK)).value[0], broken, 'nothing is lost');
  }
});

test('a line that could not be read again is not taken, and what is no list stays beside the new one', async () => {
  const memory = createMemoryStore();
  const history = createHistory({ dataStore: memory.store, now: () => new Date(AT) });
  for (const wrong of [{ id: 'x' }, { what: 'write', id: 'x', write: null }]) await assert.rejects(history.add(TASK, wrong));
  assert.equal((await history.read(TASK)).state, 'absent');
  await plant(memory, { a: 1 });
  assert.deepEqual(await history.read(TASK), { state: 'damaged', entries: [] });
  await history.add(TASK, { what: 'a' });
  assert.equal((await memory.aside()).length, 1);
});

test('with a damaged line a look goes on and says it, each time, and a person can let go', async () => {
  for (const broken of BROKEN) {
    const s = lost();
    const { writeId } = await s.press(SAY);
    await plant(s.memory, [broken, told]);
    s.clock.at += 6 * MINUTE;
    for (let turn = 0; turn < 2; turn += 1) {
      const looked = await s.writes.look(writeId);
      assert.deepEqual([looked.outcome, looked.historyNotRead], ['unknown', true], JSON.stringify(broken));
    }
    assert.equal(await s.writes.letGo(writeId), 'let-go');
    assert.deepEqual(await s.writes.open(), { state: 'ok', writes: [] });
  }
  const fine = lost();
  const { writeId } = await fine.press(SAY);
  assert.ok(!('historyNotRead' in await fine.writes.look(writeId)));
  await fine.memory.plant(HISTORY, TASK, '{"broken');
  assert.equal((await fine.writes.look(writeId)).historyNotRead, true, 'nor when none of it can be read');
});

test('an attempt from a clock that was ahead has no known time: a look concludes nothing, and a person can let go', async () => {
  for (const ahead of [6 * MINUTE, 400 * DAY]) {
    const s = lost();
    s.clock.at += ahead;
    const { writeId } = await s.press(SAY);
    s.clock.at -= ahead;
    s.writer.look = async () => ({ outcome: 'unknown', reason: 'no-network', detail: 'too-early' });
    assert.equal((await s.writes.look(writeId)).calls[0].detail, 'time-not-known');
    s.writer.look = async () => ({ outcome: 'not-sent', reason: 'no-network', detail: 'did-not-happen' });
    const { outcome, calls } = await s.writes.look(writeId);
    assert.deepEqual([outcome, calls[0].outcome, calls[0].detail], ['unknown', 'unknown', 'time-not-known'], 'no adapter can prove it with such a time');
    assert.equal((await s.writes.prepare(SAY)).detail, 'one-is-unknown', 'and it holds its task until then');
    s.said.answer = false;
    assert.equal(await s.writes.letGo(writeId), 'cancelled');
    assert.ok(s.said.dialogs.at(-1).lines.some(([key]) => key === 'confirm.task.write.let-go.time'));
    s.said.answer = true;
    assert.equal(await s.writes.letGo(writeId), 'let-go');
    assert.equal(s.writer.asked.filter((name) => name.startsWith('write')).length, 1, 'nothing was sent again');
  }
});

for (const [where, moved] of [['back', -10 * MINUTE], ['forward', 2 * 60 * MINUTE], ['nowhere', 0]]) test(`while a program of the app before this one still sends, nobody can let go: the clock went ${where}`, async (t) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-way-out-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const [platform, go] = [path.join(folder, 'platform.txt'), path.join(folder, 'go')];
  await writeFile(platform, '');
  // A slow request: it arrives when the test says so, and ends by itself when the test is gone.
  const code = `const fs = require('node:fs'); setTimeout(() => process.exit(1), 60000);
    setInterval(() => { if (fs.existsSync(${JSON.stringify(go)})) { fs.appendFileSync(${JSON.stringify(platform)}, 'Done\\n'); process.exit(0); } }, 10);`;
  const s = lost();
  Object.assign(s.writer, {
    isRunning,
    write: async ({ call: { after } }, started) => { await runProgram(process.execPath, ['-e', code], { env: {}, timeoutMs: 60_000, started }); return { outcome: 'done', readBack: after, made: '900' }; },
  });
  const { preview } = await s.writes.prepare(SAY);
  const sending = s.writes.send(preview.id);
  const numberOf = async () => JSON.parse(await s.memory.raw('task-writes') ?? '{"value":[]}').value[0]?.program ?? null;
  while (await numberOf() === null) await new Promise((resolve) => { setTimeout(resolve, 10); });
  s.clock.at += moved;
  // The app was ended from outside and started again. Its program is in a group of its own and went on.
  const again = s.again();
  const { writeId } = (await again.writes.open()).writes[0];
  const seen = [isRunning(await numberOf()), (await again.writes.look(writeId)).calls[0].detail, await again.writes.letGo(writeId)];
  const asked = again.press(SAY);
  await writeFile(go, '');
  const [{ detail }] = await Promise.all([asked, sending]);
  assert.equal(await readFile(platform, 'utf8'), 'Done\n', 'it is there once');
  assert.deepEqual([...seen, detail], [true, 'still-running', 'still-running', 'one-is-unknown']);
});

test('a program with that number locks nobody out for longer than an hour of this run', async () => {
  const s = lost();
  s.clock.at += 400 * DAY;
  const { writeId } = await s.press(SAY);
  s.clock.at -= 400 * DAY;
  const file = JSON.parse(await s.memory.raw('task-writes'));
  await s.memory.plant('task-writes', undefined, JSON.stringify({ ...file, value: file.value.map((one) => ({ ...one, program: 4242 })) }));
  s.writer.isRunning = () => true;
  const again = s.again();
  again.run.ms = 60 * MINUTE - 1;
  assert.equal(await again.writes.letGo(writeId), 'still-running');
  assert.deepEqual(again.said.dialogs, []);
  again.run.ms += 1;
  assert.equal((await again.writes.look(writeId)).calls[0].detail, 'still-running', 'a look goes on concluding nothing');
  assert.equal(await again.writes.letGo(writeId), 'let-go');
  assert.ok(again.said.dialogs[0].lines.some(([key]) => key === 'confirm.task.write.let-go.program'), 'and the person is told that it is there');
});

test('a write from before this run without the number of its program waits five minutes of this run, wherever the clock went', async () => {
  for (const moved of [-10 * MINUTE, 0, 10 * MINUTE, 400 * DAY]) {
    const s = lost();
    const { writeId } = await s.press(SAY);
    s.clock.at += moved;
    const again = s.again();
    again.run.ms = 5 * MINUTE - 1;
    assert.equal(await again.writes.letGo(writeId), 'too-early', String(moved));
    assert.deepEqual(again.said.dialogs, []);
    again.run.ms += 1;
    if (moved === 0) again.clock.at += 6 * MINUTE;
    assert.equal(await again.writes.letGo(writeId), 'let-go', String(moved));
  }
  const same = lost();
  const { writeId } = await same.press(SAY);
  same.clock.at += 6 * MINUTE;
  assert.equal(await same.writes.letGo(writeId), 'let-go', 'one of this run was seen to end');
});

test('a look does not say that such a write never arrived either: its program may still send', async () => {
  const s = app({ goes: { state: 'lost' } });
  const { writeId } = await s.press();
  s.clock.at += 10 * MINUTE;
  const again = s.again();
  const [early] = (await again.writes.look(writeId)).calls;
  assert.deepEqual([early.outcome, early.detail], ['unknown', 'too-early']);
  again.run.ms = 5 * MINUTE;
  assert.equal((await again.writes.look(writeId)).calls[0].outcome, 'not-sent');
  const arrived = app({ goes: { state: 'arrives' } });
  const { writeId: other } = await arrived.press();
  assert.equal((await arrived.again().writes.look(other)).outcome, 'done', 'what did arrive is found at once');
});

test('a clock that was only a little ahead does not end the protection: it waits a few minutes', async () => {
  const s = lost();
  s.clock.at += 4 * MINUTE;
  const { writeId } = await s.press(SAY);
  s.clock.at -= 4 * MINUTE;
  assert.equal(await s.writes.letGo(writeId), 'too-early');
  s.clock.at += 10 * MINUTE;
  assert.equal(await s.writes.letGo(writeId), 'let-go');
  assert.ok(!s.said.dialogs.at(-1).lines.some(([key]) => /let-go\.(?:time|program)$/.test(key)));
});
