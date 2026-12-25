/** A worker that starts again under the same id, and one that is not of the team. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readEvent } from '../../src/core/engine/events.mjs';
import { emptyRoom, enter, seen } from '../../src/core/engine/room.mjs';
import { withProgram } from './by-hand.mjs';
import { OPENING } from './clock.mjs';
import { ANALYST, ARCHITECT, HANDOFF, PERMISSION } from './runs.mjs';
import { ORDER } from './stand-in.mjs';

const of = (run, more = {}) => ({ id: ANALYST.id, run, ...more });
const busy = (run, tool = 'Edit') => ({ kind: 'worker-busy', worker: of(run), tool });
const left = (run, status = 'completed') => ({ kind: 'worker-ended', worker: of(run), status });
const starts = (run) => ({ kind: 'worker-started', worker: { ...ANALYST, run } });
const DONE = { kind: 'phase-ended', status: 'completed' };
const OVER = { kind: 'run-ended', ended: 'finished' };
const asks = (id, run) => [{ kind: 'question', worker: of(run), tool: 'Bash', question: { id, about: 'permission' } }, PERMISSION];

async function playing(...news) {
  const it = withProgram({ answer: async () => 'taken' });
  await it.engine.start(ORDER);
  for (const one of news) if (Array.isArray(one)) it.say(...one); else it.say(one);
  return it;
}
const person = (room) => room.workers.find(({ id }) => id === ANALYST.id);
const event = (seq, news) => ({ v: 1, runId: 'r-1', taskId: ORDER.taskId, seq, at: '2026-12-25T10:00:00Z', ...news });
const roomOf = (...news) => news.reduce((room, one, i) => enter(room, event(i + 1, one)), emptyRoom());

/** Everything that can be said of the first run of a worker who is in its second. */
const LATE = [busy(1), left(1), left(1, 'failed'), starts(1), { kind: 'waiting-for-service', worker: of(1) }, asks('q-8', 1), { kind: 'handoff', worker: of(1), handoff: { file: HANDOFF, valid: true } }];

test('an event of a worker says which run of it, from one', () => {
  for (const run of [undefined, null, 0, -1, 1.5, '1', NaN, Infinity, 2 ** 53]) assert.equal(readEvent(event(1, busy(run))), null, String(run));
  assert.equal(readEvent(event(1, { kind: 'worker-busy', worker: { id: 't-1' } })), null);
  assert.equal(readEvent(event(1, busy(7))).worker.run, 7);
});

test('news of an earlier run is told to nobody, leaves no gap and does not undo the end of the phase', async () => {
  for (const late of LATE) {
    const it = await playing(starts(1), left(1), starts(2), left(2), DONE);
    const told = it.events.length;
    if (Array.isArray(late)) it.say(...late); else it.say(late);
    assert.deepEqual([it.events.length, it.notes], [told, ['earlier-run']]);
    it.say(OVER);
    await it.clock.advance(1);
    assert.deepEqual([it.room().phase, it.room().cause, it.room().lost, person(it.room()).status], ['completed', null, 0, 'completed'], JSON.stringify(late));
  }
});

test('a late end of the first run does not end the second', async () => {
  const it = await playing(starts(1), starts(2), left(1), DONE, OVER);
  await it.clock.advance(1);
  assert.deepEqual([it.notes, it.room().phase, it.room().cause, person(it.room()).status], [['earlier-run'], 'not-known', 'work-not-over', null]);
});

test('the room by itself changes nothing for an earlier run, but its number was heard', () => {
  const base = [starts(1), left(1), starts(2), busy(2)];
  const room = roomOf(...base);
  for (const late of LATE) {
    const next = enter(room, event(5, Array.isArray(late) ? late[0] : late));
    assert.deepEqual(next, { ...room, seq: 5 }, JSON.stringify(late));
  }
  const over = roomOf(starts(1), starts(2), left(2), DONE);
  assert.equal(enter(over, event(5, left(1))).phase, 'completed');
  assert.equal(enter(over, event(5, busy(2))).phase, 'not-known', 'of the same run it does');
});

test('a higher run begins again, also when no start of it was heard', () => {
  const [ended, asked] = [roomOf(starts(1), left(1, 'failed')), roomOf(starts(1), asks('q-1', 1)[0])];
  for (const news of [starts(2), busy(2), { kind: 'waiting-for-service', worker: of(2) }, asks('q-2', 2)[0]]) {
    for (const before of [ended, asked]) {
      const room = enter(before, event(3, news));
      const now = person(room);
      assert.deepEqual([now.run, now.status, now.agent, room.workers.length], [2, null, ANALYST.agent, 1], news.kind);
      assert.ok(['working', 'waiting'].includes(now.state));
      assert.ok(!room.questions.some(({ id }) => id === 'q-1'), 'nobody waits for the answer of the first run');
    }
  }
  const quiet = enter(ended, event(3, { kind: 'quiet', worker: of(2) }));
  assert.deepEqual([person(quiet).run, person(quiet).state, person(quiet).status], [2, 'not-known', null]);
  assert.equal(person(enter(ended, event(3, { kind: 'worker-started', worker: { ...ANALYST, run: 2, agent: null } }))).agent, null, 'the name of the first run is not given to the second');
  assert.equal(person(enter(ended, event(3, left(3, 'completed')))).status, 'completed');
});

test('a silence is said of the run that is not heard', async () => {
  const it = await playing(starts(1), { kind: 'worker-started', worker: ARCHITECT });
  await it.clock.advance(50_000);
  it.say(busy(2));
  for (let i = 0; i < 3; i += 1) { it.say({ kind: 'worker-busy', worker: { id: ARCHITECT.id, run: 1 } }); await it.clock.advance(30_000); }
  assert.deepEqual(it.events.filter(({ kind }) => kind === 'quiet').map(({ worker }) => worker), [{ id: ANALYST.id, run: 2 }], 'sixty seconds from its second run, not from the first');
});

test('the end of a worker closes only the questions of its own run', async () => {
  const it = await playing(starts(1), asks('q-1', 1), starts(2), asks('q-2', 2), left(1));
  assert.deepEqual([await it.engine.question('q-1'), (await it.engine.question('q-2')).lines], [null, PERMISSION.lines]);
  assert.deepEqual(it.room().questions.map(({ id }) => id), ['q-2']);
  it.say(left(2));
  assert.deepEqual([await it.engine.question('q-2'), it.room().questions], [null, []]);
});

test('an agent that is not in the team of the order has no name', async () => {
  for (const agent of ['general-purpose', 'emberdoor-dev:spring-engineer-2', 'requirements-analyst', 'EMBERDOOR-PMO:requirements-analyst']) {
    const it = await playing({ kind: 'worker-started', worker: { ...ANALYST, agent } });
    assert.deepEqual([it.events[0].worker, person(it.room()).agent, it.notes], [{ ...ANALYST, agent: null }, null, ['agent-not-in-team']]);
    assert.doesNotMatch(JSON.stringify(it.events), new RegExp(`"${agent}"`));
  }
  for (const agent of [ANALYST.agent, null, undefined]) {
    const it = await playing({ kind: 'worker-started', worker: { id: 't-1', run: 1, ...(agent === undefined ? {} : { agent }) } });
    assert.deepEqual([it.notes, seen(it.room(), OPENING).workers[0].agent], [[], agent ?? null]);
  }
});
