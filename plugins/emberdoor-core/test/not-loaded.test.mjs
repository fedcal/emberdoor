/**
 * What is enabled and not there: `emberdoor doctor` and `emberdoor profile` name a plugin that no
 * record of this computer has (#292), and `emberdoor tokens` never prints a count for a plugin it
 * did not find (#356).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../bin/emberdoor.mjs', import.meta.url));
const json = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
};

/** A project that enables `enabled`, on a computer whose record holds `installed`. */
function computer({ enabled, installed }) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-not-loaded-'));
  const home = path.join(base, 'home');
  const project = path.join(base, 'project');
  fs.mkdirSync(path.join(project, '.git'), { recursive: true });
  fs.mkdirSync(path.join(project, '.emberdoor'), { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  json(path.join(project, '.claude', 'settings.json'), { enabledPlugins: enabled });
  if (installed !== undefined) {
    const record = typeof installed === 'string'
      ? installed
      : { version: 2, plugins: Object.fromEntries(installed.map((k) => [k, [{ scope: 'user' }]])) };
    json(path.join(home, '.claude', 'plugins', 'installed_plugins.json'), record);
  }
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  for (const k of ['CLAUDE_CONFIG_DIR', 'CLAUDE_CODE_PLUGIN_CACHE_DIR', 'CLAUDE_PROJECT_DIR']) delete env[k];
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: project, env, encoding: 'utf8', input: '', timeout: 60_000 });
  return { run, clean: () => fs.rmSync(base, { recursive: true, force: true }) };
}

const CORE = 'emberdoor-core@emberdoor';
const DEV = 'emberdoor-dev@emberdoor';

for (const command of [['doctor'], ['profile']]) {
  test(`${command[0]} names a plugin that is enabled and not installed, with the command`, (t) => {
    const c = computer({ enabled: { [CORE]: true, [DEV]: true }, installed: [CORE] });
    t.after(c.clean);
    const r = c.run(...command);
    assert.match(r.stdout, /enabled but not installed/, r.stdout + r.stderr);
    assert.match(r.stdout, /claude plugin install emberdoor-dev@emberdoor/);
    assert.doesNotMatch(r.stdout, /claude plugin install emberdoor-core/);
  });

  test(`${command[0]} says nothing of it when the plugin is installed`, (t) => {
    const c = computer({ enabled: { [CORE]: true, [DEV]: true }, installed: [CORE, DEV] });
    t.after(c.clean);
    assert.doesNotMatch(c.run(...command).stdout, /not installed \(|enabled but not installed|claude plugin install/);
  });
}

test('a plugin switched off, and a plugin of somebody else, are not asked for', (t) => {
  const c = computer({ enabled: { [CORE]: true, [DEV]: false, 'other@elsewhere': true }, installed: [CORE] });
  t.after(c.clean);
  assert.doesNotMatch(c.run('doctor').stdout, /claude plugin install/);
});

test('a record that cannot be read is could-not-measure, not a list and not silence', (t) => {
  const c = computer({ enabled: { [CORE]: true }, installed: '{' });
  t.after(c.clean);
  const { stdout } = c.run('doctor');
  assert.match(stdout, /enabled plugins: could-not-measure/);
  assert.doesNotMatch(stdout, /claude plugin install/);
});

const surface = (stdout) => stdout.split('\n').find((l) => l.includes('plugin surface')) ?? '';

test('tokens: with no enabled plugin found the surface is not measured, never ~0', (t) => {
  const c = computer({ enabled: { 'emberdoor-nowhere@emberdoor': true }, installed: [] });
  t.after(c.clean);
  const { stdout } = c.run('tokens');
  assert.match(surface(stdout), /could not measure/, stdout);
  assert.match(surface(stdout), /emberdoor-nowhere/);
  assert.doesNotMatch(stdout, /~0 tokens — 0 agent|also adds ~0|add at most ~0/);
});

test('tokens: a count that leaves a plugin out says which', (t) => {
  const c = computer({ enabled: { [CORE]: true, 'emberdoor-nowhere@emberdoor': true }, installed: [] });
  t.after(c.clean);
  const { stdout } = c.run('tokens');
  assert.match(surface(stdout), /at least ~\d+ tokens/, stdout);
  assert.match(surface(stdout), /could not measure emberdoor-nowhere/);
});
