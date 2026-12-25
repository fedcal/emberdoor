/** How a phase and a run end when the program is not tidy, or does not answer. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, LONGEST_START_MS, LONGEST_STOP_MS } from '../../src/core/engine/port.mjs';
import { emptyRoom, enter, seen } from '../../src/core/engine/room.mjs';
import { handClock, OPENING } from './clock.mjs';
import { ANALYST, ARCHITECT, HANDOFF, SILENCE, UNTIDY } from './runs.mjs';
import { ORDER } from './stand-in.mjs';
import { LONG, started } from './started.mjs';

const say = (kind, more = {}) => ({ after: 10, news: { kind, ...more } });
const DONE = say('phase-ended', { status: 'completed' });
const FAILED = say('phase-ended', { status: 'failed' });
const OVER = { ...say('run-ended', { ended: 'finished' }), meanwhile: true };
const SAT = say('worker-started', { worker: ANALYST });
const LEFT = say('worker-ended', { worker: ANALYST, status: 'completed' });
const BUSY = say('worker-busy', { worker: ANALYST, tool: 'Edit' });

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
  assert.deepEqual([it.now().phase, it.now().ended, it.notes.includes('branch-changed')], ['failed', 'finished', true]);
});

test('the room by itself reads no phase as completed when the events say otherwise', () => {
  const base = { v: 1, runId: 'r-1', taskId: ORDER.taskId, at: '2026-12-25T10:00:00Z' };
  const phaseAfter = (...news) => news.reduce((room, one, i) => enter(room, one === null ? null : { ...base, seq: one.seq ?? i + 1, ...one.news }), emptyRoom()).phase;
  assert.equal(phaseAfter(SAT, LEFT, DONE, OVER), 'completed');
  assert.equal(phaseAfter(SAT, LEFT, DONE, say('quiet')), 'completed');
  for (const wrong of [[SAT, DONE], [DONE, BUSY], [DONE, SAT, LEFT, DONE], [DONE, null], [DONE, { ...OVER, seq: 9 }]]) assert.equal(phaseAfter(...wrong), 'not-known', JSON.stringify(wrong));
  for (const wrong of [[FAILED, DONE], [DONE, FAILED], [FAILED, BUSY, DONE]]) assert.equal(phaseAfter(...wrong), 'failed');
});

/** Plays the untidy run and answers every hand that is up, whichever was raised first. */
async function untidy(run) {
  const it = await started({ run });
  let most = 0;
  for (let i = 0; i < 20; i += 1) {
    await it.clock.advance(20_000);
    const hands = it.now().questions;
    most = Math.max(most, hands.length);
    for (const { id, about } of hands.toReversed()) assert.equal(await it.engine.answer(id, about === 'permission' ? { allow: true } : { allow: false }), 'taken');
  }
  return { it, most };
}

test('an untidy run is followed to its end: workers in the background, several results, one that is resumed, two hands up', async () => {
  const { it, most } = await untidy(UNTIDY);
  assert.deepEqual([it.now().phase, it.now().ended, most, it.kinds().filter((kind) => kind === 'phase-ended').length], ['completed', 'finished', 2, 1]);
  assert.ok(it.now().workers.length >= 3 && it.now().workers.every(({ status }) => status === 'completed'));
  assert.ok(it.events.filter(({ kind, worker }) => kind === 'worker-started' && worker.id === ANALYST.id).length === 2, 'the same worker started twice');
});

test('an untidy run that is cut anywhere is completed only if everything was done', async () => {
  const ends = [];
  for (let length = 0; length < UNTIDY.length; length += 1) ends.push((await untidy([...UNTIDY.slice(0, length), OVER])).it.now().phase);
  assert.deepEqual([ends.at(-1), [...new Set(ends.slice(0, -1))]], ['completed', ['not-known']], ends.join());
});

/** An engine in front of a program made by hand. */
function withProgram(program, given = {}) {
  const [events, notes, clock] = [[], [], handClock()];
  let made = 0;
  const engine = createEngine({ program, clock, newId: () => { made += 1; return `r-${made}`; }, approved: async () => true, delivered: async () => true, branchNow: async () => 'c1', note: (name) => notes.push(name), ...given });
  engine.subscribe((one) => events.push(one));
  return { engine, clock, events, notes, room: () => seen(events.reduce(enter, emptyRoom()), clock.now()) };
}
const never = () => new Promise(() => {});
/** What a promise has answered by now, or 'pending'. */
const byNow = (promise) => Promise.race([promise, new Promise((resolve) => { setImmediate(resolve, 'pending'); })]);

test('a stop is answered within ten seconds: stopped only when the run is over, else not known', async () => {
  assert.ok(LONGEST_STOP_MS <= 10_000);
  for (const stop of [never, async () => {}, () => undefined]) {
    let tell;
    const it = withProgram({ start: async (given) => { tell = given.say; return { state: 'started' }; }, stop });
    await it.engine.start(ORDER);
    tell(SAT.news);
    const answer = it.engine.stop('r-1', 'now');
    await it.clock.advance(LONGEST_STOP_MS - 1);
    assert.equal(await byNow(answer), 'pending');
    await it.clock.advance(1);
    assert.equal(await byNow(answer), 'not-known');
    assert.deepEqual([it.notes, it.room().ended], [['program-late'], null]);
    const again = it.engine.stop('r-1', 'now');
    tell(OVER.news);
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
  const late = withProgram({ start: async () => ({ state: 'started' }), stop: never });
  await late.engine.start(ORDER);
  const answer = late.engine.stop('r-1', 'after-this-phase');
  await late.clock.advance(LONGEST_STOP_MS);
  assert.equal(await byNow(answer), 'not-known');
});

test('a start that never returns ends, frees the task, and what comes of it later is stopped', async () => {
  let [finish, tell] = [];
  const stopped = [];
  const starts = [({ say: given }) => { tell = given; return new Promise((resolve) => { finish = resolve; }); }, async () => ({ state: 'started' })];
  const it = withProgram({ start: (given) => starts.shift()(given), stop: async (...given) => { stopped.push(given); } });
  const answer = it.engine.start(ORDER);
  await it.clock.advance(LONGEST_START_MS - 1);
  assert.deepEqual([await byNow(answer), await it.engine.start(ORDER)], ['pending', { state: 'no', reason: 'running' }]);
  await it.clock.advance(1);
  assert.deepEqual([await byNow(answer), stopped, it.notes, it.clock.counts().live], [{ state: 'no', reason: 'failed' }, [['r-1', 'now']], ['program-late'], 0]);
  assert.deepEqual(await it.engine.start(ORDER), { state: 'started', runId: 'r-2' });
  finish({ state: 'started' });
  tell(SAT.news);
  await it.clock.advance(1);
  assert.deepEqual([stopped, it.events, it.notes.at(-1)], [[['r-1', 'now'], ['r-1', 'now']], [], 'news-too-late'], 'nothing of it is told');
});

test('no other question to a program waits for ever', async () => {
  let tell;
  const it = withProgram({ start: async (given) => { tell = given.say; return { state: 'started' }; }, answer: never, tell: never, check: never });
  await it.engine.start(ORDER);
  tell({ kind: 'question', worker: ARCHITECT, question: { id: 'q-1', about: 'permission' } });
  const answers = [it.engine.check('/p'), it.engine.tell('r-1', 'Go on'), it.engine.answer('q-1', { allow: true })];
  await it.clock.advance(LONG);
  const [check, told, said] = await Promise.all(answers.map(byNow));
  assert.deepEqual([check.program, told, said, it.room().questions], ['not-known', 'over', 'too-late', []]);
});

test('nothing is told after the end of a run, also when a listener ends it while a silence is told', async () => {
  let tell;
  const it = withProgram({ start: async (given) => { tell = given.say; return { state: 'started' }; }, stop: async () => {} });
  it.engine.subscribe(({ kind }) => { if (kind === 'quiet') tell(OVER.news); });
  await it.engine.start(ORDER);
  tell(SAT.news);
  tell({ kind: 'worker-started', worker: ARCHITECT });
  await it.clock.advance(1_000);
  for (let i = 0; i < 4; i += 1) { tell({ kind: 'ready' }); await it.clock.advance(20_000); }
  await it.clock.advance(LONG);
  assert.deepEqual(it.events.slice(-3).map(({ kind }) => kind), ['quiet', 'phase-ended', 'run-ended']);
  assert.equal(seen(it.events.reduce(enter, emptyRoom()), OPENING).ended, 'finished');
});
