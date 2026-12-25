/** One program in a folder (interface 3, 3.9): when it is held, until when, and the way out. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LONGEST_START_MS, LONGEST_STOP_MS } from '../../src/core/engine/port.mjs';
import { byNow, never, withProgram } from './by-hand.mjs';
import { OPENING } from './clock.mjs';
import { ANALYST, PERMISSION } from './runs.mjs';
import { ORDER } from './stand-in.mjs';

const DAY = 24 * 3_600_000;
const SINCE = '2026-12-25T10:00:00Z';
const no = (reason) => ({ state: 'no', reason });
const OTHER = { ...ORDER, taskId: 'local:#LOCAL-1', folder: '/Users/example/work/other' };
const GONE = { kind: 'run-ended', ended: 'program-ended' };
const BUSY = { kind: 'worker-busy', worker: { id: ANALYST.id, run: 1 }, tool: 'Edit' };
const yes = (runId) => ({ runId, by: 'example', at: '2026-12-25T11:00:00Z' });

/** An engine whose starts and stops settle when the test says so. */
function slow(program = {}, given = {}) {
  const [starts, stops, forgotten] = [[], [], []];
  const waits = (list, of) => (...what) => new Promise((resolve, reject) => { list.push({ ...of(...what), resolve, reject }); });
  const it = withProgram({ start: waits(starts, ({ runId, say }) => ({ runId, say })), stop: waits(stops, (runId, when) => ({ runId, when })), forget: async (runId) => { forgotten.push(runId); }, ...program }, given);
  return {
    ...it, starts, stops, forgotten,
    settled: async (act) => { act(); await byNow(never()); },
    begins: (order = ORDER) => byNow(it.engine.start(order)),
    held: () => it.engine.holds().map(({ runId, state }) => `${runId} ${state}`),
    asked: () => stops.map(({ runId }) => runId),
  };
}
/** One that has started. */
async function working(program, given) {
  const it = slow(program, given);
  const answer = it.engine.start(ORDER);
  await byNow(answer);
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  assert.deepEqual(await answer, { state: 'started', runId: 'r-1' });
  return it;
}
/** One whose start did not answer in ten minutes. */
async function late() {
  const it = slow();
  const answer = it.engine.start(ORDER);
  await it.clock.advance(LONGEST_START_MS - 1);
  assert.deepEqual([await byNow(answer), it.asked()], ['pending', []]);
  await it.clock.advance(1);
  assert.deepEqual([await byNow(answer), it.asked(), it.held()], [no('failed'), ['r-1'], ['r-1 running']]);
  return it;
}

test('a folder and a task are held by one run, whatever the other of the two is', async () => {
  const it = slow();
  assert.deepEqual([it.engine.holds(), await it.begins()], [[], 'pending']);
  assert.deepEqual(it.engine.holds(), [{ folder: ORDER.folder, taskId: ORDER.taskId, phase: 'code', runId: 'r-1', since: SINCE, state: 'running' }]);
  assert.ok(Object.isFrozen(it.engine.holds()) && Object.isFrozen(it.engine.holds()[0]));
  for (const second of [ORDER, { ...ORDER, taskId: OTHER.taskId }, { ...ORDER, folder: OTHER.folder }]) assert.deepEqual(await it.begins(second), no('running'), 'two tasks in one folder, or one task in two');
  assert.deepEqual([it.starts.length, await it.begins(OTHER), it.held()], [1, 'pending', ['r-1 running', 'r-2 running']], 'and nothing was asked of the program');
});

test('a readable no and the end of the run free it at once', async () => {
  const refused = slow();
  await refused.begins();
  await refused.settled(() => refused.starts[0].resolve(no('signed-out')));
  assert.deepEqual([refused.held(), refused.asked()], [[], []]);
  const ended = await working();
  await ended.settled(() => ended.say(GONE));
  assert.deepEqual([ended.held(), await ended.begins()], [[], 'pending']);
  const answers = [false, true];
  const approval = withProgram({}, { approved: async () => answers.shift() });
  assert.deepEqual([await approval.engine.start(ORDER), (await approval.engine.start(ORDER)).state], [no('not-approved'), 'started'], 'refused before the program was asked');
});

test('a start that failed holds the folder until its stop settles, and no time frees it', async () => {
  for (const act of [(one) => one.reject(new Error('x')), (one) => one.resolve(undefined), (one) => one.resolve({ state: 'begun' }), (one) => one.resolve({ state: 'constructor' })]) {
    const it = slow();
    const answer = it.engine.start(ORDER);
    await byNow(answer);
    await it.settled(() => act(it.starts[0]));
    assert.deepEqual([await answer, it.asked(), it.held(), await it.begins()], [no('failed'), ['r-1'], ['r-1 running'], no('running')], String(act));
    await it.clock.advance(LONGEST_STOP_MS - 1);
    assert.deepEqual(it.held(), ['r-1 running']);
    await it.clock.advance(1);
    assert.deepEqual([it.held(), await it.begins(), it.clock.counts().live], [['r-1 may-still-run'], no('may-still-run'), 0]);
    await it.clock.advance(DAY);
    assert.deepEqual([it.held(), it.engine.holds()[0].since, await it.begins(OTHER)], [['r-1 may-still-run'], SINCE, 'pending'], 'another folder is free');
    await it.settled(() => it.stops[0].resolve());
    assert.deepEqual([await it.begins(), it.starts.length], ['pending', 3]);
  }
});

test('a start that came late does too, and its program can say itself that it is gone', async () => {
  const stopped = await late();
  await stopped.settled(() => stopped.stops[0].resolve());
  assert.deepEqual([stopped.held(), await stopped.begins()], [[], 'pending']);
  const refused = await late();
  await refused.settled(() => refused.starts[0].resolve(no('failed')));
  assert.deepEqual(refused.held(), ['r-1 running'], 'it may be ending what it had launched');
  await refused.settled(() => refused.stops[0].reject(new Error('still there')));
  assert.deepEqual([refused.held(), refused.notes.at(-1)], [['r-1 may-still-run'], 'program-failed']);
  await refused.settled(() => refused.say(GONE));
  assert.deepEqual([refused.held(), refused.events], [[], []], 'it was never a run');
});

test('an end that was said before the start failed is read first', async () => {
  for (const before of [0, 250]) {
    const it = slow();
    const answer = it.engine.start(ORDER);
    await byNow(answer);
    for (let i = 0; i < before; i += 1) it.say({ kind: 'ready' });
    it.say(GONE);
    assert.deepEqual(it.held(), ['r-1 running'], 'its start is still open');
    await it.settled(() => it.starts[0].reject(new Error('x')));
    assert.deepEqual([await answer, it.held(), it.asked(), it.events], [no('failed'), [], [], []], `after ${before} news`);
  }
  const open = slow();
  await open.begins();
  open.say(GONE);
  await open.clock.advance(LONGEST_START_MS);
  assert.deepEqual([open.held(), open.asked()], [[], []], 'nor is there anything to stop when the start never answers');
  const cut = slow();
  await cut.begins();
  cut.say({ kind: 'run-ended' });
  await cut.settled(() => cut.starts[0].reject(new Error('x')));
  assert.deepEqual([cut.held(), cut.asked()], [['r-1 running'], ['r-1']], 'an end that cannot be read is no end');
});

test('a late start that begins after its stop is stopped again and holds the folder, beside the next run', async () => {
  const it = await late();
  await it.settled(() => it.stops[0].resolve());
  assert.equal(await it.begins(), 'pending');
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  assert.deepEqual([it.held(), it.asked()], [['r-2 running', 'r-1 running'], ['r-1', 'r-1']], 'two runs for one folder');
  await it.settled(() => it.starts[1].resolve({ state: 'started' }));
  it.starts[0].say(BUSY);
  assert.deepEqual([it.events, it.notes.at(-1)], [[], 'news-too-late'], 'what it says is told to nobody');
  await it.settled(() => it.starts[1].say(GONE));
  assert.deepEqual([it.held(), await it.begins()], [['r-1 running'], no('running')], 'the next start waits for both');
  await it.settled(() => it.stops[1].reject(new Error('still there')));
  await it.clock.advance(DAY);
  assert.deepEqual([it.held(), await it.begins()], [['r-1 may-still-run'], no('may-still-run')]);
  await it.settled(() => it.starts[0].say(GONE));
  assert.equal(await it.begins(), 'pending');
});

test('a stop that was asked before the late start began does not free it', async () => {
  const it = await late();
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  await it.settled(() => it.stops[0].resolve());
  assert.deepEqual([it.held(), it.asked()], [['r-1 running'], ['r-1', 'r-1']]);
  await it.settled(() => it.stops[1].resolve());
  assert.deepEqual(it.held(), []);
});

test('a stop that a person asks for and that fails leaves a doubt, and can be asked for again', async () => {
  const it = await working();
  const first = it.engine.stop('r-1', 'now');
  await byNow(first);
  await it.settled(() => { first.catch(() => {}); it.stops[0].reject(new Error('still there')); });
  await assert.rejects(first, /still there/);
  assert.deepEqual([it.held(), await it.begins()], [['r-1 may-still-run'], no('may-still-run')]);
  const second = it.engine.stop('r-1', 'now');
  await it.clock.advance(LONGEST_STOP_MS);
  assert.deepEqual([await byNow(second), it.held(), it.asked().length], ['not-known', ['r-1 may-still-run'], 2]);
  it.say(BUSY);
  await it.clock.advance(DAY);
  assert.deepEqual([it.kinds()[0], it.held()], ['worker-busy', ['r-1 may-still-run']], 'it is still heard, and no time frees it');
  await it.settled(() => it.stops[1].resolve());
  assert.deepEqual([it.held(), it.kinds().slice(-2), it.room().phase, it.room().ended], [[], ['phase-ended', 'run-ended'], 'stopped', 'stopped']);
});

test('a stop that settles ends the run, also when the program never says so', async () => {
  const it = await working();
  it.say(BUSY);
  const answer = it.engine.stop('r-1', 'now');
  await it.settled(() => byNow(never()).then(() => it.stops[0].resolve()));
  assert.equal(await answer, 'stopped');
  it.say(GONE);
  assert.deepEqual([it.kinds(), it.room().phase, it.room().ended, it.held()], [['worker-busy', 'phase-ended', 'run-ended'], 'stopped', 'stopped', []], 'and its end is told once');
  assert.equal(await it.engine.stop('r-1', 'now'), 'over');
  const states = ['c1', 'c2'];
  const changed = withProgram({}, { branchNow: async () => states.shift() });
  await changed.engine.start({ ...ORDER, phase: 'checks' });
  await changed.engine.stop('r-1', 'now');
  await byNow(never());
  assert.deepEqual([changed.room().phase, changed.room().cause], ['failed', 'branch-changed'], 'the branch is compared all the same');
});

test('a run whose stop was asked for never works, also when its start answers later', async () => {
  const it = slow();
  const answer = it.engine.start(ORDER);
  await byNow(answer);
  const stop = it.engine.stop('r-1', 'now');
  await byNow(stop);
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  assert.deepEqual([await answer, it.asked(), it.held()], [no('failed'), ['r-1', 'r-1'], ['r-1 running']]);
  await it.settled(() => { it.stops[0].resolve(); it.stops[1].resolve(); });
  assert.deepEqual([await stop, it.held(), it.events], ['not-known', [], []], 'the first was asked before it began');
  let approve;
  const early = slow({}, { approved: () => new Promise((resolve) => { approve = resolve; }) });
  const waiting = early.engine.start(ORDER);
  await byNow(waiting);
  const soon = early.engine.stop('r-1', 'now');
  await early.settled(() => byNow(never()).then(() => early.stops[0].resolve()));
  await early.settled(() => approve(true));
  assert.deepEqual([await soon, await waiting, early.starts.length, early.held()], ['stopped', no('failed'), 0, []], 'the program is not even asked');
});

test('a start that answers well after its stop has settled holds the folder again', async () => {
  const it = slow();
  const answer = it.engine.start(ORDER);
  await byNow(answer);
  const stop = it.engine.stop('r-1', 'now');
  await it.settled(() => byNow(never()).then(() => it.stops[0].resolve()));
  assert.deepEqual([await stop, it.held(), await byNow(answer)], ['stopped', [], 'pending']);
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  assert.deepEqual([await answer, it.asked(), it.held(), await it.begins()], [no('failed'), ['r-1', 'r-1'], ['r-1 running'], no('running')]);
  await it.settled(() => it.stops[1].resolve());
  assert.equal(await it.begins(), 'pending');
});

test('a stop that settles after the last word of the program ends nothing twice', async () => {
  const finish = [];
  const it = await working({}, { delivered: () => new Promise((resolve) => { finish.push(resolve); }) });
  const stop = it.engine.stop('r-1', 'now');
  await byNow(stop);
  it.say({ kind: 'phase-ended', status: 'completed' });
  await it.settled(() => it.say({ kind: 'run-ended', ended: 'finished' }));
  await it.settled(() => it.stops[0].resolve());
  await it.settled(() => finish.forEach((resolve) => resolve('passed')));
  assert.deepEqual([await stop, finish.length, it.kinds(), it.room().phase, it.room().ended], ['stopped', 1, ['phase-ended', 'run-ended'], 'completed', 'finished']);
});

const LEFT = Object.freeze({ folder: ORDER.folder, taskId: ORDER.taskId, phase: 'tests', runId: 'old-1', since: '2026-12-24T18:00:00Z' });

test('a program of an earlier start of the app holds its folder until a stop finds it gone', async () => {
  let asked = 0;
  const it = slow({ left: async () => { asked += 1; return [LEFT]; } });
  await byNow(never());
  assert.deepEqual([it.engine.holds(), asked], [[{ ...LEFT, state: 'may-still-run' }], 1], 'asked when the port is made');
  assert.deepEqual([await it.begins(), await it.begins(OTHER), it.starts.length, asked], [no('may-still-run'), 'pending', 1, 1]);
  assert.deepEqual([await it.engine.stop('old-1', 'after-this-phase'), it.asked()], ['not-known', []], 'nobody knows of a phase that it could end');
  const failed = it.engine.stop('old-1', 'now');
  await byNow(failed);
  await it.settled(() => { failed.catch(() => {}); it.stops[0].reject(new Error('it is there')); });
  await assert.rejects(failed, /it is there/);
  await it.clock.advance(DAY);
  assert.equal(it.held()[0], 'old-1 may-still-run');
  const again = it.engine.stop('old-1', 'now');
  await it.settled(() => byNow(never()).then(() => it.stops.at(-1).resolve()));
  assert.deepEqual([await again, await it.begins(), it.events], ['stopped', 'pending', []]);
});

test('nothing starts until it is known what an earlier start of the app has left', async () => {
  const answers = [async () => { throw new Error('x'); }, never, async () => null, async () => [{ ...LEFT, folder: 'work' }], async () => [LEFT, { ...LEFT, runId: 'old 2' }], async () => [{ ...LEFT, since: 'yesterday' }], async () => [{ ...LEFT, more: 1 }], async () => [LEFT]];
  let asked = 0;
  const it = slow({ left: () => { asked += 1; return answers[asked - 1](); } });
  await byNow(never());
  for (let tried = 1; tried < answers.length; tried += 1) {
    const answer = it.engine.start(OTHER);
    await it.clock.advance(LONGEST_STOP_MS);
    assert.equal(asked, tried + 1, 'asked again before every start');
    if (asked < answers.length) assert.deepEqual([await byNow(answer), it.engine.holds(), it.clock.counts().live], [no('failed'), [], 0]);
    else assert.deepEqual([await byNow(answer), it.starts.length, it.engine.holds().length], ['pending', 1, 2]);
  }
  const twice = slow({ left: () => new Promise((resolve) => { setImmediate(resolve, []); }) });
  assert.deepEqual((await Promise.all([twice.begins(), twice.begins()])).length, 2);
  await byNow(never());
  assert.equal(twice.starts.length, 1, 'two starts that waited for it are still one after the other');
  const unknown = slow({ left: never });
  const stop = unknown.engine.stop('old-1', 'now');
  await unknown.clock.advance(LONGEST_STOP_MS);
  assert.equal(await byNow(stop), 'not-known', 'nobody can say that there is nothing to stop');
});

test('a person frees a folder only of the run that was named, and only when it may still run', async () => {
  const it = await working();
  assert.deepEqual([await it.engine.release(OTHER.folder, yes('r-1')), await it.engine.release(ORDER.folder, yes('r-9')), await it.engine.release(ORDER.folder, yes('r-1'))], ['free', 'other-run', 'running']);
  it.say({ kind: 'question', worker: ANALYST, tool: 'Bash', question: { id: 'q-1', about: 'permission' } }, PERMISSION);
  it.engine.stop('r-1', 'now');
  await it.clock.advance(LONGEST_STOP_MS);
  for (const wrong of [undefined, null, {}, { runId: 'r-1' }, { ...yes('r-1'), by: ' ' }, { ...yes('r-1'), by: 7 }, { ...yes('r-1'), at: 'now' }, { ...yes('r 1') }, { ...yes('r-1'), always: true }]) await assert.rejects(it.engine.release(ORDER.folder, wrong), TypeError, JSON.stringify(wrong));
  assert.deepEqual([it.held(), it.forgotten, await it.engine.release(ORDER.folder, yes('r-9'))], [['r-1 may-still-run'], [], 'other-run']);
  assert.equal(await it.engine.release(ORDER.folder, yes('r-1')), 'released');
  assert.deepEqual([it.held(), it.forgotten, it.kinds().slice(-2), it.room().phase, it.room().cause, it.room().ended], [[], ['r-1'], ['phase-ended', 'run-ended'], 'not-known', 'cut-short', 'given-up']);
  const told = it.events.length;
  it.say(BUSY);
  it.say({ kind: 'phase-ended', status: 'completed' });
  await it.settled(() => it.say(GONE));
  await it.settled(() => it.stops[0].resolve());
  assert.deepEqual([it.events.length, await it.engine.question('q-1'), await it.engine.tell('r-1', 'x'), it.clock.counts().live], [told, null, 'over', 0], 'what its program still says is dropped');
  assert.deepEqual([await it.engine.release(ORDER.folder, yes('r-1')), await it.begins()], ['free', 'pending']);
});

test('a release of one of two runs leaves the other, and a program that cannot forget changes nothing', async () => {
  const it = await late();
  await it.settled(() => it.stops[0].resolve());
  await it.begins();
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  await it.clock.advance(LONGEST_STOP_MS);
  assert.deepEqual([it.held(), await it.begins()], [['r-2 running', 'r-1 may-still-run'], no('may-still-run')], 'the one that waits for a person is said');
  assert.deepEqual([await it.engine.release(ORDER.folder, yes('r-2')), await it.engine.release(ORDER.folder, yes('r-1')), it.held(), it.events], ['running', 'released', ['r-2 running'], []], 'nothing is told of what was never a run');
  for (const forget of [async () => { throw new Error('x'); }, () => { throw new Error('x'); }, never]) {
    const other = slow({ left: async () => [LEFT], forget });
    await byNow(never());
    assert.deepEqual([await byNow(other.engine.release(ORDER.folder, yes('old-1'))), other.held()], ['released', []]);
    await byNow(never());
    assert.deepEqual([other.notes, other.clock.counts().live], [forget === never ? [] : ['program-failed'], 0]);
  }
});

test('a run whose program said that it is gone is not released while its end is looked at', async () => {
  let finish;
  const it = await working({}, { delivered: () => new Promise((resolve) => { finish = resolve; }) });
  it.engine.stop('r-1', 'now');
  await it.clock.advance(LONGEST_STOP_MS);
  assert.deepEqual(it.held(), ['r-1 may-still-run']);
  it.say({ kind: 'phase-ended', status: 'completed' });
  await it.settled(() => it.say({ kind: 'run-ended', ended: 'finished' }));
  await it.settled(() => it.stops[0].reject(new Error('there is nothing to stop')));
  assert.deepEqual([it.held(), await it.engine.release(ORDER.folder, yes('r-1')), await it.begins()], [['r-1 running'], 'running', no('running')]);
  await it.settled(() => finish('passed'));
  assert.deepEqual([it.held(), it.room().phase, it.room().ended], [[], 'completed', 'finished']);
});

test('holds are told from the moment that a start is asked for', async () => {
  const it = slow({}, { approved: never });
  await it.begins();
  assert.deepEqual([it.held(), it.starts.length, Date.parse(it.engine.holds()[0].since)], [['r-1 running'], 0, OPENING]);
});
