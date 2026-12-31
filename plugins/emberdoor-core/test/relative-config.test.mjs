// A relative CLAUDE_CONFIG_DIR names another folder in each place Claude Code or a command starts from. The
// deny rules of the person must hold all the same (lib/renamed-rules.mjs), and nothing may be written there.
import './fixtures/own-home.mjs';
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { PRODUCT_NAMES } from '../lib/names.mjs';
import { hookResult } from './hook-wire.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const [FORMER, NOW] = [PRODUCT_NAMES[0], PRODUCT_NAMES.at(-1)];
const TOOL = (name) => `mcp__plugin_${name}-core_${name}__memory_write`;
const DENY = { permissions: { deny: [TOOL(FORMER)] } };

let base; let root; let home;
const put = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data, null, 2)); };
beforeEach(() => {
  base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-relative-')));
  root = path.join(base, 'p'); home = path.join(base, 'home');
  for (const d of [path.join(root, '.git'), path.join(root, 'packages', 'a'), home]) fs.mkdirSync(d, { recursive: true });
  ensureDirs(root);
});
afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

function start(script, args, { cwd = root, conf = 'conf', project = null, input } = {}) {
  const { CLAUDE_PROJECT_DIR, EMBERDOOR_PROJECT_DIR, CLAUDECODE, ...rest } = process.env;
  const env = { ...rest, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: conf, ...(project && { CLAUDE_PROJECT_DIR: project }) };
  return spawnSync(process.execPath, [path.join(CORE, ...script), ...args], { cwd, env, encoding: 'utf8', input });
}
const gate = (cwd, options) => {
  const r = start(['hooks', 'connector-gate.mjs'], [], { ...options, cwd, input: JSON.stringify({ cwd, hook_event_name: 'PreToolUse', tool_name: TOOL(NOW), tool_input: {} }) });
  return hookResult(r, 'connector-gate')?.hookSpecificOutput?.permissionDecision ?? null;
};
const migrate = (...args) => start(['bin', 'emberdoor.mjs'], ['migrate', ...args]);
const files = (dir) => fs.readdirSync(dir, { recursive: true }).map(String).sort();

describe('a deny rule written under a former name holds', () => {
  test('without a rule the gate has no opinion', () => assert.equal(gate(root), null));
  test('from the folder of the project and from one below it', () => {
    put(path.join(root, 'conf', 'settings.json'), DENY);
    assert.equal(gate(root), 'deny');
    assert.equal(gate(path.join(root, 'packages', 'a')), 'deny');
  });
  test('outside a repository too', () => {
    fs.rmSync(path.join(root, '.git'), { recursive: true });
    put(path.join(root, 'conf', 'settings.json'), DENY);
    assert.equal(gate(path.join(root, 'packages', 'a')), 'deny');
  });
  test('from a folder outside, when Claude Code names the project', () => {
    put(path.join(root, 'conf', 'settings.json'), DENY);
    assert.equal(gate(home, { project: root }), 'deny');
  });
  test('with a path that climbs', () => {
    put(path.join(base, 'conf', 'settings.json'), DENY);
    assert.equal(gate(path.join(root, 'packages', 'a'), { conf: path.join('..', 'conf') }), 'deny');
  });
  test('in ~/.claude, where it is when the setting is not followed', () => {
    put(path.join(home, '.claude', 'settings.json'), DENY);
    assert.equal(gate(path.join(root, 'packages', 'a')), 'deny');
  });
  test('an allow rule there still opens nothing', () => {
    put(path.join(root, 'conf', 'settings.json'), { permissions: { allow: [TOOL(FORMER)] } });
    assert.equal(gate(root), null);
  });
});

describe('migrate writes nothing where a relative setting leads', () => {
  const realRepository = () => {
    fs.rmSync(path.join(root, '.git'), { recursive: true });
    spawnSync('git', ['init', '-q', root]);
    fs.writeFileSync(path.join(root, '.gitignore'), '*\n'); // git would not show a copy: nothing else stops the write
  };
  test('it says what is missing, and why it did not write it', () => {
    realRepository();
    const file = path.join(root, 'conf', 'settings.json');
    put(file, DENY);
    const [text, before] = [fs.readFileSync(file, 'utf8'), files(path.join(root, 'conf'))];
    for (const args of [[], ['--apply']]) {
      const r = migrate(...args);
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stdout, /not done[^\n]*conf[^\n]*settings\.json[^\n]*CLAUDE_CONFIG_DIR[^\n]*relative/);
      assert.ok(r.stdout.includes(TOOL(NOW)), r.stdout);
    }
    assert.equal(fs.readFileSync(file, 'utf8'), text);
    assert.deepEqual(files(path.join(root, 'conf')), before);
  });
  test('nor in ~/.claude, which it does not know to be the one in use', () => {
    const file = path.join(home, '.claude', 'settings.json');
    put(file, DENY);
    const text = fs.readFileSync(file, 'utf8');
    const r = migrate('--apply');
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /not done[^\n]*settings\.json[^\n]*relative/);
    assert.equal(fs.readFileSync(file, 'utf8'), text);
    assert.deepEqual(files(home), ['.claude', path.join('.claude', 'settings.json')]);
  });
  test('the settings of the project are still written', () => {
    realRepository();
    const file = path.join(root, '.claude', 'settings.local.json');
    put(file, DENY);
    const r = migrate('--apply');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(fs.readFileSync(file, 'utf8').includes(TOOL(NOW)));
  });
  test('with nothing to change it has nothing to say', () => {
    const r = migrate();
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /Nothing to migrate/);
  });
});

test('doctor names a relative setting, whatever the learning is set to', () => {
  assert.match(start(['bin', 'emberdoor.mjs'], ['doctor']).stdout, /note\s+[^\n]*CLAUDE_CONFIG_DIR[^\n]*relative[^\n]*\n[^\n]*full path/);
});
