/**
 * The files under `.foundry/` are input: a project can arrive with any content in them. Here, what a
 * hostile or broken one must not do to the gates, the hooks and the terminal.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs, readConfig } from '../lib/foundry.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.join(CORE, '..');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function project(files = {}) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-state-')));
  made.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  ensureDirs(root);
  for (const [name, value] of Object.entries(files)) fs.writeFileSync(path.join(root, '.foundry', name), typeof value === 'string' ? value : JSON.stringify(value));
  return root;
}
function environment() {
  const env = { ...process.env, AI_AGENT: SUPPORTED_AI_AGENT };
  for (const k of ['CLAUDE_PROJECT_DIR', 'FOUNDRY_PROJECT_DIR', 'FOUNDRY_PROFILES_DIR']) delete env[k];
  return env;
}
const LIMIT_MS = 8000;
function hook(root, name, payload, plugin = 'foundry-core') {
  return spawnSync(process.execPath, [path.join(PLUGINS, plugin, 'hooks', `${name}.mjs`)], {
    cwd: root, encoding: 'utf8', env: environment(), timeout: LIMIT_MS, input: JSON.stringify({ cwd: root, session_id: 'state-input', ...payload }),
  });
}
const cli = (root, ...args) => spawnSync(process.execPath, [path.join(CORE, 'bin', 'foundry.mjs'), ...args], { cwd: root, encoding: 'utf8', env: environment(), timeout: 20_000 });

const push = (root) => hook(root, 'guard-bash', { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git push --force origin main' } });
const harmless = (root) => hook(root, 'guard-bash', { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } });
const claim = (root) => hook(root, 'guard-claims', { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: 'landing-page.md', content: 'Trusted by Google' } }, 'foundry-growth');
const start = (root) => hook(root, 'session-start', { hook_event_name: 'SessionStart', source: 'startup' });
const stop = (root) => hook(root, 'stop-verify', { hook_event_name: 'Stop', transcript_path: path.join(root, 'none.jsonl') });
const denied = (r) => r.status === 2 || /"permissionDecision":"(deny|ask)"/.test(r.stdout);

describe('an override counts only until a date', () => {
  const override = (gate, expires) => ({ 'overrides.json': { overrides: [{ gate, reason: 'a reason', expires }] } });
  const future = `${new Date().getUTCFullYear() + 1}-01-31`;
  for (const expires of ['never', true, {}, '9999', '2020-01-01', '9999-99-99', undefined, `${future} or so`]) {
    test(`expires: ${JSON.stringify(expires)} releases nothing`, () => {
      assert.ok(denied(push(project(override('git-push-force', expires)))), 'the push passed');
      assert.ok(denied(claim(project(override('growth-claim-substantiation', expires)))), 'the claim passed');
    });
  }
  test('a date in the future still does', () => {
    assert.equal(push(project(override('git-push-force', future))).status, 0);
    assert.ok(!denied(claim(project(override('growth-claim-substantiation', future)))));
  });
  test('doctor names an override without a usable date', () => {
    const r = cli(project({ 'config.json': {}, ...override('git-push-force', 'never') }), 'doctor');
    assert.match(r.stdout, /FAIL\s+no expired gate overrides still in the file\s+git-push-force \(expires is not a YYYY-MM-DD date\)/);
  });
});

describe('a configuration key that every object already has', () => {
  for (const key of ['constructor', 'toString', 'hasOwnProperty']) {
    for (const nested of [false, true]) {
      test(`${nested ? 'memoryRetrieval.' : ''}${key} is an unknown setting like any other`, () => {
        const text = nested ? `{"memoryRetrieval":{"${key}":"x"}}` : `{"${key}":"x"}`;
        const root = project({ 'config.json': text });
        assert.equal(harmless(root).status, 0, 'an ordinary command was denied');
        assert.ok(denied(push(root)));
        for (const run of [start, stop]) assert.equal(run(root).stderr, '', 'the hook ended with an error');
        assert.match(start(root).stdout, /Foundry project state/);
        assert.match(cli(root, 'doctor').stdout, new RegExp(`unknown setting "${nested ? 'memoryRetrieval\\.' : ''}${key}"`));
      });
    }
  }
  test('__proto__ brings no setting in', () => {
    const inherited = '{"__proto__":{"connectors":{"gate":false},"scale":"x"},"memoryRetrieval":{"__proto__":{"other":1}}}';
    const { config } = readConfig(project({ 'config.json': inherited }));
    assert.equal(config.scale, undefined);
    assert.notEqual(config.connectors?.gate, false);
    assert.equal(config.memoryRetrieval.other, undefined);
  });
});

describe('a state file that is not a plain file, or is far too large', () => {
  const invoice = (root) => hook(root, 'connector-gate', { hook_event_name: 'PreToolUse', tool_name: 'mcp__acme__send_invoice', tool_input: {} });
  const ledger = (root) => hook(root, 'action-ledger', { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'git push' }, tool_response: {} }, 'foundry-business');
  const answered = (r) => assert.equal(r.error, undefined, 'the hook waited until its time ran out');
  /** A pipe nobody writes to: reading it never ends. False where there are none. */
  function pipe(root, name) {
    const file = path.join(root, '.foundry', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.rmSync(file, { force: true });
    return process.platform !== 'win32' && spawnSync('mkfifo', [file]).status === 0;
  }

  for (const [name, runs] of Object.entries({
    'config.json': [push, claim, ledger, start, stop],
    'overrides.json': [push, claim],
    'approvals.json': [invoice],
    'memory/facts/fact-0001.md': [start],
    'runbooks/deploy.md': [start],
    'memory/INDEX.md': [start],
    'scratch/corrections/candidates.jsonl': [start],
  })) {
    test(`a pipe at ${name}`, (t) => {
      const root = project({ 'config.json': { scale: 'a scale nobody defined' } }); // the strictest: approvals are read
      if (!pipe(root, name)) return t.skip('no pipes here');
      for (const run of runs) {
        const r = run(root);
        answered(r);
        if ([push, claim, invoice].includes(run)) assert.ok(denied(r), 'the gate let the call through');
      }
    });
  }

  test('a configuration of 20 MB is not read, so the gate stays on', () => {
    const root = project({ 'config.json': `{"enforcement":"off"}${' '.repeat(20_000_000)}` });
    assert.ok(denied(push(root)));
    assert.match(cli(root, 'doctor').stdout, /config\.json/);
  });
});
