/** Who is at work, out of the messages of the program: src/computer/engine/claude/workers.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorkers } from '../../src/computer/engine/claude/workers.mjs';
import { readNews } from '../../src/core/engine/events.mjs';
import { createEngine } from '../../src/core/engine/port.mjs';
import { createBench, result } from './claude-bench.mjs';
import { ORDER, print } from './stand-in.mjs';

const task = (subtype, id, more) => ({ type: 'system', subtype, task_id: id, ...more });
const begins = (id, more) => task('task_started', id, { task_type: 'local_agent', subagent_type: 'emberdoor-dev:spring-engineer', description: 'emberdoor-dev:other', is_backgrounded: true, ...more });
const ends = (id, more) => task('task_notification', id, { status: 'completed', summary: 'failed', output_file: '/x', ...more });
const uses = (id, name, call = 'c1') => ({ type: 'assistant', agent_id: id, parent_tool_use_id: 'p1', message: { content: [{ type: 'text', text: 'Bash' }, { type: 'tool_use', id: call, name, input: { command: 'secret' } }] } });

/** What is said of `messages`, each of which the port would take. */
function heard(messages, { step = 10_000 } = {}) {
  const said = [];
  let time = 0;
  const workers = createWorkers({ say: (news) => { assert.notEqual(readNews(news), null, JSON.stringify(news)); said.push(news); }, now: () => { time += step; return time; } });
  messages.forEach(workers.hear);
  return { said, workers, short: said.map(({ kind, worker, tool, status }) => [kind.replace('worker-', ''), ...(worker ? [`${worker.id}/${worker.run}`] : []), ...(tool ?? status ? [tool ?? status] : [])]) };
}

test('an agent starts, uses tools and ends, under the names that the program has fields for', () => {
  const { said } = heard([begins('a1'), begins('a2', { subagent_type: 'general purpose', parent_task_id: 'a1' }), uses('a1', 'Bash'), ends('a1')]);
  const worker = { id: 'a1', run: 1, agent: 'emberdoor-dev:spring-engineer', parent: null };
  assert.deepEqual(said, [
    { kind: 'worker-started', worker }, { kind: 'worker-started', worker: { id: 'a2', run: 1, agent: null, parent: 'a1' } },
    { kind: 'worker-busy', worker, tool: 'Bash' }, { kind: 'worker-ended', worker, status: 'completed' },
  ]);
  assert.doesNotMatch(JSON.stringify(said), /secret|other|general/);
});

test('commands, watches, calls behind the conversation and what the program runs for itself are no workers', () => {
  const none = [begins('b', { task_type: 'local_bash' }), begins('m', { task_type: 'mcp_task' }), begins('s', { ambient: true }), begins('d', { task_type: undefined, subagent_type: undefined }), begins('not a name'), begins(7)];
  const { said } = heard([...none, ...['b', 'm', 's', 'd', 'not a name', 7].flatMap((id) => [task('task_progress', id, { last_tool_name: 'Bash' }), uses(id, 'Bash'), ends(id)])]);
  assert.deepEqual(said, []);
});

test('a tool whose name is too long, or is no name, is left out, and the worker is still heard', () => {
  assert.deepEqual(heard([begins('a1'), uses('a1', 'x'.repeat(101)), uses('a1', 'rm -rf /'), uses('a1', 'y'.repeat(100))]).short, [['started', 'a1/1'], ['busy', 'a1/1'], ['busy', 'a1/1'], ['busy', 'a1/1', 'y'.repeat(100)]]);
});

test('the second run of a worker is told from the first, also when the end of the first comes late', () => {
  const one = '0mubbs7i8-6f0c2d41';
  const two = '0mubc18m1-b7719e05';
  assert.deepEqual(heard([begins('a1', { run_id: one }), begins('a1', { run_id: two }), ends('a1', { run_id: one }), uses('a1', 'Read'), ends('a1', { run_id: two }), ends('a1', { run_id: two })]).short, [
    ['started', 'a1/1'], ['started', 'a1/2'], ['ended', 'a1/1', 'completed'], ['busy', 'a1/2', 'Read'], ['ended', 'a1/2', 'completed'],
  ]);
  // The start of the second was not heard: its first message is one. One from before the first that was heard is nothing.
  assert.deepEqual(heard([begins('a1', { run_id: one }), task('task_progress', 'a1', { run_id: two, last_tool_name: 'Read' }), ends('a1', { run_id: '0a' })]).short, [['started', 'a1/1'], ['started', 'a1/2'], ['busy', 'a1/2', 'Read']]);
  // Without a name for the run nobody knows which one has ended.
  assert.deepEqual(heard([begins('a1'), ends('a1'), begins('a1'), ends('a1')]).short, [['started', 'a1/1'], ['ended', 'a1/1', 'completed'], ['started', 'a1/2'], ['ended', 'a1/2', 'not-known']]);
});

test('an agent for which the conversation waits ends with the answer to its call, once', () => {
  const answer = (call, more, tool) => ({ type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: call, ...more }] }, tool_use_result: tool });
  const front = (id, call) => begins(id, { tool_use_id: call, is_backgrounded: false });
  assert.deepEqual(heard([front('a1', 't1'), front('a2', 't2'), front('a3', 't3'), begins('a4', { tool_use_id: 't4' }), answer('t1', {}, { status: 'completed' }), ends('a1'), answer('t2', { is_error: true }), answer('t3', {}, { status: 'async_launched' }), answer('t4', {}, { status: 'async_launched' })]).short.slice(4), [['ended', 'a1/1', 'completed'], ['ended', 'a2/1', 'failed']]);
  assert.deepEqual(heard([front('a1', 't1'), task('task_updated', 'a1', { patch: { is_backgrounded: true } }), answer('t1', {}), task('task_updated', 'a1', { patch: { status: 'killed' } })]).short, [['started', 'a1/1'], ['ended', 'a1/1', 'stopped']]);
});

test('a worker that says much is not told for each word, and waiting for the service is told', () => {
  assert.deepEqual(heard([begins('a1'), uses('a1', 'Read'), uses('a1', 'Read'), uses('a1', 'Read'), uses('a1', 'Edit')], { step: 10 }).short, [['started', 'a1/1'], ['busy', 'a1/1', 'Read'], ['busy', 'a1/1', 'Edit']]);
  const retry = { type: 'tool_progress', tool_name: 'Agent', subagent_retry: { agent_id: 'a1', attempt: 1 } };
  assert.deepEqual(heard([{ type: 'system', subtype: 'api_retry' }, retry, begins('a1'), retry]).short, [['waiting-for-service'], ['started', 'a1/1'], ['waiting-for-service', 'a1/1']]);
});

test('a call is known by who made it', () => {
  const { workers } = heard([begins('a1'), uses('a1', 'Bash', 'c7'), { ...uses(undefined, 'Bash', 'c8'), parent_tool_use_id: null }]);
  assert.deepEqual([workers.ofCall('c7')?.id, workers.ofCall('c8'), workers.ofCall('c9'), workers.ofCall(undefined)], ['a1', null, null, null]);
});

test('through the port: a late end does not end the second run, and the phase ends well', async (t) => {
  const say = (line) => ({ say: line });
  const bench = await createBench(t, { work: [
    say(begins('a1', { run_id: '01' })), say(ends('a1', { run_id: '01' })), say(begins('a1', { run_id: '02' })), say(ends('a1', { run_id: '01' })), result(), say(uses('a1', 'Read')), say(ends('a1', { run_id: '02' })), result(), { leave: true },
  ] });
  const events = [];
  const notes = [];
  const engine = createEngine({
    program: bench.program, clock: { now: Date.now, after: (ms, act) => { const timer = setTimeout(act, ms); return () => clearTimeout(timer); } }, newId: () => bench.runId, print,
    approved: async () => true, resultsNow: async () => 'none', delivered: async () => 'passed', branchNow: async () => 'one', note: (name) => notes.push(name),
  });
  const over = new Promise((resolve) => { engine.subscribe((event) => { if (event.kind !== 'holds-changed') events.push(event); if (event.kind === 'run-ended') resolve(); }); });
  assert.deepEqual(await engine.start({ ...ORDER, folder: bench.folder }), { state: 'started', runId: bench.runId });
  await over;
  assert.deepEqual(events.map(({ kind, worker, status, cause, ended }) => [kind, worker?.run ?? status ?? ended, ...(cause ? [cause] : [])]), [['ready', undefined], ['worker-started', 1], ['worker-ended', 1], ['worker-started', 2], ['worker-busy', 2], ['worker-ended', 2], ['phase-ended', 'completed'], ['run-ended', 'finished']]);
  assert.deepEqual([[...new Set(notes)].sort(), engine.holds()], [['agent-not-in-team', 'earlier-run'], []]);
});
