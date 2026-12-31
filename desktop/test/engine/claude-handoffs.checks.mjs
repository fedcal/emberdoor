/**
 * Who delivered a document, from the messages of the program to the desk: src/computer/engine/claude/handoffs.mjs. A run of the
 * stand-in (runs.mjs) is said again by the program that stands for Claude Code, and the adapter has to tell the same news.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandoffs } from '../../src/computer/engine/claude/handoffs.mjs';
import { createWorkers } from '../../src/computer/engine/claude/workers.mjs';
import { emptyPlaces, enter, shownOf } from '../../src/core/engine/places.mjs';
import { createEngine } from '../../src/core/engine/port.mjs';
import { createBench, later, result, until } from './claude-bench.mjs';
import { ANALYSIS, ANALYST, ARCHITECT, TEAM, WRITES } from './runs.mjs';
import { ORDER, print } from './stand-in.mjs';

const nameOf = (number) => `.emberdoor/blackboard/tasks/PRE-70/000${number}.json`;
const RUN = 'r-1';
const row = (number, more = {}) => ({ file: nameOf(number), valid: true, readable: true, handoff: { run: RUN, producedBy: 'somebody-else' }, ...more });
const keptAs = (number) => `Wrote .emberdoor/blackboard/one/a.json (10 bytes, ~3 tokens).\nReturn to your caller ONLY this path.\nKept with task PRE-70 as ${nameOf(number)} of the main checkout, round 1.`;

const starts = ({ id, agent, parent }, more) => ({ type: 'system', subtype: 'task_started', task_id: id, task_type: 'local_agent', subagent_type: agent, is_backgrounded: true, ...(parent ? { parent_task_id: parent } : {}), ...more });
const ends = ({ id }, status = 'completed') => ({ type: 'system', subtype: 'task_notification', task_id: id, status });
const uses = (who, call, name = WRITES) => ({ type: 'assistant', ...(who ? { agent_id: who.id } : {}), message: { content: [{ type: 'tool_use', id: call, name, input: {} }] } });
const answered = (call, text, more) => ({ type: 'user', parent_tool_use_id: 'p1', message: { content: [{ type: 'tool_result', tool_use_id: call, content: [{ type: 'text', text }], ...more }] } });

/** The adapter's two listeners, as a run has them, over a reader that the test answers. */
async function listening() {
  const [said, looks] = [[], []];
  let isOpen = false;
  const workers = createWorkers({ say: (news) => said.push(news) });
  const watching = createHandoffs({ readerFor: () => async () => (isOpen ? new Promise((give) => { looks.push(give); }) : []), note: (name) => assert.fail(name) })
    .watch({ runId: RUN, order: ORDER, say: (news) => said.push(news), workerOf: workers.ofCall });
  await watching.ready;
  isOpen = true;
  return {
    watching,
    hear(...messages) { for (const message of messages) { workers.hear(message); watching.hear({ ...message }); } },
    /** The reader answers the look that waits. */
    async finds(...rows) { await until(() => looks.length > 0); looks.shift()(rows); await later(5); },
    told: () => said.filter(({ kind }) => kind === 'handoff').map(({ handoff, worker }) => [handoff.file, worker ? `${worker.id}/${worker.run}` : null]),
  };
}

test('the worker whose call was answered is named, and never the one that the document names', async () => {
  const it = await listening();
  it.hear(starts(ANALYST), uses(ANALYST, 'c1'), answered('c1', keptAs(1)));
  await it.finds(row(1));
  assert.deepEqual(it.told(), [[nameOf(1), 't-1/1']]);
});

test('two that write at the same time each get their own document, in whatever order it is read', async () => {
  const it = await listening();
  it.hear(starts(ANALYST), starts(ARCHITECT), uses(ANALYST, 'c1'), uses(ARCHITECT, 'c2'), answered('c2', keptAs(1)));
  // Both files are there, and one answer is on its way: whose the second is, is not known yet.
  await it.finds(row(1), row(2));
  assert.deepEqual(it.told(), [[nameOf(1), 't-2/1']]);
  it.hear(answered('c1', keptAs(2)));
  await it.finds(row(1), row(2));
  assert.deepEqual(it.told(), [[nameOf(1), 't-2/1'], [nameOf(2), 't-1/1']]);
});

test('without a sure name the document is told all the same, and names nobody', async () => {
  const cases = {
    'the conversation itself wrote it': [uses(null, 'c1'), answered('c1', keptAs(1))],
    'the answer names no document': [uses(ANALYST, 'c1'), answered('c1', 'Done.')],
    'the answer names another one': [uses(ANALYST, 'c1'), answered('c1', keptAs(7))],
    'the words are in the middle of a line': [uses(ANALYST, 'c1'), answered('c1', `He said: ${keptAs(1).split('\n').at(-1)}`)],
    'the answer is a refusal, which repeats what the agent wrote': [uses(ANALYST, 'c1'), answered('c1', keptAs(1), { is_error: true })],
    'two answers name the same': [uses(ANALYST, 'c1'), uses(ARCHITECT, 'c2'), answered('c1', keptAs(1)), answered('c2', keptAs(1))],
    'its worker has begun again, and news of its earlier run counts as nothing': [uses(ANALYST, 'c1'), starts(ANALYST), answered('c1', keptAs(1))],
  };
  for (const [name, messages] of Object.entries(cases)) {
    const it = await listening();
    it.hear(starts(ANALYST), starts(ARCHITECT), ...messages);
    await it.finds(row(1));
    assert.deepEqual(it.told(), [[nameOf(1), null]], name);
  }
});

test('a call that nobody answers keeps no document back beyond the end of the phase', async () => {
  const it = await listening();
  it.hear(starts(ANALYST), uses(ANALYST, 'c1'), uses(null, 'c2'), answered('c2', 'Rejected.'));
  await it.finds(row(1));
  assert.deepEqual(it.told(), []);
  const last = it.watching.look(true);
  await it.finds(row(1));
  await last;
  assert.deepEqual(it.told(), [[nameOf(1), null]]);
});

/** The messages of Claude Code that mean the news of one step of a run. A document is written, and its answer names it. */
function messagesOf({ kind, worker, tool, status, handoff }, i) {
  if (kind === 'worker-started') return [{ say: starts(worker) }];
  if (kind === 'worker-busy') return [{ say: uses(worker, `call-${i}`, tool) }, ...(tool === WRITES ? [{ say: answered(`call-${i}`, keptAs(1)) }] : [])];
  if (kind === 'worker-ended') return [{ say: ends(worker, status) }];
  if (kind === 'waiting-for-service') return [{ say: { type: 'system', subtype: 'api_retry' } }];
  if (kind === 'handoff') return [{ wait: 600, file: handoff.file }];
  if (kind === 'phase-ended') return [result()];
  return kind === 'run-ended' ? [{ leave: true }] : [];
}

/** A run of the adapter under the port, from its start to its last event. `ready(bench)` is given the bench before the start. */
async function runWith(t, given, ready = () => {}) {
  const events = [];
  const bench = await createBench(t, given);
  ready(bench, events);
  const engine = createEngine({
    program: bench.program, clock: { now: Date.now, after: (ms, act) => { const timer = setTimeout(act, ms); return () => clearTimeout(timer); } }, newId: () => bench.runId, print,
    approved: async () => true, resultsNow: async () => 'none', delivered: async () => 'passed', branchNow: async () => 'one', note: () => {},
  });
  engine.subscribe((event) => { if (event.kind !== 'holds-changed') events.push(event); });
  assert.equal((await engine.start({ ...ORDER, team: TEAM, folder: bench.folder })).state, 'started');
  await until(() => events.at(-1)?.kind === 'run-ended');
  return { events };
}

test('the stand-in tells exactly what the adapter tells, and at the desk its worker has delivered', async (t) => {
  const work = ANALYSIS.flatMap(({ news }, i) => messagesOf(news, i)).map(({ file: _file, ...step }) => step);
  let [bench, heard] = [null, []];
  // As the program of the plugin: it needs a moment, and in that time the worker ends.
  const hasEnded = () => heard.some(({ kind }) => kind === 'worker-ended');
  let isFirst = true;
  const readerFor = () => async () => { if (isFirst) { isFirst = false; return []; } await until(hasEnded); return [row(1, { handoff: { run: bench.runId } })]; };
  const { events } = await runWith(t, { work, handoffs: createHandoffs({ readerFor, note: (name) => assert.fail(name) }) }, (...given) => { [bench, heard] = given; });
  const told = events.map(({ v: _v, runId: _runId, taskId: _taskId, seq: _seq, at: _at, ...news }) => news);
  assert.deepEqual(told, ANALYSIS.map(({ news }) => news));
  const { desks } = shownOf(events.reduce(enter, emptyPlaces()));
  assert.deepEqual(desks.map(({ agent, state, document }) => [agent, state, document]), [[ANALYST.agent, 'delivered', nameOf(1)], [ARCHITECT.agent, 'ended', null]]);
});

/** As `listening`, over a reader that answers what `next()` gives: rows, or an error. The first look is that of the start. */
async function reading(next) {
  const workers = createWorkers({ say: () => {} });
  const watching = createHandoffs({ readerFor: () => next, note: () => {} }).watch({ runId: RUN, order: ORDER, say: () => {}, workerOf: workers.ofCall });
  await watching.ready;
  return { watching, hear(...messages) { for (const message of messages) { workers.hear(message); watching.hear(message); } } };
}
const WRITTEN = [starts(ANALYST), uses(ANALYST, 'c1'), answered('c1', keptAs(1))];

test('the end says when a document was named and never read, or when the last look failed', async () => {
  const failed = () => { throw new Error('no answer'); };
  const cases = {
    'all was read': [[], async () => [row(1)], WRITTEN, false],
    'nothing was written': [[], async () => [], [starts(ANALYST)], false],
    'the reader fails until the end': [[], failed, WRITTEN, true],
    'the reader fails and no call was heard': [[], failed, [starts(ANALYST)], true],
    'the answer names a document that is not there': [[], async () => [], WRITTEN, true],
    'the document that was named is of another run': [[], async () => [row(1, { handoff: { run: 'r-0' } })], WRITTEN, true],
    'nobody knows what was there before': [null, async () => [row(1)], WRITTEN, true],
  };
  for (const [name, [before, then, messages, isUnread]] of Object.entries(cases)) {
    let isFirst = true;
    const it = await reading(async () => { if (!isFirst) return then(); isFirst = false; if (before === null) failed(); return before; });
    it.hear(...messages);
    await later(5);
    await it.watching.close(false);
    assert.equal(it.watching.isUnread(), isUnread, name);
  }
});

test('a look that failed once and then answers leaves no doubt', async () => {
  const answers = [[], new Error('no answer'), [row(1)]];
  const it = await reading(async () => { const one = answers.shift(); if (one instanceof Error) throw one; return one; });
  it.hear(...WRITTEN);
  await later(5);
  await it.watching.close(false);
  assert.equal(it.watching.isUnread(), false);
});

test('a person who stops the run while a document is read, or while a call has no answer, leaves the doubt', async () => {
  const slow = () => { let isFirst = true; return async () => { if (isFirst) { isFirst = false; return []; } return new Promise(() => {}); }; };
  for (const [name, messages, isUnread] of [['while it is read', WRITTEN, true], ['a call without an answer', WRITTEN.slice(0, 2), true], ['nothing was written', WRITTEN.slice(0, 1), false]]) {
    const it = await reading(slow());
    it.hear(...messages);
    await it.watching.close(true);
    assert.equal(it.watching.isUnread(), isUnread, name);
  }
});

test('the end of a run whose documents could not be read says it, and its desks do not say that there is none', async (t) => {
  let isFirst = true;
  const readerFor = () => async () => { if (isFirst) { isFirst = false; return []; } throw new Error('no answer'); };
  const work = ANALYSIS.flatMap(({ news }, i) => messagesOf(news, i)).map(({ file: _file, ...step }) => step);
  const { events } = await runWith(t, { work, handoffs: createHandoffs({ readerFor, note: () => {} }) });
  assert.deepEqual([events.at(-1).kind, events.at(-1).unread], ['run-ended', true]);
  const { desks } = shownOf(events.reduce(enter, emptyPlaces()));
  assert.deepEqual(desks.map(({ state, document, unread }) => [state, document, unread]), [['ended', null, true], ['ended', null, true]]);
});
