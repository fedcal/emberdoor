// M100: what followed a gate's question. The payloads have the fields that the hooks reference documents
// (https://code.claude.com/docs/en/hooks, read 2026-12-31); none was captured from a live session.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { METRICS_MAX_BYTES } from '../lib/emberdoor.mjs';
import { readEvents } from '../lib/usage.mjs';
import { TAIL_BYTES } from '../lib/gate-decisions.mjs';
import { classifyLine, summarise } from '../lib/gates-report.mjs';

const HOOKS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-gd-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor'));
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}');
  return root;
}
function hook(root, name, event, over = {}, env = {}) {
  const input = { session_id: 's1', cwd: root, hook_event_name: event, tool_name: 'Write', tool_input: { file_path: path.join(root, '.github', 'workflows', 'x.yml'), content: 'on: push\n' }, tool_use_id: 'toolu_1', ...over };
  const clean = { ...process.env, ...env };
  for (const k of ['EMBERDOOR_PROJECT_DIR', ...(env.CLAUDE_PROJECT_DIR ? [] : ['CLAUDE_PROJECT_DIR'])]) delete clean[k];
  const r = spawnSync('node', [path.join(HOOKS, `${name}.mjs`)], { input: JSON.stringify(input), encoding: 'utf8', cwd: root, env: clean, timeout: 20_000 });
  assert.equal(r.status, 0, r.stderr);
  return r;
}
const log = (root) => fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const report = (root) => summarise(log(root).map((e) => classifyLine(JSON.stringify(e)))).afterQuestion;
const decisions = (root) => log(root).filter((e) => e.kind === 'gate_decision').map((e) => [e.decision, e.decidedBy, e.toolUseId, e.tool]);
/** A real question of a real gate, about a protected path. */
function asked(root, over = {}) {
  const r = hook(root, 'guard-write', 'PreToolUse', over);
  assert.match(r.stdout, /"permissionDecision":\s*"ask"/);
}

test('a call that runs after a question is written as approved, once, and joins the question by its id', () => {
  for (const event of ['PostToolUse', 'PostToolUseFailure']) {
    const root = project();
    asked(root);
    assert.equal(hook(root, 'permission-outcome', event).stdout, '');
    hook(root, 'permission-outcome', event);
    hook(root, 'session-end', 'SessionEnd', { reason: 'other' });
    assert.deepEqual(decisions(root), [['approved', 'not-recorded', 'toolu_1', 'Write']]);
    const [question, answer] = ['gate_escalated', 'gate_decision'].map((k) => log(root).find((e) => e.kind === k));
    assert.equal(question.toolUseId, answer.toolUseId);
    assert.equal(answer.basis, 'the-call-ran');
    assert.ok(!JSON.stringify(answer).includes('x.yml'));
  }
});

test('a question with no run of its call is unknown when the session ends, once: it may have been refused, or be running still', () => {
  const root = project();
  asked(root);
  asked(root, { session_id: 's2', tool_use_id: 'toolu_2' });
  hook(root, 'session-end', 'SessionEnd', { reason: 'other' });
  hook(root, 'session-end', 'SessionEnd', { reason: 'other' });
  assert.deepEqual(decisions(root), [['unknown', 'not-recorded', 'toolu_1', undefined]]);
  assert.equal(log(root).find((e) => e.kind === 'gate_decision').basis, 'no-run-seen');
});

test('a call that ends after its session writes approved, and the report counts one answer', () => {
  const root = project();
  asked(root);
  hook(root, 'session-end', 'SessionEnd', { reason: 'other' });
  assert.deepEqual(report(root), { approved: 0, unknown: 1 });
  hook(root, 'permission-outcome', 'PostToolUse');
  hook(root, 'permission-outcome', 'PostToolUse');
  hook(root, 'session-end', 'SessionEnd', { reason: 'other' });
  assert.deepEqual(decisions(root).map((d) => d[0]), ['unknown', 'approved']);
  assert.deepEqual(report(root), { approved: 1, unknown: 0 });
});

test('two gates that ask about one call each get their decision', () => {
  for (const [event, input, want] of [['PostToolUse', {}, 'approved'], ['SessionEnd', { reason: 'other' }, 'unknown']]) {
    const root = project();
    asked(root);
    const file = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
    const question = log(root).find((e) => e.kind === 'gate_escalated');
    fs.appendFileSync(file, `${JSON.stringify({ ...question, gate: 'connector' })}\n`);
    hook(root, event === 'SessionEnd' ? 'session-end' : 'permission-outcome', event, input);
    assert.deepEqual(log(root).filter((e) => e.kind === 'gate_decision').map((e) => [e.gate, e.decision]).sort(), [['connector', want], [question.gate, want]].sort());
  }
});

test('only the end of the log is read after a call: a question further back stays without an answer until the session ends', () => {
  const root = project();
  asked(root);
  const file = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  fs.appendFileSync(file, `${JSON.stringify({ kind: 'usage', note: 'x'.repeat(200) })}\n`.repeat(Math.ceil(TAIL_BYTES / 200)));
  hook(root, 'permission-outcome', 'PostToolUse');
  assert.deepEqual(decisions(root), []);
  asked(root, { tool_use_id: 'toolu_3' });
  hook(root, 'permission-outcome', 'PostToolUse', { tool_use_id: 'toolu_3' });
  assert.deepEqual(decisions(root).map((d) => [d[0], d[2]]), [['approved', 'toolu_3']]);
});

test('what the classifier denied is not written a second time', () => {
  const root = project();
  asked(root);
  hook(root, 'permission-outcome', 'PermissionDenied', { reason: 'x' });
  hook(root, 'session-end', 'SessionEnd', { reason: 'other' });
  assert.deepEqual(decisions(root), [['denied', 'auto-mode-classifier', 'toolu_1', 'Write']]);
});

test('a call that no gate asked about writes nothing, and neither does one with no id', () => {
  const root = project();
  asked(root);
  hook(root, 'permission-outcome', 'PostToolUse', { tool_use_id: 'toolu_9' });
  hook(root, 'permission-outcome', 'PostToolUse', { tool_use_id: undefined });
  hook(root, 'permission-outcome', 'PostToolUse', { tool_use_id: 'gate_escalated' });
  assert.deepEqual(decisions(root), []);
});

test('a command that left the project folder is still joined to its question', () => {
  const root = project();
  asked(root);
  hook(root, 'permission-outcome', 'PostToolUse', { cwd: os.tmpdir() }, { CLAUDE_PROJECT_DIR: root });
  assert.deepEqual(decisions(root).map((d) => d[0]), ['approved']);
});

test('a log at its full size, and the one before it, are still read', () => {
  const root = project();
  const dir = path.join(root, '.emberdoor', 'metrics');
  fs.mkdirSync(dir, { recursive: true });
  const line = `${JSON.stringify({ kind: 'usage', note: 'x'.repeat(1000) })}\n`;
  const lines = Math.floor((METRICS_MAX_BYTES - 5_000) / line.length);
  for (const name of ['events.jsonl', 'events.1.jsonl']) fs.writeFileSync(path.join(dir, name), line.repeat(lines));
  assert.equal(readEvents(root).length, 2 * lines);
  asked(root);
  hook(root, 'permission-outcome', 'PostToolUse');
  assert.deepEqual(readEvents(root).filter((e) => e.kind === 'gate_decision').map((e) => e.decision), ['approved']);
});

test('the hook runs in the background, for every tool a gate can ask about', () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(HOOKS, 'hooks.json'), 'utf8'));
  for (const event of ['PostToolUse', 'PostToolUseFailure']) {
    const entry = hooks[event].find((e) => e.hooks.some((h) => h.args.some((a) => a.endsWith('permission-outcome.mjs'))));
    assert.equal(entry.hooks[0].async, true);
    for (const tool of ['Bash', 'Monitor', 'PowerShell', 'Write', 'Edit', 'NotebookEdit', 'mcp__a__b']) assert.match(tool, new RegExp(`^(?:${entry.matcher})$`));
    assert.doesNotMatch('Read', new RegExp(`^(?:${entry.matcher})$`));
  }
});
