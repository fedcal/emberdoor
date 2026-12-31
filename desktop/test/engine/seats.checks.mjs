/** What the tasks know of the engine: src/services/engine/runs.mjs. Run by test/unit/engine-release.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRuns } from '../../src/services/engine/runs.mjs';
import { emptyPlaces, enter, shownOf } from '../../src/core/engine/places.mjs';

const TASK = 'local:#LOCAL-t7kq4m';
const NOW = Date.parse('2026-12-25T10:00:00Z');
const WRITER = 'emberdoor-dev:spring-engineer';
const OTHER = 'emberdoor-dev:python-engineer';
const LAWYER = 'emberdoor-legal:privacy-engineer';
const added = (agent, change = 'added') => ({ agent, change });
const READER = 'emberdoor-workflow:code-reviewer';
/** What the program of the plugin answers about these changes, for a team in which the writer is by rule. */
const judged = (changes) => {
  const [off, brought] = [(change) => change === 'removed', (change) => change !== 'removed'].map((is) => changes.filter(({ change }) => is(change)).map(({ agent }) => agent));
  const joins = changes.some(({ change }) => change === 'stands-in') ? [READER] : [];
  return { team: [WRITER, ...joins, ...brought].filter((agent) => !off.includes(agent)), brought, off };
};

/** An engine that says what the test says, and a task whose facts the test sets. */
function setUp({ delivery = null, team = null } = {}) {
  const listeners = new Set();
  const records = new Set();
  let held = [];
  const now = { delivery, team, unread: [], task: { id: TASK, key: 'LOCAL-t7kq4m', source: { provider: 'local' }, fields: { state: { read: null }, assignees: { read: [] } } } };
  const notes = [];
  let asks = 0;
  const it = createRuns({
    engine: { holds: () => held, subscribe: (listener) => { listeners.add(listener); return () => {}; } },
    factsOf: async (id) => { it.runs.of(id); return now.task && { task: now.task, taskNow: 'sha256:x', delivery: now.delivery, mapped: null, analysis: null, approvals: null, me: null, run: it.runs.of(id), unread: now.unread }; },
    teamOf: async () => { asks += 1; if (now.team === 'unknown') throw new Error('not known'); return now.team && judged(now.team); },
    onRecord: (listener) => records.add(listener), now: () => NOW, note: (name) => notes.push(name),
  });
  const seats = [];
  const tasks = [];
  it.runs.seats((one) => seats.push(one));
  it.runs.watch((id) => tasks.push(id));
  const say = (event) => { for (const listener of listeners) listener(event); };
  return {
    ...it, seats, tasks, notes, say, asked: () => asks,
    hold(state = 'running', runId = 'r-1') { held = [{ folder: '/p', taskId: TASK, phase: 'code', runId, since: null, state }]; say({ v: 1, kind: 'holds-changed', at: '' }); },
    end() { held = []; say({ kind: 'phase-ended', runId: 'r-1', taskId: TASK }); say({ kind: 'run-ended', runId: 'r-1', taskId: TASK }); },
    async read() { it.runs.of(TASK); await it.settled(); },
    async set(more) { Object.assign(now, more); for (const record of records) record(TASK); await it.settled(); },
    told: () => { assert.deepEqual(notes, []); return seats.splice(0).map(({ kind, agent, because }) => [kind, agent, ...(because ? [because] : [])]); },
  };
}
const DONE = { state: 'delivered' };

test('an agent that a person brought in takes a seat once, and a team that nobody changed takes none', async () => {
  const it = setUp();
  await it.read();
  await it.set({});
  assert.deepEqual(it.told(), []);
  await it.set({ team: [added(LAWYER)] });
  assert.deepEqual(it.seats, [{ v: 1, kind: 'seat-taken', taskId: TASK, agent: LAWYER, at: '2026-12-25T10:00:00Z' }]);
  assert.equal(shownOf(enter(emptyPlaces(), it.seats[0])).desks.length, 1, 'the page takes it');
  it.told();
  await it.set({ team: [added(LAWYER)] });
  await it.set({ team: [added(LAWYER), added(LAWYER, 'stands-in')] });
  assert.deepEqual(it.told(), []);
  await it.set({ team: [added(WRITER, 'stands-in'), added(LAWYER)] });
  assert.deepEqual(it.told(), [['seat-taken', WRITER]]);
});

test('an agent that is taken off leaves once, comes back when that is taken back, and nothing is told of an unknown write', async () => {
  const it = setUp();
  await it.read();
  await it.set({ team: 'unknown' });
  assert.deepEqual(it.told(), []);
  await it.set({ team: [added(WRITER, 'removed')] });
  await it.set({ team: [added(WRITER, 'removed')] });
  assert.deepEqual(it.told(), [['seat-freed', WRITER, 'taken-off']]);
  await it.set({ team: 'unknown' });
  await it.set({ team: [] });
  assert.deepEqual(it.told(), [['seat-taken', WRITER]]);
});

test('an agent that was added, or stood in, leaves when its entry goes: the file has no other way to say it', async () => {
  const it = setUp();
  await it.read();
  await it.set({ team: [added(LAWYER), added(OTHER, 'stands-in')] });
  assert.deepEqual(it.told(), [['seat-taken', LAWYER], ['seat-taken', OTHER]]);
  await it.set({ team: 'unknown' });
  assert.deepEqual(it.told(), [], 'a file that nobody could read takes nobody away');
  await it.set({ team: [added(OTHER, 'stands-in')] });
  await it.set({ team: [added(OTHER, 'stands-in')] });
  assert.deepEqual(it.told(), [['seat-freed', LAWYER, 'taken-off']]);
  await it.set({ team: [] });
  assert.deepEqual(it.told(), [['seat-freed', OTHER, 'taken-off']], 'an empty choice is the team as proposed');
  await it.set({ team: [added(LAWYER)] });
  assert.deepEqual(it.told(), [['seat-taken', LAWYER]], 'and who comes back sits down again');
});

test('who is in the team by rule keeps the desk when it no longer stands in', async () => {
  const it = setUp({ team: [added(WRITER, 'stands-in')] });
  await it.read();
  await it.set({ team: [] });
  assert.deepEqual(it.told(), []);
});

test('the second reader that was taken off does not sit down when the last stand-in goes', async () => {
  const it = setUp({ team: [added(OTHER, 'stands-in')] });
  await it.read();
  await it.set({ team: [added(OTHER, 'stands-in'), added(READER, 'removed')] });
  assert.deepEqual(it.told(), [['seat-freed', READER, 'taken-off']]);
  await it.set({ team: [] });
  assert.deepEqual(it.told(), [['seat-freed', OTHER, 'taken-off']]);
});

test('the team of a task that is over is not asked for', async () => {
  const it = setUp({ delivery: DONE, team: [added(LAWYER)] });
  await it.read();
  assert.equal(it.asked(), 0);
});

test('a task that is done or cancelled frees everybody once, and one that stopped, or was not read, nobody', async () => {
  for (const state of ['delivered', 'cancelled']) {
    const it = setUp();
    await it.read();
    for (const other of [{ delivery: { state: 'blocked' } }, { delivery: { state: 'in_development' } }, { delivery: { state }, unread: ['delivery'] }, { delivery: null, unread: ['mapped'] }]) await it.set(other);
    assert.deepEqual(it.told(), []);
    await it.set({ delivery: { state }, unread: [], team: [added(LAWYER)] });
    await it.set({ team: [added(LAWYER, 'removed')] });
    assert.deepEqual(it.told(), [['seat-freed', null, 'task-ended']], state);
  }
});

test('what was so already when the app was opened is told to nobody', async () => {
  const it = setUp({ delivery: DONE, team: [added(LAWYER), added(WRITER, 'removed')] });
  await it.read();
  await it.set({});
  assert.deepEqual(it.told(), []);
  const late = setUp({ team: 'unknown' });
  await late.read();
  await late.set({ team: [added(LAWYER)] });
  assert.deepEqual(late.told(), [], 'nobody knows that it was not so before');
});

test('while a run holds the task nobody comes or goes, and after its end what is true then is told', async () => {
  const it = setUp();
  await it.read();
  it.hold();
  await it.set({ team: [added(LAWYER), added(WRITER, 'removed')] });
  await it.set({ team: [added(LAWYER)] });
  assert.deepEqual(it.told(), []);
  it.end();
  await it.settled();
  assert.deepEqual(it.told(), [['seat-taken', LAWYER]]);
  it.hold('may-still-run');
  await it.set({ delivery: DONE });
  assert.deepEqual(it.told(), []);
  it.end();
  await it.settled();
  assert.deepEqual([it.told(), it.notes], [[['seat-freed', null, 'task-ended']], []]);
});

test('the run of a task has its phase and what waits for the person, and whoever watches hears that it changed', () => {
  const it = setUp();
  assert.equal(it.runs.of(TASK), null);
  it.hold();
  assert.deepEqual([it.runs.of(TASK), it.tasks.splice(0)], [{ phase: 'code', waiting: 0 }, [TASK]]);
  it.say({ kind: 'question', runId: 'r-1', taskId: TASK, question: { id: 'q-1', about: 'permission' } });
  it.say({ kind: 'question', runId: 'r-1', taskId: TASK, question: { id: 'q-2', about: 'choice' } });
  it.say({ kind: 'worker-busy', runId: 'r-1', taskId: TASK });
  assert.deepEqual([it.runs.of(TASK).waiting, it.tasks.splice(0).length], [2, 2]);
  it.say({ kind: 'question-closed', runId: 'r-1', taskId: TASK, question: { id: 'q-1', about: 'permission' } });
  it.hold('may-still-run');
  assert.deepEqual(it.runs.of(TASK), { phase: 'code', waiting: 2 });
  it.end();
  assert.equal(it.runs.of(TASK), null);
  assert.ok(it.tasks.length > 0);
});
