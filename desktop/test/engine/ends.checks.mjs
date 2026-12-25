/** How a phase and a run end when the program is not tidy, or does not answer. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LONGEST_CHECK_MS, LONGEST_START_MS, LONGEST_STOP_MS, MOST_HELD } from '../../src/core/engine/port.mjs';
import { emptyRoom, enter } from '../../src/core/engine/room.mjs';
import { byNow, never, withProgram } from './by-hand.mjs';
import { ANALYST, ARCHITECT, HANDOFF, PERMISSION, SILENCE, UNTIDY, YES } from './runs.mjs';
import { ORDER } from './stand-in.mjs';
import { LONG, started } from './started.mjs';

const say = (kind, more = {}) => ({ after: 10, news: { kind, ...more } });
const DONE = say('phase-ended', { status: 'completed' });
const FAILED = say('phase-ended', { status: 'failed' });
const OVER = { ...say('run-ended', { ended: 'finished' }), meanwhile: true };
const SAT = say('worker-started', { worker: ANALYST });
const LEFT = say('worker-ended', { worker: ANALYST, status: 'completed' });
const BUSY = say('worker-busy', { worker: ANALYST, tool: 'Edit' });
const no = (reason) => ({ state: 'no', reason });

/** The phase as a page reads it after `run`, and the kinds that were told. */
async function endOf(run, given = {}, phase = 'code') {
  const it = await started({ run, ...given }, { ...ORDER, phase });
  await it.clock.advance(LONG);
  return { phase: it.now().phase, kinds: it.kinds(), notes: it.notes, it };
}

test('the end of a phase is told once, when the run is over, and right before it', async () => {
  const it = await started({ run: [SAT, LEFT, DONE, { ...OVER, after: 5_000 }] });
  await it.clock.advance(1_000);
  assert.deepEqual([it.kinds().includes('phase-ended'), it.now().phase], [false, null], 'the program can still go on');
  await it.clock.advance(LONG);
  assert.deepEqual([it.kinds().slice(-2), it.now().phase], [['phase-ended', 'run-ended'], 'completed']);
  for (const run of [[OVER], [SAT, OVER], [SAT, LEFT, OVER]]) assert.deepEqual([(await endOf(run)).kinds.slice(-2), (await endOf(run)).phase], [['phase-ended', 'run-ended'], 'not-known'], 'nobody said how it ended');
});

test('a phase is never completed when anything was said after its end, or somebody is still at work', async () => {
  const after = [
    say('ready'), SAT, BUSY, LEFT, say('waiting-for-service'), say('waiting-for-service', { worker: ANALYST }), say('handoff', { handoff: { file: HANDOFF, valid: true } }),
    say('question', { question: { id: 'q-1', about: 'choice' } }), say('dance'), say('phase-ended', { status: 'success' }), { after: 10, news: null },
  ];
  for (const one of after) assert.equal((await endOf([SAT, LEFT, DONE, one, OVER])).phase, 'not-known', JSON.stringify(one));
  for (const run of [[SAT, DONE, OVER], [BUSY, DONE, OVER], [SAT, LEFT, BUSY, DONE, OVER], [say('question', { question: { id: 'q-1', about: 'choice' } }), { ...DONE, meanwhile: true }, OVER]]) {
    assert.equal((await endOf(run)).phase, 'not-known', 'somebody is at work, or waits for an answer');
  }
  assert.equal((await endOf([SAT, DONE, BUSY, LEFT, DONE, OVER])).phase, 'completed', 'said again when everybody had ended');
  for (const ended of ['program-ended', 'limit', 'signed-out', 'no-network', 'plugins-missing', 'mode', 'refused']) assert.equal((await endOf([DONE, say('run-ended', { ended })])).phase, 'not-known', ended);
});

test('a phase in which any news was refused is never completed, whatever is said later', async () => {
  const spaced = { ...ARCHITECT, agent: 'solution architect' };
  const asked = say('question', { question: { id: 'q-1', about: 'permission' } });
  const refused = [say('phase-ended'), say('phase-ended', { status: 'failed', cause: 'blocked' }), say('worker-started', { worker: spaced }), say('quiet'), say('dance'), { after: 10, news: null }];
  for (const one of refused) {
    for (const run of [[one, SAT, LEFT, DONE, OVER], [SAT, one, LEFT, DONE, DONE, OVER]]) {
      const { it, notes } = await endOf(run);
      assert.deepEqual([it.now().phase, it.now().cause, notes], ['not-known', 'work-not-over', ['news-refused']], JSON.stringify(one));
    }
  }
  assert.equal((await endOf([say('phase-ended'), FAILED, DONE, OVER])).phase, 'failed', 'what is worse is still told');
  const twice = withProgram({ answer: async () => 'taken' });
  await twice.engine.start(ORDER);
  for (let i = 0; i < 2; i += 1) twice.say(asked.news, PERMISSION);
  await twice.engine.answer('q-1', { allow: true });
  for (const { news } of [DONE, OVER]) twice.say(news);
  await byNow(never());
  assert.deepEqual([twice.room().phase, twice.room().cause], ['not-known', 'work-not-over'], 'a second question that nobody saw');
});

test('once a phase has failed or was stopped, a later "completed" does not change it', async () => {
  assert.equal((await endOf([FAILED, DONE, OVER])).phase, 'failed');
  assert.equal((await endOf([DONE, FAILED, OVER])).phase, 'failed');
  assert.equal((await endOf([FAILED, SAT, LEFT, DONE, DONE, OVER])).phase, 'failed');
  for (const status of ['stopped', 'not-known']) assert.equal((await endOf([say('phase-ended', { status }), DONE, OVER])).phase, status);
});

test('a branch that changes between the end of the phase and the end of the run makes it fail', async () => {
  let branch = 'c1';
  const it = await started({ run: [SAT, DONE, BUSY, { ...OVER, after: 5_000 }], branchNow: async () => branch }, { ...ORDER, phase: 'checks' });
  await it.clock.advance(1_000);
  branch = 'c2';
  await it.clock.advance(LONG);
  assert.deepEqual([it.now().phase, it.now().cause, it.now().ended], ['failed', 'branch-changed', 'finished']);
});

test('the room by itself reads no phase as completed when the events say otherwise, and keeps the cause', () => {
  const base = { v: 1, runId: 'r-1', taskId: ORDER.taskId, at: '2026-12-25T10:00:00Z' };
  const failed = (cause) => say('phase-ended', { status: 'failed', cause });
  const after = (...news) => news.reduce((room, one, i) => enter(room, one === null ? null : { ...base, seq: one.seq ?? i + 1, ...one.news }), emptyRoom());
  assert.equal(after(SAT, LEFT, DONE, OVER).phase, 'completed');
  assert.equal(after(SAT, LEFT, DONE, say('quiet')).phase, 'completed');
  for (const wrong of [[SAT, DONE], [DONE, BUSY], [DONE, SAT, LEFT, DONE], [DONE, null], [DONE, { ...OVER, seq: 9 }]]) assert.equal(after(...wrong).phase, 'not-known', JSON.stringify(wrong));
  for (const wrong of [[failed('blocked'), DONE], [DONE, failed('blocked')], [failed('blocked'), BUSY, DONE], [failed('blocked'), say('phase-ended', { status: 'not-known', cause: 'not-told' })]]) assert.deepEqual([after(...wrong).phase, after(...wrong).cause], ['failed', 'blocked']);
  assert.deepEqual([emptyRoom().cause, after(failed('no-result'), OVER).cause, after(LEFT, DONE, OVER).cause], [null, 'no-result', null]);
});

/** Plays the untidy run and answers every hand that is up, whichever was raised first. */
async function untidy(run) {
  const it = await started({ run });
  let most = 0;
  for (let i = 0; i < 20; i += 1) {
    await it.clock.advance(20_000);
    const hands = it.now().questions;
    most = Math.max(most, hands.length);
    for (const { id, about } of hands.toReversed()) assert.equal(await it.engine.answer(id, YES[about]), 'taken');
  }
  return { it, most };
}

test('an untidy run is followed to its end: workers in the background, several results, one that is resumed, two hands up', async () => {
  const { it, most } = await untidy(UNTIDY);
  assert.deepEqual([it.now().phase, it.now().cause, it.now().ended, most, it.kinds().filter((kind) => kind === 'phase-ended').length], ['completed', null, 'finished', 2, 1]);
  assert.ok(it.now().workers.length >= 3 && it.now().workers.every(({ status }) => status === 'completed'));
  assert.deepEqual([it.notes, it.now().workers.map(({ id, run }) => [id, run])], [['earlier-run'], [['t-1', 2], ['t-2', 1], ['t-3', 1]]], 'the late end of the first run was told to nobody');
});

test('an untidy run that is cut anywhere is completed only if everything was done', async () => {
  const ends = [];
  for (let length = 0; length < UNTIDY.length; length += 1) ends.push((await untidy([...UNTIDY.slice(0, length), OVER])).it.now().phase);
  assert.deepEqual([ends.at(-1), [...new Set(ends.slice(0, -1))]], ['completed', ['not-known']], ends.join());
});

test('a stop is answered within ten seconds: stopped only when the run is over, else not known', async () => {
  assert.ok(LONGEST_STOP_MS <= 10_000);
  for (const stop of [never, async () => {}, () => undefined]) {
    const it = withProgram({ stop });
    await it.engine.start(ORDER);
    it.say(SAT.news);
    const answer = it.engine.stop('r-1', 'now');
    await it.clock.advance(LONGEST_STOP_MS - 1);
    assert.equal(await byNow(answer), 'pending');
    await it.clock.advance(1);
    assert.equal(await byNow(answer), 'not-known');
    assert.deepEqual([it.notes, it.room().ended, await it.engine.start(ORDER)], [['program-late'], null, no('running')]);
    const again = it.engine.stop('r-1', 'now');
    it.say(OVER.news);
    assert.equal(await again, 'stopped', 'the program is gone, whatever its answer to the stop');
    assert.equal(it.clock.counts().live, 0);
    assert.equal(await it.engine.stop('r-1', 'now'), 'over');
    assert.equal((await it.engine.start(ORDER)).state, 'started');
  }
});

test('a stop at the end of the phase says that it was asked, and one that fails says so', async () => {
  const it = await started({ run: SILENCE });
  assert.equal(await it.engine.stop('r-1', 'after-this-phase'), 'asked');
  assert.equal(await it.engine.stop('r-1', 'now'), 'stopped');
  const late = withProgram({ stop: never });
  await late.engine.start(ORDER);
  const answer = late.engine.stop('r-1', 'after-this-phase');
  await late.clock.advance(LONGEST_STOP_MS);
  assert.equal(await byNow(answer), 'not-known');
  const fails = withProgram({ stop: async () => { throw new Error('still there'); } });
  await fails.engine.start(ORDER);
  await assert.rejects(fails.engine.stop('r-1', 'now'), /still there/);
});

/** A start that is given up after ten minutes, with a stop that settles when the test says so. */
async function lateStart() {
  const [stops, starts] = [[], []];
  const it = withProgram({
    start: ({ say: tell }) => new Promise((resolve, reject) => { starts.push({ resolve, reject, tell }); }),
    stop: (...given) => new Promise((resolve, reject) => { stops.push({ given, resolve, reject }); }),
  });
  const answer = it.engine.start(ORDER);
  await it.clock.advance(LONGEST_START_MS - 1);
  assert.deepEqual([await byNow(answer), await it.engine.start(ORDER), stops], ['pending', no('running'), []]);
  await it.clock.advance(1);
  assert.deepEqual([await byNow(answer), stops.map(({ given }) => given), it.notes, it.clock.counts().live], [no('failed'), [['r-1', 'now']], ['program-late'], 0]);
  return { ...it, stops, starts, tries: async () => { await byNow(never()).catch(() => {}); return byNow(it.engine.start(ORDER)); } };
}

test('what comes of a late start is told to nobody, is stopped, and never frees the task of the next one', async () => {
  const it = await lateStart();
  const sayOfFirst = it.starts[0].tell;
  it.starts[0].resolve({ state: 'started' });
  await byNow(never());
  assert.deepEqual([it.stops.map(({ given }) => given), await it.tries()], [[['r-1', 'now'], ['r-1', 'now']], no('running')], 'it did start: it is asked again to go');
  sayOfFirst(SAT.news);
  assert.deepEqual([it.events, it.notes.at(-1)], [[], 'news-too-late']);
  it.stops[1].resolve();
  assert.equal(await it.tries(), 'pending');
  it.starts[1].resolve({ state: 'started' });
  await byNow(never());
  it.stops[0].resolve();
  sayOfFirst(OVER.news);
  assert.deepEqual(await it.tries(), no('running'), 'the second run goes on');
  it.say(SAT.news);
  assert.deepEqual([it.events.length, it.events[0].runId], [1, 'r-2']);
});

test('a late start whose stop fails holds the task until the program says that it is gone', async () => {
  const it = await lateStart();
  it.stops[0].reject(new Error('still there'));
  assert.deepEqual([await it.tries(), it.notes.at(-1)], [no('running'), 'program-failed']);
  it.say(OVER.news);
  assert.deepEqual([await it.tries(), it.events], ['pending', []]);
});

test('a start that fails, or whose answer cannot be read, frees the task when its stop has settled', async () => {
  for (const start of [async () => { throw new Error('x'); }, () => { throw new Error('x'); }, async () => undefined, async () => ({ state: 'begun' }), async () => ({ state: 'constructor' })]) {
    let settle;
    const it = withProgram({ start, stop: () => new Promise((resolve) => { settle = resolve; }) });
    assert.deepEqual([await it.engine.start(ORDER), await it.engine.start(ORDER)], [no('failed'), no('running')], String(start));
    settle();
    await byNow(never());
    assert.deepEqual([await it.engine.start(ORDER), it.clock.counts().live], [no('failed'), 0]);
  }
});

test('what is said before the start has answered is held, 200 news at most, and the end of the run is never lost', async () => {
  assert.equal(MOST_HELD, 200);
  const busy = { kind: 'worker-busy', worker: { id: ANALYST.id, run: 1 }, tool: 'Edit' };
  const early = async (...news) => {
    const it = withProgram({ start: async ({ say: tell }) => { for (const one of news) if (Array.isArray(one)) tell(...one); else tell(one); return { state: 'started' }; } });
    assert.equal((await it.engine.start(ORDER)).state, 'started');
    return it;
  };
  const fits = await early(...Array.from({ length: MOST_HELD }, () => busy));
  assert.deepEqual([fits.events.length, fits.notes, fits.room().lost], [200, [], 0]);
  const more = await early(...Array.from({ length: MOST_HELD + 50 }, () => busy));
  more.say(busy);
  assert.deepEqual([more.events.length, more.events.at(-1).seq, more.room().lost, more.notes.length], [201, 251, 50, 50], 'each one beyond leaves its number out');
  const over = await early(...Array.from({ length: MOST_HELD }, () => busy), LEFT.news, DONE.news, OVER.news, busy);
  await over.clock.advance(1);
  assert.deepEqual([over.kinds().slice(-2), over.room().phase, over.room().lost], [['phase-ended', 'run-ended'], 'not-known', 2]);
  assert.equal((await over.engine.start(ORDER)).state, 'started', 'the task is not held for ever');
  const asked = await early([{ kind: 'question', question: { id: 'q-1', about: 'permission' } }, PERMISSION]);
  assert.deepEqual(await asked.engine.question('q-1'), PERMISSION, 'with what it is about');
});

test('no question to a program or to the app waits for ever, and no timer stays', async () => {
  const it = withProgram({ answer: never, tell: never, check: never });
  await it.engine.start(ORDER);
  it.say({ kind: 'question', worker: ARCHITECT, question: { id: 'q-1', about: 'permission' } }, PERMISSION);
  const answers = [it.engine.check('/p'), it.engine.tell('r-1', 'Go on'), it.engine.answer('q-1', { allow: true })];
  await it.clock.advance(LONGEST_STOP_MS);
  assert.deepEqual([(await Promise.all(answers.slice(1).map(byNow))), it.room().questions], [['not-known', 'not-known'], []]);
  await it.clock.advance(LONGEST_CHECK_MS);
  assert.equal((await byNow(answers[0])).program, 'not-known');
  for (const [given, reason] of [[{ approved: never }, 'not-approved'], [{ branchNow: never }, 'failed']]) {
    const slow = withProgram({}, given);
    const answer = slow.engine.start({ ...ORDER, phase: 'checks' });
    await slow.clock.advance(LONGEST_CHECK_MS);
    assert.deepEqual([await byNow(answer), slow.clock.counts().live], [no(reason), 0]);
  }
  const result = withProgram({}, { delivered: never });
  await result.engine.start(ORDER);
  result.say(DONE.news);
  result.say(OVER.news);
  await result.clock.advance(LONGEST_CHECK_MS);
  assert.deepEqual([result.room().phase, result.room().cause, result.room().ended, result.clock.counts().live], ['not-known', 'could-not-check', 'finished', 0]);
});

test('from the last word of the program on, nothing more reaches it and nothing more is taken from it', async () => {
  const calls = [];
  let finish;
  const noted = (name) => async () => { calls.push(name); return 'taken'; };
  const it = withProgram({ answer: noted('answer'), tell: noted('tell'), stop: noted('stop') }, { delivered: () => new Promise((resolve) => { finish = resolve; }) });
  await it.engine.start(ORDER);
  it.say({ kind: 'question', worker: ANALYST, question: { id: 'q-1', about: 'permission' } }, PERMISSION);
  it.say({ kind: 'question-closed', question: { id: 'q-1', about: 'permission' } });
  for (const { news } of [LEFT, DONE, OVER]) it.say(news);
  await byNow(never());
  it.say(FAILED.news);
  assert.deepEqual([await it.engine.tell('r-1', 'Go on'), await it.engine.answer('q-1', { allow: true }), await it.engine.stop('r-1', 'now'), calls, it.room().phase], ['over', 'too-late', 'stopped', [], null]);
  finish('passed');
  await byNow(never());
  assert.deepEqual([it.room().phase, it.notes], ['completed', ['news-too-late']]);
});

test('nothing is told after the end of a run, also when a listener ends it while a silence is told', async () => {
  const it = withProgram();
  it.engine.subscribe(({ kind }) => { if (kind === 'quiet') it.say(OVER.news); });
  await it.engine.start(ORDER);
  it.say(SAT.news);
  it.say({ kind: 'worker-started', worker: ARCHITECT });
  await it.clock.advance(1_000);
  for (let i = 0; i < 4; i += 1) { it.say({ kind: 'ready' }); await it.clock.advance(20_000); }
  await it.clock.advance(LONG);
  assert.deepEqual([it.kinds().slice(-3), it.room().ended], [['quiet', 'phase-ended', 'run-ended'], 'finished']);
});
