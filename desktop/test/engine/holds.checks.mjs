/** Which task is held by which run, and what makes it free. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hold, HOLD_NEWS, HOLD_STATES, isHeld, moved, NO_HOLDS, stateOf } from '../../src/core/engine/holds.mjs';
import { LONGEST_START_MS } from '../../src/core/engine/port.mjs';
import { byNow, never, withProgram } from './by-hand.mjs';
import { ORDER } from './stand-in.mjs';

const no = (reason) => ({ state: 'no', reason });
const TASK = ORDER.taskId;
/** The state of one run after `news`, from its first moment. */
const after = (...news) => stateOf(news.reduce((holds, one) => moved(holds, 'r-1', one), hold(NO_HOLDS, { runId: 'r-1', taskId: TASK })), 'r-1');

test('what each news does to a run in each state is a table, and what is not in it changes nothing', () => {
  const ways = { starting: [], ended: ['gone'], late: ['late'], working: ['started'], leaving: ['failed'] };
  const table = {
    starting: { started: 'working', refused: 'free', failed: 'leaving', late: 'late', gone: 'ended' },
    ended: { started: 'working', refused: 'free', failed: 'free', late: 'free' },
    late: { started: 'leaving', refused: 'free', failed: 'leaving', gone: 'free' },
    working: { gone: 'free' },
    leaving: { stopped: 'free', gone: 'free' },
  };
  assert.deepEqual([HOLD_STATES.toSorted(), HOLD_NEWS.toSorted()], [[...Object.keys(ways), 'free'].toSorted(), ['failed', 'gone', 'late', 'refused', 'started', 'stopped']]);
  for (const [state, way] of Object.entries(ways)) for (const news of HOLD_NEWS) assert.equal(after(...way, news), table[state][news] ?? state, `${state}, ${news}`);
  for (const news of HOLD_NEWS) assert.equal(after('refused', news), 'free', 'a run that is over stays so');
  assert.throws(() => after('dance'), TypeError);
});

test('a task is held until its run is free, and one run says nothing of another', () => {
  const first = hold(NO_HOLDS, { runId: 'r-1', taskId: TASK });
  assert.deepEqual([isHeld(NO_HOLDS, TASK), isHeld(first, TASK), isHeld(first, 'local:#LOCAL-1')], [false, true, false]);
  const second = hold(moved(first, 'r-1', 'refused'), { runId: 'r-2', taskId: TASK });
  assert.deepEqual([stateOf(first, 'r-1'), second.length], ['starting', 1], 'the table before is as it was, and a free run is not kept');
  for (const news of HOLD_NEWS) assert.ok(isHeld(moved(second, 'r-1', news), TASK), 'what comes late of the first does not free the second');
});

/** An engine whose starts and stops settle when the test says so. */
function slow(given = {}) {
  const [starts, stops] = [[], []];
  const waits = (list) => (...what) => new Promise((resolve, reject) => { list.push({ what, resolve, reject }); });
  const it = withProgram({ start: waits(starts), stop: waits(stops), ...given });
  const settled = async (act) => { act(); await byNow(never()); };
  return { ...it, starts, stops, settled, again: () => byNow(it.engine.start(ORDER)) };
}
async function late() {
  const it = slow();
  const answer = it.engine.start(ORDER);
  await it.clock.advance(LONGEST_START_MS);
  assert.deepEqual([await byNow(answer), it.stops.length, it.clock.counts().live], [no('failed'), 1, 0]);
  return it;
}
const GONE = { kind: 'run-ended', ended: 'program-ended' };

test('a late start can still begin after its stop, so the task waits for both', async () => {
  const it = await late();
  await it.settled(() => it.stops[0].resolve());
  assert.deepEqual(await it.again(), no('running'), 'the stop found no process, and the start is still open');
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  assert.deepEqual([await it.again(), it.stops.map(({ what }) => what)], [no('running'), [['r-1', 'now'], ['r-1', 'now']]], 'it did begin: it is asked again to go');
  await it.settled(() => it.stops[1].reject(new Error('still there')));
  assert.deepEqual([await it.again(), it.notes.at(-1)], [no('running'), 'program-failed'], 'never two in one folder');
  await it.settled(() => it.say(GONE));
  assert.deepEqual([await it.again(), it.starts.length], ['pending', 2]);
});

test('the first stop does not free a start that answered in the meantime, and the second does', async () => {
  const it = await late();
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  await it.settled(() => it.stops[0].resolve());
  assert.deepEqual(await it.again(), no('running'));
  await it.settled(() => it.stops[1].resolve());
  assert.equal(await it.again(), 'pending');
});

test('a late start that did not begin frees the task: at once when it says no, after another stop when it fails', async () => {
  const refused = await late();
  await refused.settled(() => refused.starts[0].resolve(no('signed-out')));
  assert.deepEqual([await refused.again(), refused.stops.length], ['pending', 1]);
  const fails = await late();
  await fails.settled(() => fails.starts[0].reject(new Error('x')));
  assert.deepEqual([await fails.again(), fails.stops.length], [no('running'), 2]);
  await fails.settled(() => fails.stops[1].resolve());
  assert.equal(await fails.again(), 'pending');
});

test('a start that is refused before the program is asked holds nothing', async () => {
  const answers = [false, true];
  const approval = withProgram({}, { approved: async () => answers.shift() });
  assert.deepEqual([await approval.engine.start(ORDER), (await approval.engine.start(ORDER)).state], [no('not-approved'), 'started']);
  const states = ['', 'c1'];
  const branch = withProgram({}, { branchNow: async () => states.shift() });
  const order = { ...ORDER, phase: 'checks' };
  assert.deepEqual([await branch.engine.start(order), (await branch.engine.start(order)).state], [no('failed'), 'started']);
});

test('a program that said that it is gone before its start failed holds nothing', async () => {
  const stop = async () => { throw new Error('there is nothing to stop'); };
  for (const before of [0, 250]) {
    const it = slow({ stop });
    const answer = it.engine.start(ORDER);
    await byNow(answer);
    for (let i = 0; i < before; i += 1) it.say({ kind: 'ready' });
    it.say(GONE);
    assert.deepEqual(await it.again(), no('running'), 'its start is still open');
    await it.settled(() => it.starts[0].reject(new Error('x')));
    assert.deepEqual([await answer, await it.again(), it.events], [no('failed'), 'pending', []], `after ${before} news`);
  }
  const cut = slow({ stop });
  const answer = cut.engine.start(ORDER);
  await byNow(answer);
  cut.say({ kind: 'run-ended' });
  await cut.settled(() => cut.starts[0].reject(new Error('x')));
  assert.deepEqual([await answer, await cut.again()], [no('failed'), no('running')], 'an end that cannot be read is no end');
});

test('a start that never answers holds nothing once its program said that it is gone, and is stopped if it begins all the same', async () => {
  const it = slow();
  const answer = it.engine.start(ORDER);
  await byNow(answer);
  it.say(GONE);
  await it.clock.advance(LONGEST_START_MS);
  assert.deepEqual([await byNow(answer), it.stops.length, await it.again()], [no('failed'), 0, 'pending']);
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  assert.deepEqual([it.stops.map(({ what }) => what), await it.again()], [[['r-1', 'now']], no('running')]);
});
