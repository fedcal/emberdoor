import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nothingKnown, read, useOf } from '../../src/core/agents/stream.mjs';

const system = (subtype, fields) => ({ type: 'system', subtype, ...fields });
const starts = (id, more = {}) => system('task_started', { task_id: id, tool_use_id: `call-${id}`, subagent_type: 'Explore', task_type: 'local_agent', is_backgrounded: true, spawn_depth: 1, ...more });
/** Everything said about a list of messages; an event is given as its name, its agent and how it ended. */
function hear(...messages) {
  const [, said] = messages.reduce(([known, out], m) => { const [next, news] = read(known, m); return [next, [...out, ...news]]; }, [nothingKnown(), []]);
  return said.map((n) => (n.say === 'event' ? [n.event.event, n.event.agent_id, n.event.outcome ?? n.event.parent_agent_id].filter(Boolean) : n));
}

test('an agent that leaves the list of the background has ended, and how is not made up', () => {
  const list = (...ids) => system('background_tasks_changed', { tasks: ids.map((id) => ({ task_id: id })) });
  assert.deepEqual(hear(starts('a'), starts('b'), list('a', 'b'), list('b')).slice(2), [['SubagentStop', 'a']]);
  assert.deepEqual(hear(starts('a'), system('background_tasks_changed', {})).length, 1);
  assert.deepEqual(hear(starts('a', { is_backgrounded: false }), list()).length, 1, 'one that its caller waits for is never in that list');
});

test('an agent sent to the background is no longer ended by the call that started it', () => {
  const result = { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'call-a' }] }, parent_tool_use_id: null };
  assert.deepEqual(hear(starts('a', { is_backgrounded: false }), result).at(-1), ['SubagentStop', 'a', 'completed']);
  assert.deepEqual(hear(starts('a', { is_backgrounded: false }), system('task_updated', { task_id: 'a', patch: { is_backgrounded: true } }), result).at(-1), ['PostToolUse']);
});

test('who called a deep agent is said when the program says it, and an end is told once', () => {
  assert.deepEqual(hear(starts('a', { spawn_depth: 3 })), [['SubagentStart', 'a']]);
  assert.deepEqual(hear(starts('a'), system('task_updated', { task_id: 'a', patch: { status: 'completed' } }), system('task_notification', { task_id: 'a', status: 'completed' })).slice(1), [['SubagentStop', 'a', 'completed']]);
  assert.deepEqual(hear(starts('a', { ambient: true }), starts('b', { task_type: 'local_bash' })), []);
});

test('a message of an agent is known by the call that started it, or is left out: it is not given to the conversation', () => {
  const text = (call) => ({ type: 'assistant', uuid: 'u', parent_tool_use_id: call, message: { content: [{ type: 'text', text: 'hi' }] } });
  assert.equal(hear(starts('a'), text('call-a')).at(-1).who, 'a');
  assert.deepEqual(hear(text('call-z'), { type: 'user', parent_tool_use_id: 'call-z', message: { content: 'x' } }, { type: 'tool_progress', parent_tool_use_id: 'call-z', tool_name: 'Bash' }), []);
});

test('signs of life change nothing else', () => {
  assert.deepEqual(hear(starts('a'), system('task_progress', { task_id: 'a', last_tool_name: 'Bash' }), { type: 'tool_progress', tool_use_id: 't', tool_name: 'Bash', parent_tool_use_id: null }).slice(1), [['ToolProgress', 'a'], ['ToolProgress']]);
  assert.deepEqual(hear({ type: 'tool_progress', tool_use_id: 'hook-1', tool_name: 'x', parent_tool_use_id: null }, system('task_progress', { task_id: 'z' }), { type: 'keep_alive' }, system('constructor', {})), []);
});

test('use that was not said is not known, and a change of mode is told', () => {
  assert.deepEqual([useOf({}), useOf({ total_cost_usd: 0, modelUsage: {} })], [null, null]);
  assert.deepEqual(useOf({ total_cost_usd: 0, modelUsage: { m: { inputTokens: 3 } } }), { estimateUsd: null, tokens: { input: 3, output: 0, cacheRead: 0, cacheWrite: 0 } });
  assert.deepEqual(hear(system('status', { permissionMode: 'acceptEdits' }), system('status', {})), [{ say: 'mode', mode: 'acceptEdits' }]);
});
