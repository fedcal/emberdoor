/**
 * What `emberdoor doctor` says in a project that nobody set up yet, and how that differs from a
 * project whose setup broke. Not set up is could-not-measure (exit 2): there is nothing to check and
 * nothing is wrong. A lost config.json or an unusable state folder is a violation (exit 1). Every
 * instruction it prints has to work for whoever reads it: no bare `emberdoor` command exists.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(PLUGIN, 'bin', 'emberdoor.mjs');
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-new-project-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const HOME = path.join(root, 'home');
fs.mkdirSync(HOME);

function makeProject() {
  const dir = fs.mkdtempSync(path.join(root, 'project-'));
  fs.mkdirSync(path.join(dir, '.git'));
  return dir;
}

function run(cwd, args, more = {}) {
  const env = { ...process.env, HOME, USERPROFILE: HOME, AI_AGENT: SUPPORTED_AI_AGENT, ...more };
  for (const name of ['CLAUDECODE', 'CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR', 'CLAUDE_CONFIG_DIR']) delete env[name];
  return spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8' });
}

const state = (dir, ...parts) => path.join(dir, '.emberdoor', ...parts);
const NOT_SET_UP = / CNM {3}this project is not set up for Emberdoor yet\n {9}(.+)\n/;

test('a project that nobody set up is not measured, not failed, and doctor writes nothing in it', () => {
  const dir = makeProject();
  const r = run(dir, ['doctor']);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, / FAIL /);
  assert.equal(NOT_SET_UP.exec(r.stdout)?.[1], state(dir), 'the first line under it is the folder that was looked for: the desktop app reads it');
  assert.equal(r.stdout.match(/not set up/g).length, 1, 'it is said once');
  assert.doesNotMatch(r.stdout, /config\.json missing|index not built|INDEX\.md is missing/, 'what follows from it is not said as more trouble');
  assert.deepEqual(fs.readdirSync(dir), ['.git']);
});

test('the command it gives for Claude Code is a skill of this plugin that a person can start', () => {
  const [, plugin, skill] = /type \/([a-z-]+):([a-z-]+) in Claude Code/.exec(run(makeProject(), ['doctor']).stdout);
  assert.equal(plugin, JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8')).name);
  const text = fs.readFileSync(path.join(PLUGIN, 'skills', skill, 'SKILL.md'), 'utf8');
  assert.match(text, new RegExp(`^name: ${skill}$`, 'm'));
  assert.doesNotMatch(text, /^user-invocable: false$/m);
  assert.match(text, /bin\/emberdoor\.mjs" init/);
});

test('the command it gives for a terminal sets the project up, and then every check passes', () => {
  const dir = makeProject();
  const [, program] = /node "(.+emberdoor\.mjs)" init$/m.exec(run(dir, ['doctor']).stdout);
  assert.equal(fs.realpathSync(program), fs.realpathSync(CLI));
  assert.equal(run(dir, ['init']).status, 0);
  const r = run(dir, ['doctor']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /not set up/);
});

test('a folder that holds only the delivery file was never set up either', () => {
  const dir = makeProject();
  fs.mkdirSync(state(dir));
  fs.writeFileSync(state(dir, 'delivery.json'), '{}\n');
  const r = run(dir, ['doctor']);
  assert.match(r.stdout, NOT_SET_UP);
  assert.doesNotMatch(r.stdout, /config\.json missing|INDEX\.md is missing/);
  assert.equal(r.status, 2, r.stdout);
});

test('a project that was set up and lost its config.json is broken, and the way to repair it works', () => {
  const dir = makeProject();
  run(dir, ['init']);
  fs.rmSync(state(dir, 'config.json'));
  const r = run(dir, ['doctor']);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, / FAIL {2}config\.json missing — running on built-in defaults\n {9}.+config\.json\n {9}.*type \/emberdoor-core:emberdoor-init in Claude Code/);
  assert.doesNotMatch(r.stdout, /not set up/);
  run(dir, ['init']);
  assert.equal(run(dir, ['doctor']).status, 0);
});

test('a state folder that is a link to nowhere is broken, and is not said to exist', (t) => {
  const dir = makeProject();
  try { fs.symlinkSync(path.join(dir, 'gone'), state(dir), 'junction'); } catch { return t.skip('no links on this system'); }
  const r = run(dir, ['doctor']);
  assert.equal(r.status, 1, r.stdout);
  assert.doesNotMatch(r.stdout, /not set up|FAIL.*state directory exists/);
  assert.match(r.stdout, / FAIL {2}project state directory cannot be used: it is a link to nowhere or not a folder\n/);
});

test('a new project in which something is really broken still fails', () => {
  const empty = path.join(root, 'no-programs');
  fs.mkdirSync(empty, { recursive: true });
  const r = run(makeProject(), ['doctor'], { PATH: empty, Path: empty });
  assert.match(r.stdout, / FAIL {2}`node` on PATH could not be started/);
  assert.match(r.stdout, NOT_SET_UP);
  assert.equal(r.status, 1);
});

test('no instruction names a bare `emberdoor init`, and a passed check gives no way out of a trouble', () => {
  const broken = makeProject();
  run(broken, ['init']);
  fs.rmSync(state(broken, 'config.json'));
  for (const dir of [makeProject(), broken]) {
    const said = run(dir, ['doctor']).stdout;
    assert.doesNotMatch(said, /`emberdoor init`/);
    assert.match(said, / {2}ok {3}node runtime .+\n {9}.+ — the gate hooks run this binary\n/);
    assert.doesNotMatch(said, /to recover/);
  }
  const noNode = run(broken, ['doctor'], { PATH: HOME, Path: HOME }).stdout;
  assert.match(noNode, /could not be started.+\n.+disable the plugin with \/plugin to recover/, 'where it failed the way out stays');
});
