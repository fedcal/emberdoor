/**
 * Switched off in a terminal, with no session open, the plugin runs nothing and its files would stay. The next
 * session of the kernel removes them, unless the plugin is on in some other project (M66, clean removal).
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { dataFolder, hook, payload, PLUGIN, recordOf } from './helpers.mjs';
import { putIn } from './project-folder.mjs';

const KERNEL = path.join(PLUGIN, '..', 'emberdoor-core');
const skip = fs.existsSync(KERNEL) ? false : 'not measured: the kernel is not beside this plugin';
const ON = { enabledPlugins: { 'emberdoor-office@emberdoor': true } };
const OFF = { enabledPlugins: { 'emberdoor-office@emberdoor': false } };

/** A person with two projects and a record that the hook of the plugin wrote. */
function person(t, { user = OFF, here, there, notes, name = 'emberdoor-office-emberdoor' } = {}) {
  const home = fs.realpathSync(dataFolder(t));
  const [mine, other] = ['mine', 'other'].map((d) => path.join(home, d));
  for (const [dir, settings] of [[mine, here], [other, there]]) {
    fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
    if (settings) putIn(dir, '.claude/settings.local.json', settings);
  }
  if (user) putIn(home, '.claude/settings.json', user);
  if (notes !== null) putIn(home, '.claude.json', notes ?? { projects: { [mine]: {}, [other]: {} } });
  const data = path.join(home, '.claude', 'plugins', 'data', name);
  assert.equal(hook(data, payload('SessionStart')).status, 0);
  putIn(data, 'events.1.jsonl', '');
  putIn(data, 'notes.txt', 'a file the plugin never wrote\n');
  const { CLAUDE_CONFIG_DIR: _c, CLAUDE_CODE_PLUGIN_CACHE_DIR: _p, CLAUDE_PROJECT_DIR: _d, CLAUDE_PLUGIN_ROOT: _r, ...env } = process.env;
  const start = (more = { CLAUDE_PLUGIN_ROOT: KERNEL }) => spawnSync(process.execPath, [path.join(KERNEL, 'hooks', 'session-start.mjs')], {
    cwd: mine, env: { ...env, HOME: home, USERPROFILE: home, ...more }, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'SessionStart', session_id: 's-9', cwd: mine }), timeout: 30_000,
  });
  return { data, start, mine };
}
const there = (data) => ['events.jsonl', 'events.1.jsonl'].filter((f) => fs.existsSync(path.join(data, f))).length;

test('off everywhere: the next session leaves no event file, and touches nothing else', { skip }, (t) => {
  for (const settings of [OFF, {}]) {
    const { data, start } = person(t, { user: settings });
    assert.equal(start().status, 0);
    assert.equal(there(data), 0, JSON.stringify(settings));
    assert.ok(fs.existsSync(path.join(data, 'notes.txt')));
  }
});

test('on for the person, here, or in another project: the record of all stays', { skip }, (t) => {
  for (const where of [{ user: ON }, { here: ON }, { there: ON }, { user: ON, here: OFF }]) {
    const { data, start } = person(t, where);
    start();
    assert.equal(there(data), 2, JSON.stringify(where));
  }
});

test('when it cannot be told where the plugin is on, the record stays', { skip }, (t) => {
  for (const where of [{ notes: null }, { notes: 'not json' }, { there: 'not json' }, { user: '[]' }]) {
    const { data, start } = person(t, where);
    assert.equal(start().status, 0);
    assert.equal(there(data), 2, JSON.stringify(where));
  }
});

test('run by hand or by a test, and not by Claude Code, the hook removes nothing', { skip }, (t) => {
  const { data, start } = person(t);
  start({});
  assert.equal(there(data), 2);
});

test('a plugin given on the command line is in no settings file, so its record stays', { skip }, (t) => {
  const { data, start } = person(t, { name: 'emberdoor-office-inline' });
  start();
  assert.equal(there(data), 2);
});

test('a link in the place of the record is not followed', { skip: skip || (process.platform === 'win32' && 'links need a permission on Windows') }, (t) => {
  const { data, start, mine } = person(t);
  putIn(mine, 'theirs.jsonl', 'mine\n');
  fs.rmSync(recordOf(data));
  fs.symlinkSync(path.join(mine, 'theirs.jsonl'), recordOf(data));
  start();
  assert.equal(fs.readFileSync(path.join(mine, 'theirs.jsonl'), 'utf8'), 'mine\n');
});

test('it is quick: with two hundred projects a session starts within the usual time', { skip }, async (t) => {
  const { data, mine } = person(t);
  const home = path.dirname(mine);
  const projects = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [path.join(home, `p${i}`), {}]));
  for (const dir of Object.keys(projects)) putIn(dir, '.claude/settings.json', {});
  putIn(home, '.claude.json', { projects });
  const { forgetSwitchedOffOffice } = await import(new URL(`file://${path.join(KERNEL, 'lib', 'office-switched-off.mjs')}`));
  const from = performance.now();
  assert.equal(forgetSwitchedOffOffice({ root: mine, env: {}, home, managedDirs: [] }).length, 2);
  const took = performance.now() - from;
  t.diagnostic(`200 projects: ${took.toFixed(0)} ms`);
  assert.ok(took < 1000, `${took} ms`);
  assert.equal(there(data), 0);
});
