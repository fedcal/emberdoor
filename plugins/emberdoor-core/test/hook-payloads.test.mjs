// Hook payloads and transcripts as Claude Code really sends them (M94, issues #215 and #216).
// The fixtures were captured from one headless run and scrubbed; fixtures/hook-payloads/SOURCE.json
// says how. Anything added to them here is marked "derived".
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ensureDirs } from '../lib/emberdoor.mjs';
import { loadStacks } from '../lib/stacks.mjs';
import { turnEvents } from '../lib/transcript.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(HERE, 'fixtures', 'hook-payloads');
const HOOKS = path.join(HERE, '..', 'hooks');
const payload = (name) => JSON.parse(fs.readFileSync(path.join(FIX, `${name}.json`), 'utf8'));
const lines = (name) => fs.readFileSync(path.join(FIX, `${name}.jsonl`), 'utf8').trim().split('\n');
const data = loadStacks();
const tmp = [];
after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });

function project(cfg = null) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-hook-payloads-'));
  tmp.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  ensureDirs(root);
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  if (cfg) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return root;
}
function runHook(file, input, root) {
  const r = spawnSync(process.execPath, [path.join(HOOKS, file)], { input: JSON.stringify({ ...input, cwd: root }), encoding: 'utf8', cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: '' }, timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}

describe('what the captured payloads say (Claude Code 2.1.339)', () => {
  const stop = payload('stop');
  const sub = payload('subagent-stop');
  const post = payload('post-tool-use-agent');

  test('Stop carries last_assistant_message, transcript_path and stop_hook_active', () => {
    assert.equal(stop.hook_event_name, 'Stop');
    assert.equal(typeof stop.last_assistant_message, 'string');
    assert.equal(typeof stop.transcript_path, 'string');
    assert.equal(stop.stop_hook_active, false);
  });

  test('SubagentStop names the agent and its transcript, in the parent session, and has no last_assistant_message', () => {
    assert.equal(sub.hook_event_name, 'SubagentStop');
    for (const key of ['agent_id', 'agent_type', 'agent_transcript_path', 'transcript_path']) assert.equal(typeof sub[key], 'string', key);
    assert.equal(sub.session_id, stop.session_id, 'the subagent stops in the session of its parent');
    assert.notEqual(sub.agent_transcript_path, sub.transcript_path);
    assert.equal('last_assistant_message' in sub, false);
  });

  test('PostToolUse of the Agent tool is in the same session and names the agent that returned', () => {
    assert.equal(post.tool_name, 'Agent');
    assert.equal(post.session_id, sub.session_id);
    assert.equal(post.tool_response.agentId, sub.agent_id);
    assert.equal(post.tool_response.status, 'completed');
  });
});

describe('the turn boundary in real transcripts (#216)', () => {
  test('a subagent transcript: the prompt opens the turn, the isMeta reminder after it does not', () => {
    const turn = turnEvents(lines('agent-transcript'), { data });
    assert.equal(turn.reachedTurnStart, true);
    assert.equal(turn.userText, 'Reply with the single word ok.');
    assert.equal(turn.finalText, 'ok', 'the report is the message of the SubagentHandback call');
    assert.deepEqual(turn.events, []);
  });

  test('the main transcript: the turn ends on its last text and starts at the user entry', () => {
    const all = lines('parent-transcript');
    const turn = turnEvents(all, { data });
    assert.equal(turn.reachedTurnStart, true);
    assert.equal(turn.finalText, 'done');
    const prompt = all.map((l) => JSON.parse(l)).find((e) => e.type === 'user' && typeof e.message?.content === 'string');
    assert.equal(turn.userText, prompt.message.content);
  });

  test('a record that wraps a message without being a turn does not end the walk (derived: an edit placed before the real records)', () => {
    const all = lines('parent-transcript');
    const blob = all.findIndex((l) => { const e = JSON.parse(l); return e.type === 'api-request-blob' && e.message?.role === 'user'; });
    assert.ok(blob > 0, 'the capture has an api-request-blob with role "user" and no tool result');
    assert.equal(JSON.parse(all[blob]).message.content.some((c) => c.type === 'tool_result'), false);
    const edit = JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'derived-1', name: 'Edit', input: { file_path: 'src/a.ts' } }] } });
    const derived = [...all.slice(0, blob), edit, ...all.slice(blob)];
    const turn = turnEvents(derived, { data });
    assert.deepEqual(turn.events.filter((e) => e.type !== 'change').map((e) => [e.type, e.file]), [['edit', 'src/a.ts']], 'the edit before the blob belongs to the turn');
  });
});

describe('SubagentStop and the relay, with the captured payloads (#215)', () => {
  const sub = payload('subagent-stop');
  const post = payload('post-tool-use-agent');
  const place = (root, transcript) => {
    const file = path.join(root, 'agent.jsonl');
    fs.writeFileSync(file, `${transcript.join('\n')}\n`);
    return { ...sub, agent_transcript_path: file, transcript_path: path.join(root, 'parent.jsonl') };
  };
  /** Derived: the same subagent edits a source file and hands back a claim that tests pass. */
  const claiming = () => {
    const real = lines('agent-transcript').map((l) => JSON.parse(l));
    const handback = real.findIndex((e) => e.message?.content?.[0]?.name === 'SubagentHandback');
    const edit = { type: 'assistant', isSidechain: true, message: { role: 'assistant', content: [{ type: 'tool_use', id: 'derived-1', name: 'Edit', input: { file_path: 'src/a.ts' } }] } };
    const result = { type: 'user', isSidechain: true, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'derived-1', content: 'ok' }] } };
    real[handback].message.content[0].input.message = 'Done — all tests pass.';
    return [...real.slice(0, handback), edit, result, ...real.slice(handback)].map((e) => JSON.stringify(e));
  };
  const receiptOf = (root) => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'scratch', 'receipts', sub.session_id, `${sub.agent_id}.json`), 'utf8'));
  const relayed = (root) => runHook('receipt-relay.mjs', post, root)?.hookSpecificOutput ?? {};
  const names = new RegExp(`${sub.agent_id}, the agent that just returned`);

  test('the run as captured — a subagent that edits nothing and reports "ok" — is left alone, and nothing is relayed', () => {
    const root = project();
    assert.equal(runHook('stop-verify.mjs', place(root, lines('agent-transcript')), root), null);
    assert.equal(runHook('receipt-relay.mjs', post, root), null);
  });

  test('derived: it edits a source file and hands back "Done — all tests pass." — with verify.refuse "claims" blocked, and the parent is told', () => {
    const root = project({ verify: { refuse: 'claims' } });
    const out = runHook('stop-verify.mjs', place(root, claiming()), root);
    assert.equal(out?.decision, 'block');
    assert.match(out.reason, /claim "test"/, 'the claim was read from the handback, the payload has no last message');
    assert.equal(receiptOf(root).state, 'blocked');
    assert.equal(receiptOf(root).agent, sub.agent_type);
    const told = relayed(root);
    assert.equal(told.hookEventName, 'PostToolUse');
    assert.match(told.additionalContext, names);
    // The agent that returned is named every time, whatever marker sits beside its receipt: a marker
    // an agent can write must not hide its own refusal (#260). Other agents' receipts are told once.
    assert.match(relayed(root).additionalContext ?? '', names);
  });

  test('derived: the same turn as shipped leaves a receipt, and nobody is told', () => {
    const root = project();
    assert.equal(runHook('stop-verify.mjs', place(root, claiming()), root), null);
    assert.equal(receiptOf(root).state, 'not-verified');
    assert.deepEqual(relayed(root), {});
  });

  test('derived: with `verify.warnings` the same turn is a warning, and the parent is told', () => {
    const root = project({ verify: { warnings: true } });
    const out = runHook('stop-verify.mjs', place(root, claiming()), root);
    assert.equal(out?.decision, undefined);
    assert.match(out?.systemMessage ?? '', /claim "test": no test command ran/);
    assert.equal(receiptOf(root).state, 'not-verified');
    assert.match(relayed(root).additionalContext ?? '', names);
  });
});
