/**
 * What an earlier start of the app has left when it is told badly, ids that come twice, and how who listens hears that
 * the holds have changed (interface 3, 3.9). Run by test/unit/engine-events.test.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as reading from '../../src/core/engine/events.mjs';
import { LONGEST_START_MS, LONGEST_STOP_MS, NOTES } from '../../src/core/engine/port.mjs';
import { emptyRoom, enter } from '../../src/core/engine/room.mjs';
import { byNow, never } from './by-hand.mjs';
import { ANALYST } from './runs.mjs';
import { LEFT, no, OTHER, slow, working, yes } from './slow.mjs';
import { ORDER } from './stand-in.mjs';

const THIRD = { ...ORDER, taskId: 'local:#LOCAL-3', folder: '/Users/example/work/third' };
const OLD_2 = { folder: OTHER.folder, taskId: OTHER.taskId, phase: 'code', runId: 'old-2', since: '2026-12-24T19:00:00Z' };
const NOTHING_READ = { folder: null, taskId: null, phase: null, since: null };
const DOUBT = 'may-still-run';
const broken = async () => { throw new Error('x'); };
/** An engine that has asked what is left. */
async function after(rows) {
  const it = slow({ left: async () => rows });
  await byNow(never());
  return it;
}

test('a row that cannot be read keeps the others, and is held with what could be read of it', async () => {
  for (const [bad, read] of [[{ since: 'yesterday' }, { since: null }], [{ taskId: 'LOCAL-1' }, { taskId: null }], [{ phase: 'some phase' }, { phase: null }]]) {
    const it = await after([LEFT, { ...OLD_2, ...bad }]);
    assert.deepEqual(it.engine.holds(), [{ ...LEFT, state: DOUBT }, { ...OLD_2, ...read, state: DOUBT }]);
    assert.deepEqual([it.notes, await it.begins(), await it.begins({ ...THIRD, folder: OTHER.folder }), await it.begins(THIRD)], [['left-unreadable'], no(DOUBT), no(DOUBT), 'pending']);
    assert.deepEqual([await it.engine.release(OTHER.folder, yes('old-2')), it.forgotten, it.held()], ['released', ['old-2'], ['old-1 may-still-run', 'r-1 running']], 'its program knows it by its name');
  }
  const more = await after([{ ...LEFT, more: 1 }]);
  assert.deepEqual([more.engine.holds(), more.notes], [[{ ...LEFT, state: DOUBT }], []], 'what it has beside is not needed');
});

test('a row without a name that can be read has one of the port, and only a person frees it', async () => {
  for (const runId of ['old 2', undefined, null, 7, '--print']) {
    const it = await after([{ ...OLD_2, runId }, LEFT]);
    assert.deepEqual([it.engine.holds()[0], it.held()[1]], [{ ...OLD_2, runId: 'left-1', state: DOUBT }, 'old-1 may-still-run']);
    assert.deepEqual([await it.engine.stop('left-1', 'now'), await it.engine.stop('left-1', 'after-this-phase'), it.asked()], ['not-known', 'not-known', []], 'the program could not know which one is meant');
    assert.deepEqual([await it.engine.release(OTHER.folder, yes('left-1')), it.forgotten, await it.begins(OTHER)], ['released', [], 'pending']);
  }
});

test('a row without a folder that can be read could be in any: nothing starts until a person frees it', async () => {
  const named = await after([{ ...OLD_2, folder: 'work' }, LEFT]);
  assert.deepEqual([named.held(), await named.begins(THIRD), await named.engine.release(ORDER.folder, yes('old-2'))], [['old-2 may-still-run', 'old-1 may-still-run'], no(DOUBT), 'other-run']);
  assert.deepEqual([await named.engine.release(null, yes('old-2')), await named.begins(THIRD), named.forgotten], ['released', 'pending', ['old-2']]);
  for (const row of [null, undefined, 'old-1', 7, [], {}]) {
    const it = await after([row]);
    assert.deepEqual([it.engine.holds(), it.notes], [[{ ...NOTHING_READ, runId: 'left-1', state: DOUBT }], ['left-unreadable']], JSON.stringify(row));
    assert.deepEqual([await it.begins(THIRD), await it.engine.release(null, yes('left-1')), await it.begins(THIRD)], [no(DOUBT), 'released', 'pending']);
  }
});

test('when nobody can say what is left, that is held too: it is asked again, and a person can free it', async () => {
  for (const [left, note] of [[broken, 'program-failed'], [never, 'program-late'], [async () => null, 'left-unreadable'], [async () => ({ 0: LEFT }), 'left-unreadable'], [async () => false, 'left-unreadable']]) {
    let asked = 0;
    const it = slow({ left: () => { asked += 1; return left(); } });
    await it.clock.advance(LONGEST_STOP_MS);
    assert.deepEqual([it.engine.holds(), it.notes], [[{ ...NOTHING_READ, runId: 'left-1', state: DOUBT }], [note]], String(left));
    for (const act of [() => it.engine.start(THIRD), () => it.engine.stop('left-1', 'now'), () => it.engine.stop('r-9', 'now')]) {
      const before = asked;
      const answer = act();
      await it.clock.advance(LONGEST_STOP_MS);
      assert.deepEqual([asked, it.held(), it.asked()], [before + 1, ['left-1 may-still-run'], []], 'one hold, however often it fails');
      assert.ok(['not-known', DOUBT].includes((await byNow(answer)).reason ?? await byNow(answer)));
    }
    const tried = asked;
    assert.deepEqual([await it.engine.release(null, yes('left-1')), it.held(), it.forgotten, await it.begins(THIRD), asked - tried], ['released', [], [], 'pending', 0], 'the person has said it');
    assert.equal(await it.engine.stop('r-9', 'now'), 'over');
  }
});

test('an answer that comes after a failed one takes its place', async () => {
  const twice = (second) => { const answers = [broken, async () => second]; return slow({ left: () => answers.shift()() }); };
  const it = twice([LEFT]);
  await byNow(never());
  assert.deepEqual([await it.begins(THIRD), it.held()], ['pending', ['old-1 may-still-run', 'r-1 running']]);
  const stopped = twice([]);
  await byNow(never());
  assert.deepEqual([await stopped.engine.stop('left-1', 'now'), stopped.held(), stopped.asked()], ['over', [], []]);
  const sameName = twice([{ runId: 'left-1' }]);
  await byNow(never());
  assert.deepEqual([await sameName.begins(THIRD), sameName.held()], [no(DOUBT), ['left-2 may-still-run']], 'a name of the port that the program uses too loses nothing');
});

test('a person who frees it while it is asked again is not answered by the hold coming back', async () => {
  const waiting = [];
  const it = slow({ left: () => new Promise((resolve, reject) => { waiting.push({ resolve, reject }); }) });
  await it.settled(() => byNow(never()).then(() => waiting[0].reject(new Error('x'))));
  await byNow(never());
  const start = it.engine.start(THIRD);
  await byNow(start);
  assert.deepEqual([waiting.length, await it.engine.release(null, yes('left-1'))], [2, 'released']);
  await it.settled(() => waiting[1].reject(new Error('x')));
  assert.deepEqual([await byNow(start), it.held()], ['pending', ['r-1 running']]);
  const found = [];
  const other = slow({ left: () => new Promise((resolve, reject) => { found.push({ resolve, reject }); }) });
  await other.settled(() => byNow(never()).then(() => found[0].reject(new Error('x'))));
  await byNow(never());
  const second = other.engine.start(ORDER);
  await byNow(second);
  await other.engine.release(null, yes('left-1'));
  await other.settled(() => found[1].resolve([LEFT]));
  assert.deepEqual([await byNow(second), other.held()], [no(DOUBT), ['old-1 may-still-run']], 'what the program then names is there');
});

test('all that is left is held in one change: who starts as soon as it is told meets every row', async () => {
  const thrower = { get folder() { throw new Error('x'); } };
  for (const [second, order, expected] of [[OLD_2, OTHER, no(DOUBT)], [{ ...OLD_2, runId: null }, OTHER, no(DOUBT)], [{ ...OLD_2, folder: null }, THIRD, no(DOUBT)], [null, THIRD, no(DOUBT)], [thrower, THIRD, no(DOUBT)], [OLD_2, THIRD, 'pending']]) {
    let asked = 0;
    const it = slow({ left: async () => { asked += 1; return [LEFT, second]; } });
    const [heard, answers] = [[], []];
    it.engine.subscribe(({ kind }) => {
      heard.push([kind, it.held().length]);
      if (heard.length === 1) answers.push(it.engine.start(order));
    });
    await byNow(never());
    await byNow(never());
    assert.deepEqual([await byNow(answers[0]), it.starts.length, asked], [expected, expected === 'pending' ? 1 : 0, 1]);
    assert.deepEqual(heard, [['holds-changed', 2], ...(expected === 'pending' ? [['holds-changed', 3]] : [])], 'told once for all the rows');
  }
  const answers = [broken, async () => [LEFT, OLD_2]];
  const later = slow({ left: () => answers.shift()() });
  await byNow(never());
  const heard = [];
  later.engine.subscribe(() => heard.push(later.held().join()));
  assert.deepEqual([await later.begins(OTHER), heard], [no(DOUBT), ['old-1 may-still-run,old-2 may-still-run']], 'and the hold for all that could be there goes in the same change');
});

test('a run id that comes twice never replaces a hold', async () => {
  const it = await after([LEFT, { ...OLD_2, runId: 'old-1' }, { ...LEFT }]);
  assert.deepEqual(it.engine.holds(), [{ ...LEFT, state: DOUBT }, { ...OLD_2, runId: 'left-1', state: DOUBT }], 'the other folder is held too, and the same row twice is one');
  assert.deepEqual([it.notes, await it.begins(OTHER)], [['run-id-repeated', 'run-id-repeated'], no(DOUBT)]);
  for (const other of [{ folder: OTHER.folder }, { taskId: OTHER.taskId }]) assert.deepEqual((await after([LEFT, { ...LEFT, ...other }])).held(), ['old-1 may-still-run', 'left-1 may-still-run'], 'another folder or another task is another program');
  const taken = await after([{ ...LEFT, runId: 'left-1' }, { ...OLD_2, runId: null }]);
  assert.deepEqual(taken.held(), ['left-1 may-still-run', 'left-2 may-still-run'], 'nor does a name of the port');
});

test('a start with a run id that was used, or that is none, is refused', async () => {
  const ids = ['r-1', 'r-1', 'old-1', 'r 2', undefined, 'r-1', 'r-2'];
  const it = await working({ left: async () => [LEFT].map((one) => ({ ...one, folder: '/Users/example/work/left', taskId: 'local:#LOCAL-9' })) }, { newId: () => ids.shift() });
  assert.deepEqual(it.answer, { state: 'started', runId: 'r-1' });
  const before = it.engine.holds();
  for (let i = 0; i < 4; i += 1) assert.deepEqual([await it.begins(OTHER), it.engine.holds(), it.starts.length], [no('failed'), before, 1]);
  assert.deepEqual(it.notes, Array.from({ length: 4 }, () => 'run-id-repeated'));
  await it.settled(() => it.say({ kind: 'run-ended', ended: 'finished' }));
  assert.deepEqual([await it.begins(), await it.begins()], [no('failed'), 'pending'], 'not after the first is over either');
  assert.ok(it.notes.every((name) => NOTES.includes(name)) && NOTES.includes('left-unreadable'));
});

/** What a listener hears: for a change of the holds what they are at that moment, else the kind of the event. */
function listening(it) {
  const heard = [];
  it.engine.subscribe(({ kind }) => heard.push(kind === 'holds-changed' ? it.held().join() : kind));
  return { ...it, heardNow: () => heard.splice(0) };
}

test('who listens hears when a hold appears, becomes doubtful or is freed, when no event says it', async () => {
  const it = listening(slow());
  const answer = it.engine.start(ORDER);
  await byNow(answer);
  assert.deepEqual(it.heardNow(), ['r-1 running']);
  await it.clock.advance(LONGEST_START_MS);
  assert.deepEqual(it.heardNow(), [], 'the stop was asked for, and it is still running');
  await it.clock.advance(LONGEST_STOP_MS);
  assert.deepEqual(it.heardNow(), ['r-1 may-still-run'], 'ten seconds after a late start');
  it.engine.stop('r-1', 'now');
  await it.clock.advance(LONGEST_STOP_MS);
  assert.deepEqual(it.heardNow(), [], 'nothing has changed');
  await it.settled(() => it.stops[1].resolve());
  assert.deepEqual(it.heardNow(), ['']);
  await it.begins();
  await it.settled(() => it.starts[1].resolve(no('signed-out')));
  assert.deepEqual(it.heardNow(), ['r-2 running', '']);
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  assert.deepEqual(it.heardNow(), ['r-1 running'], 'a late start that begins after its stop');
  await it.settled(() => it.starts[0].say({ kind: 'run-ended', ended: 'finished' }));
  assert.deepEqual(it.heardNow(), ['']);
  const left = listening(slow({ left: async () => [LEFT, OLD_2] }));
  await byNow(never());
  assert.deepEqual(left.heardNow().at(-1), 'old-1 may-still-run,old-2 may-still-run');
  await left.engine.release(ORDER.folder, yes('old-1'));
  assert.deepEqual(left.heardNow(), ['old-2 may-still-run']);
});

test('the end of a run says by itself that its folder is free', async () => {
  const ended = listening(await working());
  await ended.settled(() => ended.say({ kind: 'run-ended', ended: 'finished' }));
  assert.deepEqual([ended.heardNow(), ended.held()], [['phase-ended', 'run-ended'], []]);
  const released = listening(await working());
  released.engine.stop('r-1', 'now');
  await released.clock.advance(LONGEST_STOP_MS);
  await released.engine.release(ORDER.folder, yes('r-1'));
  assert.deepEqual(released.heardNow(), ['r-1 may-still-run', 'phase-ended', 'run-ended']);
  const looked = listening(await working({}, { delivered: never }));
  looked.engine.stop('r-1', 'now');
  await looked.clock.advance(LONGEST_STOP_MS);
  looked.say({ kind: 'phase-ended', status: 'completed' });
  await looked.settled(() => looked.say({ kind: 'run-ended', ended: 'finished' }));
  assert.deepEqual(looked.heardNow(), ['r-1 may-still-run', 'r-1 running'], 'its program is gone, and only its end is looked at');
});

test('that the holds have changed is no event of a run, and changes no room', async () => {
  const { isHoldsChanged, readEvent } = reading;
  const heard = [];
  const it = slow();
  it.engine.subscribe((one) => heard.push(one));
  await it.begins();
  assert.deepEqual(heard, [{ v: 1, kind: 'holds-changed', at: '2026-12-25T10:00:00Z' }]);
  assert.ok(Object.isFrozen(heard[0]) && isHoldsChanged(heard[0]));
  assert.equal(readEvent(heard[0]), null);
  for (const wrong of [null, {}, { ...heard[0], v: 2 }, { ...heard[0], at: 'now' }, { ...heard[0], folder: ORDER.folder }, { ...heard[0], kind: 'ready' }]) assert.equal(isHoldsChanged(wrong), false);
  const room = enter(emptyRoom(), { v: 1, runId: 'r-1', taskId: ORDER.taskId, seq: 1, at: '2026-12-25T10:00:00Z', kind: 'worker-started', worker: ANALYST });
  assert.equal(enter(room, heard[0]), room);
  assert.equal(room.workers[0].state, 'working');
});

test('who asks for the holds after a start of the app waits for what was left, once and ten seconds at most', async () => {
  const waiting = [];
  const it = slow({ left: () => new Promise((resolve) => { waiting.push(resolve); }) });
  const held = it.engine.heldNow();
  assert.deepEqual([await byNow(held), it.engine.holds()], ['pending', []]);
  await it.settled(() => waiting[0]([LEFT]));
  assert.deepEqual([await byNow(held), await byNow(it.engine.heldNow()), waiting.length], [[{ ...LEFT, state: DOUBT }], [{ ...LEFT, state: DOUBT }], 1]);
  const silent = slow({ left: never });
  const late = silent.engine.heldNow();
  assert.equal(await byNow(late), 'pending');
  await silent.clock.advance(LONGEST_STOP_MS);
  assert.deepEqual(await byNow(late), [{ ...NOTHING_READ, runId: 'left-1', state: DOUBT }]);
});
