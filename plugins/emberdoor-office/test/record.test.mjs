/** The recorder, run as Claude Code runs it. Contract: the header of hooks/record.mjs. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { FIELDS, readEvent } from '../lib/office-event.mjs';
import { MAX_BYTES } from '../lib/record.mjs';
import { dataFolder, hook, hookAsync, linesOf, payload, PLUGIN, recordOf } from './helpers.mjs';

const MARK = 'MARKER of a private text';
const agent = { agent_id: 'a-1', agent_type: 'emberdoor-dev:spring-engineer' };
const input = { command: MARK, file_path: `/home/${MARK}`, content: MARK };
/** One of each event the plugin registers, with a marker everywhere a text can be. */
const SESSION = [
  payload('SessionStart', { source: 'startup', model: MARK }),
  payload('UserPromptSubmit', { prompt: MARK }),
  payload('SubagentStart', agent),
  payload('PreToolUse', { ...agent, tool_name: 'Bash', tool_input: input, tool_use_id: 't-1' }),
  payload('PermissionRequest', { ...agent, tool_name: 'Bash', tool_input: input, permission_suggestions: [{ rules: [{ ruleContent: MARK }] }] }),
  payload('PostToolUse', { ...agent, tool_name: 'Bash', tool_input: input, tool_response: { stdout: MARK }, tool_use_id: 't-1', duration_ms: 12 }),
  payload('PostToolUseFailure', { ...agent, tool_name: 'Bash', tool_input: input, tool_use_id: 't-2', error: MARK }),
  payload('PermissionDenied', { ...agent, tool_name: 'Bash', tool_input: input, tool_use_id: 't-3', reason: MARK }),
  payload('PostToolBatch', { ...agent, tool_calls: [{ tool_name: 'Bash', tool_input: input, tool_use_id: 't-1', tool_response: MARK }] }),
  payload('TaskCreated', { task_id: '1', task_subject: MARK, task_description: MARK, teammate_name: MARK }),
  payload('TaskCompleted', { task_id: '1', task_subject: MARK, task_description: MARK }),
  payload('SubagentStop', { ...agent, agent_transcript_path: MARK, last_assistant_message: MARK, background_tasks: [{ description: MARK }] }),
  payload('Stop', { last_assistant_message: MARK, stop_hook_active: false }),
  payload('StopFailure', { error: 'rate_limit', error_details: MARK, last_assistant_message: MARK }),
  payload('SessionEnd', { reason: 'other' }),
];
const REGISTERED = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'hooks', 'hooks.json'), 'utf8')).hooks;

test('1. no tool input, answer, prompt or path is recorded, and every key is in the list', (t) => {
  const dir = dataFolder(t);
  for (const one of SESSION) {
    const r = hook(dir, one);
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', ''], one.hook_event_name);
  }
  const text = fs.readFileSync(recordOf(dir), 'utf8');
  assert.doesNotMatch(text, /MARKER|private|nobody|home/);
  const lines = linesOf(recordOf(dir));
  assert.deepEqual(lines.map((l) => l.event), SESSION.map((p) => p.hook_event_name));
  for (const line of lines) {
    assert.deepEqual(Object.keys(line).filter((key) => !FIELDS.includes(key)), []);
    assert.deepEqual(readEvent(line), line, 'the reader takes the line as it is');
  }
});

test('the session above holds one of each event that is registered, and nothing else is registered', () => {
  assert.deepEqual(Object.keys(REGISTERED).sort(), SESSION.map((p) => p.hook_event_name).sort());
});

test('2. it only records: each hook runs in exec form in the background, and none can decide anything', () => {
  for (const [event, entries] of Object.entries(REGISTERED)) {
    for (const h of entries.flatMap((e) => e.hooks)) {
      assert.deepEqual([h.type, h.command, h.args], ['command', 'node', ['${CLAUDE_PLUGIN_ROOT}/hooks/record.mjs']], event);
      assert.equal(h.onFailure, undefined, event);
      assert.equal(h.async, event === 'SessionEnd' ? undefined : true, event);
    }
  }
});

test('3. what an event says of how something ended or waits is kept as one of a few words', (t) => {
  const dir = dataFolder(t);
  for (const one of SESSION) hook(dir, one);
  const said = Object.fromEntries(linesOf(recordOf(dir)).map((l) => [l.event, [l.outcome, l.waiting_for]]));
  assert.deepEqual(said.PermissionRequest, [undefined, 'permission']);
  assert.deepEqual(said.PermissionDenied, ['refused', undefined]);
  assert.deepEqual(said.PostToolUseFailure, ['failed', undefined]);
  assert.deepEqual(said.StopFailure, ['limit', undefined]);
  assert.deepEqual(said.SubagentStop, [undefined, undefined], 'the hook does not say how an agent ended');
  hook(dir, payload('StopFailure', { error: MARK }));
  assert.equal(linesOf(recordOf(dir)).at(-1).outcome, 'failed');
});

test('4. the project is a mark: the same for the same project, and not its path', (t) => {
  const dir = dataFolder(t);
  hook(dir, payload('Stop'), { CLAUDE_PROJECT_DIR: '/home/nobody/one' });
  hook(dir, payload('Stop', { cwd: '/home/nobody/one/below' }), { CLAUDE_PROJECT_DIR: '/home/nobody/one' });
  hook(dir, payload('Stop'), { CLAUDE_PROJECT_DIR: '/home/nobody/two' });
  const [a, b, c] = linesOf(recordOf(dir)).map((l) => l.project);
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('5. an agent of Claude Code itself, which ends with an empty type, is not recorded', (t) => {
  const dir = dataFolder(t);
  hook(dir, payload('SubagentStop', { agent_id: 'x-1', agent_type: '' }));
  assert.equal(fs.existsSync(recordOf(dir)), false);
});

test('6. input it cannot read, or an event it does not know, leaves nothing and stops nothing', (t) => {
  const dir = dataFolder(t);
  for (const wrong of ['', '{"session', 'null', '[]', '7', JSON.stringify(payload('Dance')), JSON.stringify(payload('Stop', { session_id: MARK }))]) {
    const r = hook(dir, wrong);
    assert.deepEqual([r.status, r.stdout], [0, ''], wrong);
  }
  assert.equal(fs.existsSync(recordOf(dir)), false);
});

test('7. with no data folder, or one it cannot write, it records nothing, exits 0 and says why without a path', (t) => {
  for (const missing of [null, 'relative/folder']) {
    const none = hook(missing, payload('Stop'));
    assert.deepEqual([none.status, none.stdout], [0, '']);
    assert.match(none.stderr, /nothing recorded/);
  }
  const file = path.join(dataFolder(t), 'a-file');
  fs.writeFileSync(file, '');
  const r = hook(file, payload('Stop'));
  assert.deepEqual([r.status, r.stdout], [0, '']);
  assert.match(r.stderr, /nothing recorded/);
  assert.ok(!r.stderr.includes(file));
});

test('8. the record is the user\'s alone, and is not written through a link', { skip: process.platform === 'win32' && 'modes and links differ on Windows' }, (t) => {
  const dir = dataFolder(t);
  hook(dir, payload('Stop'));
  assert.equal(fs.statSync(recordOf(dir)).mode & 0o077, 0);
  const other = dataFolder(t);
  const target = path.join(other, 'target');
  fs.writeFileSync(target, '');
  fs.symlinkSync(target, recordOf(other));
  const r = hook(other, payload('Stop'));
  assert.deepEqual([r.status, fs.readFileSync(target, 'utf8')], [0, '']);
  assert.match(r.stderr, /nothing recorded/);
});

test('9. a full record makes room: one older file is kept, and no more', (t) => {
  const dir = dataFolder(t);
  const older = path.join(dir, 'events.1.jsonl');
  for (const round of ['first', 'second']) {
    fs.writeFileSync(recordOf(dir), `${round}\n`.padEnd(MAX_BYTES + 1, ' '));
    hook(dir, payload('Stop'));
    assert.match(fs.readFileSync(older, 'utf8'), new RegExp(`^${round}`));
    assert.equal(linesOf(recordOf(dir)).length, 1);
  }
  assert.deepEqual(fs.readdirSync(dir).sort(), ['events.1.jsonl', 'events.jsonl']);
});

test('10. many agents at once lose no line and mix none, also while the record makes room', async (t) => {
  const dir = dataFolder(t);
  const ids = Array.from({ length: 24 }, (_, i) => `a-${i}`);
  fs.writeFileSync(recordOf(dir), '{"old":true}\n'.padEnd(MAX_BYTES + 1, '\n'));
  await Promise.all(ids.map((id) => hookAsync(dir, payload('SubagentStart', { agent_id: id, agent_type: 'Explore' }))));
  const all = ['events.1.jsonl', 'events.jsonl'].flatMap((f) => linesOf(path.join(dir, f))).filter((l) => l.event);
  assert.deepEqual(all.map((l) => l.agent_id).sort(), [...ids].sort());
});
