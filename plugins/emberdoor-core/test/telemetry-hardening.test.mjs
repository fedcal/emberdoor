/**
 * M100 review F4, F7 and F15: what the metrics log may hold, what it may be, and what may evict it.
 *
 *  - F4: gate events hold counts and ids only. A path becomes a hash, a tool or agent name keeps
 *    its name form (NAME) or becomes `other` (re-review N5, B3; the full table is in metrics-names.test.mjs), an override reason is stored as its length and hash.
 *  - F7: a FIFO or a link in place of `events.jsonl` is never written through and never blocks a
 *    hook; telemetry is skipped (POSIX only).
 *  - F15: `hook_timing` goes to its own file, so timing lines never evict gate events.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { recordMetric } from '../lib/emberdoor.mjs';
import { toUsageEvent } from '../lib/usage.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GUARD_BASH = path.join(HERE, '..', 'hooks', 'guard-bash.mjs');
const F = `.${'emberdoor'}`;
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function project() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-tele-')));
  dirs.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, F, 'metrics'), { recursive: true });
  fs.writeFileSync(path.join(root, F, 'config.json'), '{}');
  return root;
}
const metric = (root, name) => path.join(root, F, 'metrics', name);
const lines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const runHook = (root, command) => spawnSync(process.execPath, [GUARD_BASH], {
  input: JSON.stringify({ cwd: root, session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }),
  cwd: root, encoding: 'utf8', timeout: 6000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root },
});

describe('review F4: gate events hold counts and ids only', () => {
  test('a path becomes a hash; a name with spaces, slashes or @ becomes other', () => {
    const root = project();
    recordMetric(root, { kind: 'gate_warned', gate: 'read-before-write', file: 'src/CANARYdir/x.ts', tool: 'CANARY-tool /etc/passwd password@x' });
    recordMetric(root, { kind: 'gate_escalated', gate: 'protected-path', file: 'deploy/CANARYdir/prod.yml', agentType: 'a b/c@d' });
    const text = fs.readFileSync(metric(root, 'events.jsonl'), 'utf8');
    assert.ok(!text.includes('CANARYdir'));
    assert.ok(!/ \/|\/etc|@/.test(text.replace(/"(?:ts|rulesetVersion)":"[^"]+"/g, '')), text);
    const [w, e] = lines(metric(root, 'events.jsonl'));
    assert.match(w.fileHash, /^[0-9a-f]{16}$/);
    assert.equal(w.file, undefined);
    assert.ok(!text.includes('CANARY'), text);
    assert.equal(w.tool, 'other');
    assert.equal(e.agentType, 'other');
  });

  test('an override reason is stored as its length and a hash, never as text', () => {
    const root = project();
    recordMetric(root, { kind: 'gate_override_used', gate: 'db-drop', reason: 'CANARY-overridereason /Users/x' });
    const [o] = lines(metric(root, 'events.jsonl'));
    assert.equal(o.reason, undefined);
    assert.equal(o.reasonLength, 'CANARY-overridereason /Users/x'.length);
    assert.match(o.reasonHash, /^[0-9a-f]{16}$/);
  });

  test('N5: through the real hooks, no part of a free-text name reaches either log', () => {
    const root = project();
    const evil = 'CANARYtool a@b /x';
    const payload = { cwd: root, session_id: 's CANARYsession', agent_type: 'CANARYagent /x', tool_use_id: 'CANARYuse /x', tool_input: { command: ['git', 'push', '--force', 'origin', 'main'].join(' ') } };
    for (const [hook, event, tool] of [['guard-bash.mjs', 'PreToolUse', 'Bash'], ['guard-bash.mjs', 'PreToolUse', evil], ['permission-denied.mjs', 'PermissionDenied', evil]]) {
      const r = spawnSync(process.execPath, [path.join(HERE, '..', 'hooks', hook)], {
        input: JSON.stringify({ ...payload, hook_event_name: event, tool_name: tool, reason: '[x]' }),
        cwd: root, encoding: 'utf8', timeout: 6000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root },
      });
      assert.equal(r.error, undefined);
    }
    spawnSync(process.execPath, [GUARD_BASH], {
      input: JSON.stringify({ ...payload, hook_event_name: 'PreSkillShellCommand', tool_name: 'Bash', command_name: 'CANARYskill /x' }),
      cwd: root, encoding: 'utf8', timeout: 6000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root },
    });
    const events = lines(metric(root, 'events.jsonl'));
    assert.ok(events.some((e) => e.kind === 'gate_blocked' && e.skill === 'other'));
    assert.ok(events.some((e) => e.kind === 'gate_blocked' && e.agentType === 'other'));
    assert.ok(events.some((e) => e.kind === 'gate_decision' && e.tool === 'other'));
    assert.ok(!JSON.stringify([events, lines(metric(root, 'timings.jsonl'))]).includes('CANARY'));
  });

  test('B3: a name that is an identifier is stored whole, model and agent included; the rest is `other`', () => {
    const root = project();
    const KEEP = ['claude-x-1[1m]', 'anthropic/claude-x-1@20260101', 'us.vendor.model-v1:0', 'opus'];
    for (const v of KEEP) recordMetric(root, toUsageEvent({ model: v, agent: 'core:reviewer', skill: '@acme/lint', input: 1 }));
    recordMetric(root, { kind: 'model_switch', from: KEEP[0], to: KEEP[1] });
    recordMetric(root, { kind: 'usage', model: 'CANARY free text', agent: 'CANARY text', input: 1 });
    const all = lines(metric(root, 'events.jsonl'));
    assert.deepEqual(all.slice(0, 4).map((e) => [e.model, e.agent, e.skill]), KEEP.map((v) => [v, 'core:reviewer', '@acme/lint']));
    assert.deepEqual([all[4].from, all[4].to], KEEP.slice(0, 2));
    assert.deepEqual([all[5].model, all[5].agent], ['other', 'other']);
  });

  test('B3: a name too long to be an identifier is `other`, never a cut one', () => {
    const root = project();
    recordMetric(root, { kind: 'gate_blocked', gate: 'db-drop', tool: 'a'.repeat(128) });
    recordMetric(root, { kind: 'gate_blocked', gate: 'db-drop', tool: 'a'.repeat(129) });
    assert.deepEqual(lines(metric(root, 'events.jsonl')).map((e) => e.tool), ['a'.repeat(128), 'other']);
  });

  test('twin: a plain tool name and an id are kept as they are', () => {
    const root = project();
    recordMetric(root, { kind: 'gate_blocked', gate: 'db-drop', tool: 'mcp__github__create_issue' });
    assert.equal(lines(metric(root, 'events.jsonl'))[0].tool, 'mcp__github__create_issue');
  });
});

describe('review F7: a FIFO or a link in place of the log', { skip: process.platform === 'win32' }, () => {
  test('a FIFO: an allowed command passes quickly and a block still blocks', () => {
    const root = project();
    assert.equal(spawnSync('mkfifo', [metric(root, 'events.jsonl')]).status, 0);
    const t = performance.now();
    const ok = runHook(root, 'ls');
    assert.equal(ok.status, 0, ok.error?.code ?? ok.stderr);
    assert.ok(performance.now() - t < 5000);
    const blocked = runHook(root, ['git', 'push', '--force', 'origin', 'main'].join(' '));
    assert.equal(blocked.status, 2, blocked.error?.code ?? '');
  });

  test('a link: the target is never written', () => {
    const root = project();
    const outside = path.join(root, 'outside.txt');
    fs.writeFileSync(outside, 'original\n');
    fs.symlinkSync(outside, metric(root, 'events.jsonl'));
    runHook(root, ['git', 'push', '--force', 'origin', 'main'].join(' '));
    recordMetric(root, { kind: 'gate_blocked', gate: 'db-drop', tool: 'Bash' });
    assert.equal(fs.readFileSync(outside, 'utf8'), 'original\n');
  });

  test('N6: a link in place of the metrics directory is not followed', () => {
    const root = project();
    const outside = path.join(root, 'elsewhere');
    fs.mkdirSync(outside);
    const dir = path.dirname(metric(root, 'events.jsonl'));
    fs.rmdirSync(dir);
    fs.symlinkSync(outside, dir);
    const blocked = runHook(root, ['git', 'push', '--force', 'origin', 'main'].join(' '));
    assert.equal(blocked.status, 2, 'the gate still blocks');
    recordMetric(root, { kind: 'gate_blocked', gate: 'db-drop', tool: 'Bash' });
    assert.deepEqual(fs.readdirSync(outside), []);
  });

  test('twin: a regular log is still written', () => {
    const root = project();
    recordMetric(root, { kind: 'gate_blocked', gate: 'db-drop', tool: 'Bash' });
    assert.equal(lines(metric(root, 'events.jsonl')).length, 1);
  });
});

describe('review F15: timings never evict gate events', () => {
  test('hook_timing goes to timings.jsonl; events.jsonl keeps the gate event', () => {
    const root = project();
    recordMetric(root, { kind: 'gate_blocked', gate: 'db-drop', tool: 'Bash' });
    for (let i = 0; i < 200; i += 1) recordMetric(root, { kind: 'hook_timing', hook: 'guard-bash', event: 'PreToolUse', tool: 'Bash', exit: 0, duration_ms: 20 });
    const events = lines(metric(root, 'events.jsonl'));
    assert.deepEqual(events.map((e) => e.kind), ['gate_blocked']);
    assert.equal(lines(metric(root, 'timings.jsonl')).length, 200);
  });

  test('a guard-bash run writes its timing to timings.jsonl', () => {
    const root = project();
    assert.equal(runHook(root, 'ls').status, 0);
    assert.equal(lines(metric(root, 'timings.jsonl')).filter((e) => e.kind === 'hook_timing').length, 1);
    assert.equal(lines(metric(root, 'events.jsonl')).filter((e) => e.kind === 'hook_timing').length, 0);
  });
});
