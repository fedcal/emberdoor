/**
 * M100, third review, B4: what a name field of the metrics log keeps, and what it stores as `other`.
 * An e-mail address or a user path in a name field must not reach the log. Each case goes through a
 * real hook process, because the names are read, reduced and written in different places.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { recordMetric, isName, isModelName } from '../lib/emberdoor.mjs';
import { toUsageEvent, summarizeUsage } from '../lib/usage.mjs';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const F = `.${'emberdoor'}`;
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function project() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-names-')));
  dirs.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, F, 'metrics'), { recursive: true });
  fs.writeFileSync(path.join(root, F, 'config.json'), '{}');
  return root;
}
const log = (root, name = 'events.jsonl') => {
  const f = path.join(root, F, 'metrics', name);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};
function hook(root, rel, payload) {
  const r = spawnSync(process.execPath, [path.join(PLUGINS, rel)], {
    input: JSON.stringify({ cwd: root, ...payload }), cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root },
  });
  assert.equal(r.error, undefined, `${rel}: ${r.error}`);
}
const BLOCKED = ['git', 'push', '--force', 'origin', 'main'].join(' ');
const blocked = (root, fields) => hook(root, 'emberdoor-core/hooks/guard-bash.mjs', { hook_event_name: 'PreToolUse', session_id: 's', tool_name: 'Bash', tool_input: { command: BLOCKED }, ...fields });

const NAMES = {
  keep: ['Bash', 'emberdoor-dev:appsec-reviewer', 'my-plugin:review:security', 'mcp__github__create_issue', 'mcp__plugin_emberdoor-core_emberdoor__blackboard_write',
    'mcp__home-assistant__turn_on', '@acme/reviewer', '@acme-tools/lint.config', '3f2b8c1e-5d47-4a9b-8e60-1c7d2f9a0b35', 'toolu_01AbCdEf', 'a'.repeat(128)],
  other: ['anna.rossi@example.com', 'anna+x@example.com', 'anna@localhost', 'root@10.0.0.1', '@anna', 'git@github.com:anna/repo', 'mailto:anna@example.com',
    '/Users/anna/prj', '/home/anna', '~/prj', './a', '../a', 'Users/anna', 'src/clients/acme.ts', 'team/reviewer', 'C:/Users/anna', 'C:\\Users\\anna',
    '-Users-anna-prj-acme', 'C--Users-anna-prj', '//server/share', 'file:///Users/anna', '@acme/a/b', '@/components/x', '@Users/anna', '@acme/anna@example.com',
    '.ssh', 'a b', 'a'.repeat(129)],
};
const MODELS = {
  keep: ['claude-x-1', 'claude-x-1[1m]', 'claude-x-1@20260101', 'claude-x-1@20260101[1m]', 'anthropic/claude-x-1', 'us.anthropic.claude-x-1-v1:0', 'opus'],
  other: ['anna@example.com', 'anna@20260101', 'root@default', 'claude-x@example.com', 'home/claude-x-1', '/Users/anna', 'anthropic/anna', 'x[anna]', 'x[1m][1m]', '-Users-anna'],
};
const cases = (table) => [...table.keep.map((v) => [v, v]), ...table.other.map((v) => [v, 'other'])];

describe('B4: the log holds no address and no path in a name field', () => {
  test('every name case, as agent, session and tool-use id of a blocked command', () => {
    const root = project();
    for (const [v] of cases(NAMES)) blocked(root, { agent_type: v, session_id: v, tool_use_id: v });
    const seen = log(root).filter((e) => e.kind === 'gate_blocked').map((e) => [e.agentType, e.session, e.toolUseId]);
    assert.deepEqual(seen, cases(NAMES).map(([, want]) => [want, want, want]));
  });

  test('every model case, through the model-switch hook', () => {
    const root = project();
    for (const [v] of cases(MODELS)) hook(root, 'emberdoor-core/hooks/model-switch.mjs', { hook_event_name: 'PostModelSwitch', session_id: 's', from_model: v, to_model: v });
    assert.deepEqual(log(root).map((e) => [e.from, e.to]), cases(MODELS).map(([, want]) => [want, want]));
  });

  test('the other hooks that store a name: permission-denied, session-end, subagent-firewall, guard-claims', () => {
    for (const v of ['/Users/anna/prj/acme', 'anna.rossi@example.com', '-Users-anna-prj-acme', 'anna rossi, any text', { home: '/Users/anna' }]) {
      const root = project();
      const base = { session_id: v, agent_type: v, tool_use_id: v };
      if (typeof v === 'string') hook(root, 'emberdoor-core/hooks/permission-denied.mjs', { ...base, hook_event_name: 'PermissionDenied', tool_name: v, reason: 'x' });
      hook(root, 'emberdoor-core/hooks/session-end.mjs', { ...base, hook_event_name: 'SessionEnd', reason: 'clear' });
      hook(root, 'emberdoor-core/hooks/subagent-firewall.mjs', { ...base, hook_event_name: 'SubagentStop', last_assistant_message: 'done' });
      hook(root, 'emberdoor-growth/hooks/guard-claims.mjs', { ...base, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(root, 'growth/landing.md'), content: 'Trusted by Acme' } });
      const events = log(root);
      const kinds = events.map((e) => e.kind);
      for (const k of [...(typeof v === 'string' ? ['gate_decision'] : []), 'session_end', 'subagent_return', 'gate_escalated']) assert.ok(kinds.includes(k), `${k} was not recorded: ${kinds}`);
      assert.equal(events.find((e) => e.kind === 'session_end').session, 'other');
      assert.doesNotMatch(JSON.stringify([events, log(root, 'timings.jsonl')]), /anna/i);
    }
  });

  test('wave and skill are names too', () => {
    const root = project();
    recordMetric(root, { kind: 'blackboard_write', wave: '/Users/anna/prj', agent: 'x', skill: 'anna@example.com' });
    recordMetric(root, { kind: 'blackboard_write', wave: 'w3', agent: 'x', skill: 'core:review' });
    assert.deepEqual(log(root).map((e) => [e.wave, e.skill]), [['other', 'other'], ['w3', 'core:review']]);
  });

  test('a refused model counts as `other`, so the totals by model add up', () => {
    const events = [['claude-x-1', 3], ['anna@example.com', 4]].map(([model, input]) => toUsageEvent({ model, input }));
    assert.deepEqual(events.map((e) => e.model), ['claude-x-1', 'other']);
    const { byModel, total } = summarizeUsage(events);
    assert.equal(Object.values(byModel).reduce((n, t) => n + t.input, 0), total.input);
    assert.equal(toUsageEvent({ input: 1 }).model, undefined, 'no model is not a refused model');
  });

  test('every agent and skill name of this repository is kept', () => {
    const names = fs.readdirSync(PLUGINS).flatMap((p) => ['agents', 'skills'].flatMap((d) => {
      const dir = path.join(PLUGINS, p, d);
      return fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => `${p}:${f.replace(/\.md$/, '')}`) : [];
    }));
    assert.ok(names.length > 100, String(names.length));
    assert.deepEqual(names.filter((v) => !isName(v)), []);
  });

  test('both rules are linear on hostile text', () => {
    for (const unit of ['a', '-', '@a', '@a/', 'claude-', '[1m]', 'a:', 'anthropic/claude-', '.']) {
      const s = unit.repeat(Math.ceil(262_144 / unit.length));
      const t = performance.now();
      isName(s); isModelName(s); isName(`${s}!`); isModelName(`${s}!`);
      assert.ok(performance.now() - t < 200, unit);
    }
  });
});
