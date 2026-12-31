// ROADMAP M66 (REQ-ECCP-022): which facts were put into a session is recorded by id, so that the office can say
// it. The prompt is never recorded. A figure of an agent is not the figure of its session (REQ-ECCP-021).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { spawnSync } from './bounded-spawn.mjs';
import { writeFact } from '../lib/emberdoor.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-recall-event-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor', 'memory', 'facts'), { recursive: true });
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}');
  const fact = (title, body) => writeFact(root, { type: 'convention', scope: 'project', confidence: 'medium', source: 'test', expires: null, title, body, tags: [] }).id;
  return { root, id: fact('Orders are cancelled, not deleted', 'A cancelled order keeps its lines.') };
}
function run(root, script, input, ...args) {
  const { CLAUDE_PROJECT_DIR: _dir, ...env } = process.env;
  return spawnSync(process.execPath, [path.join(CORE, script), ...args], { cwd: root, env: { ...env, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8', input: JSON.stringify({ cwd: root, session_id: 's-1', ...input }) });
}
const events = (root, kind) => {
  const file = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind === kind) : [];
};

test('the facts put before a prompt are recorded by id, with the session and without the prompt', () => {
  const { root, id } = project();
  const r = run(root, 'hooks/prompt-context.mjs', { hook_event_name: 'UserPromptSubmit', prompt: 'Can I delete old orders of the customer PRIVATE?' });
  assert.match(r.stdout, new RegExp(id));
  assert.deepEqual(events(root, 'memory_recall').map(({ ts: _, ...e }) => e), [{ kind: 'memory_recall', by: 'prompt', session: 's-1', ids: [id] }]);
  assert.doesNotMatch(fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8'), /PRIVATE|delete/);
});

test('a prompt that brings no fact records nothing', () => {
  const { root } = project();
  run(root, 'hooks/prompt-context.mjs', { hook_event_name: 'UserPromptSubmit', prompt: 'What is the capital of Australia, and why?' });
  assert.deepEqual(events(root, 'memory_recall'), []);
});

test('the status line writes the figure of the session although an agent had the same one last', () => {
  const { root } = project();
  const file = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ ts: new Date().toISOString(), kind: 'context_pressure', session: 's-1', agentId: 'a1', agent: 'scout', percent: 72 })}\n`);
  assert.equal(run(root, 'bin/emberdoor.mjs', { context_window: { used_percentage: 71.6 } }, 'statusline').status, 0);
  assert.deepEqual(events(root, 'context_pressure').map((e) => [e.agentId ?? null, e.percent]), [['a1', 72], [null, 72]]);
});
