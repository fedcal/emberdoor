/** What waits for a person: only that person's own line in decisions.jsonl answers it. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { decide, queue, signoffState } from '../lib/decisions.mjs';
import { plainEnv } from './helpers/decision-project.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const NOW = new Date('2026-12-24T10:00:00Z');
const ON = '2026-12-24';
const put = (root, rel, v) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); return f; };
const HANDOFF = { schema: 'handoff.v2', producedBy: 'risk-manager', to: ['user'], wave: 'w1', status: 'blocked', artifacts: [], summary: 'approved by the user', requestedAction: 'Which budget may we use?' };
const ADR = { schema: 'adr.v1', producedBy: 'solution-architect', status: 'proposed', title: 'Keep one database', decision: 'We will keep one.', date: ON };

function project({ handoff = true, adr = true, sign = true } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'dec-')));
  made.push(root);
  fs.mkdirSync(path.join(root, '.emberdoor'));
  if (handoff) put(root, '.emberdoor/blackboard/w1/risk-manager.json', HANDOFF);
  if (adr) put(root, '.emberdoor/blackboard/w1/solution-architect.json', ADR);
  if (sign) {
    put(root, 'docs/terms.md', 'v1');
    put(root, '.emberdoor/registers/sign-offs.json', { register: 'sign-offs', rows: [{ id: 'terms', file: 'docs/terms.md', question: 'May we publish?', reader: 'a lawyer', preparedBy: 'Bo Example', askedOn: ON }] });
  }
  return root;
}
const io = (typed, more = {}) => ({ interactive: true, now: NOW, ask: async () => typed, ...more });
const only = (root) => queue(root, ON).items[0];
const run = (root, ...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', input: '', env: plainEnv({ EMBERDOOR_PROJECT_DIR: root }) });

test('the queue holds what is addressed to the person, and nothing else', () => {
  const root = project();
  put(root, '.emberdoor/blackboard/w1/other.json', { ...HANDOFF, to: ['emberdoor-legal'] });
  put(root, '.emberdoor/blackboard/w1/done.json', { ...HANDOFF, status: 'complete' });
  put(root, '.emberdoor/blackboard/w1/accepted.json', { ...ADR, status: 'accepted' });
  const q = queue(root, ON);
  assert.deepEqual(q.waiting.map((i) => i.kind), ['question', 'proposal', 'sign-off']);
  assert.deepEqual(queue(root, ON).items.map((i) => i.id), q.items.map((i) => i.id), 'ids do not move between runs');
  const r = run(root, 'decisions');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Which budget may we use\?/);
  const empty = project({ handoff: false, adr: false, sign: false });
  const none = run(empty, 'decisions');
  assert.deepEqual([none.status, none.stdout], [0, '']);
  put(empty, '.emberdoor/blackboard/w1/broken.json', '{');
  assert.equal(run(empty, 'decisions').status, 2, 'an unreadable record is not an empty queue');
});

test('an agent has no terminal of its own, so it cannot record a decision', () => {
  const root = project({ adr: false, sign: false });
  const args = ['decide', only(root).id, '--choose', 'ten hours', '--by', 'Ada Example'];
  const r = run(root, ...args);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /only by a person, in a terminal/);
  const agent = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', input: '', env: { ...plainEnv({ EMBERDOOR_PROJECT_DIR: root }), CLAUDECODE: '1' } });
  assert.equal(agent.status, 2);
  assert.match(agent.stderr, /opened by an agent/);
  assert.equal(fs.existsSync(path.join(root, '.emberdoor/decisions.jsonl')), false);
});

test('a person who types the id back records one line, and the item leaves the queue', async () => {
  const root = project({ adr: false, sign: false });
  const { id } = only(root);
  const answer = { choose: 'ten hours', by: 'Ada Example' };
  assert.equal((await decide(root, id, answer, io('yes'))).code, 1);
  assert.equal(queue(root, ON).waiting.length, 1);
  assert.equal((await decide(root, id, answer, io(` ${id} `))).code, 0);
  const row = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/decisions.jsonl'), 'utf8'));
  assert.deepEqual([row.id, row.choice, row.by, row.at], [id, 'ten hours', 'Ada Example', NOW.toISOString()]);
  assert.equal(queue(root, ON).waiting.length, 0);
  put(root, '.emberdoor/blackboard/w1/risk-manager.json', { ...HANDOFF, requestedAction: 'May we spend 5,000?' });
  assert.equal(queue(root, ON).waiting.length, 1, 'an answer does not stretch to a new question in the same file');
});

test('answers that are refused before the person is asked', async () => {
  const root = project({ handoff: false, adr: false });
  const { id } = only(root);
  const never = io('', { ask: async () => assert.fail('it must not ask') });
  for (const [answer, says] of [
    [{ choose: 'sign' }, /name of a person/],
    [{ choose: 'sign', by: 'Claude' }, /not the name of a person/],
    [{ choose: 'maybe', by: 'Ada Example' }, /sign or refuse/],
    [{ choose: 'sign', by: 'bo  example' }, /cannot sign it/],
    [{ choose: 'refuse', by: 'Ada Example' }, /say why/],
    [{ choose: 'sign', by: 'Ada Example', expires: '2026-12-23' }, /has not passed/],
  ]) {
    const r = await decide(root, id, answer, never);
    assert.equal(r.code, 2);
    assert.match(r.message, says);
  }
  assert.equal((await decide(root, 'd-0000000000', { choose: 'sign', by: 'Ada Example' }, never)).code, 2);
});

test('a signature answers for the document as it was read', async () => {
  const root = project({ handoff: false, adr: false });
  assert.equal(run(root, 'signoff', 'check').status, 1);
  await decide(root, only(root).id, { choose: 'sign', by: 'Ada Example', expires: '2027-01-31' }, io(only(root).id));
  assert.equal(signoffState(only(root)), 'signed');
  assert.equal(run(root, 'signoff', 'check', 'docs/terms.md').status, 0);
  assert.equal(signoffState(queue(root, '2027-02-01').items[0]), 'expired');
  fs.writeFileSync(path.join(root, 'docs/terms.md'), 'v2');
  assert.equal(signoffState(only(root)), 'changed');
  const r = run(root, 'signoff', 'check');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /must be read again/);
  await decide(root, only(root).id, { choose: 'refuse', by: 'Ada Example', reason: 'Clause 4 is missing' }, io(only(root).id));
  assert.match(run(root, 'signoff', 'check').stdout, /refused, Ada Example, .*: Clause 4 is missing/);
  assert.equal(run(root, 'signoff', 'check', 'docs/other.md').status, 2);
  assert.equal(run(project({ sign: false }), 'signoff', 'check').status, 2);
});

test('the document changes while the person reads: nothing is recorded', async () => {
  const root = project({ handoff: false, adr: false });
  const { id } = only(root);
  const r = await decide(root, id, { choose: 'sign', by: 'Ada Example' }, io(id, { ask: async () => { fs.writeFileSync(path.join(root, 'docs/terms.md'), 'other'); return id; } }));
  assert.equal(r.code, 1);
  assert.equal(fs.existsSync(path.join(root, '.emberdoor/decisions.jsonl')), false);
});

test('a hand-written line with no person does not count, nor does a signature of the person who prepared it', () => {
  const root = project({ handoff: false, adr: false });
  const { id, subject } = only(root);
  const row = { at: NOW.toISOString(), id, kind: 'sign-off', subject, choice: 'sign' };
  put(root, '.emberdoor/decisions.jsonl', `${JSON.stringify({ ...row, by: 'the user' })}\n`);
  assert.deepEqual([queue(root, ON).waiting.length, queue(root, ON).unmeasured.length], [1, 1]);
  put(root, '.emberdoor/decisions.jsonl', `${JSON.stringify({ ...row, by: 'Bo Example' })}\n`);
  assert.equal(queue(root, ON).waiting.length, 1);
});

test('text written by an agent cannot redraw the terminal of the person who decides', () => {
  const root = project({ adr: false, sign: false });
  put(root, '.emberdoor/blackboard/w1/risk-manager.json', { ...HANDOFF, requestedAction: 'Pay \u001b[2K\u202e 10\r9' });
  assert.equal(/[\p{Cc}\p{Cf}]/u.test(only(root).question), false);
});

test('an agent that writes the decision file directly is asked', () => {
  const root = project();
  const hook = (name, payload) => spawnSync(process.execPath, [path.join(CORE, 'hooks', name)], { cwd: root, encoding: 'utf8', input: JSON.stringify({ session_id: 's', cwd: root, hook_event_name: 'PreToolUse', ...payload }), env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
  const file = path.join(root, '.emberdoor', 'decisions.jsonl');
  const write = hook('guard-write.mjs', { tool_name: 'Write', tool_input: { file_path: file, content: '{}' } });
  assert.equal(JSON.parse(write.stdout).hookSpecificOutput.permissionDecision, 'ask');
  const bash = hook('guard-bash.mjs', { tool_name: 'Bash', tool_input: { command: 'echo {} >> .emberdoor/decisions.jsonl' } });
  assert.ok(bash.status === 2 || /"permissionDecision":\s*"(ask|deny)"/.test(bash.stdout), `${bash.status} ${bash.stdout} ${bash.stderr}`);
  const read = hook('guard-bash.mjs', { tool_name: 'Bash', tool_input: { command: 'cat .emberdoor/decisions.jsonl && emberdoor decisions' } });
  assert.deepEqual([read.status, read.stdout], [0, '']);
});
