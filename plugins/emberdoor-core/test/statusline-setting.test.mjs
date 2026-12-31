/** ROADMAP M66, REQ-ECCP-026: `emberdoor profile --statusline` shows the change first, then makes that change and no other. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { spawnSync } from './bounded-spawn.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
const LINE = { type: 'command', command: 'emberdoor statusline', refreshInterval: 10 };
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const folder = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-line-'))); dirs.push(d); return d; };
const put = (file, content) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content)); };

function world({ project, local, user } = {}) {
  const [root, home] = [folder(), folder()];
  fs.mkdirSync(path.join(root, '.git'));
  const settings = path.join(root, '.claude', 'settings.json');
  if (project) put(settings, project);
  if (local) put(path.join(root, '.claude', 'settings.local.json'), local);
  if (user) put(path.join(home, '.claude', 'settings.json'), user);
  const { CLAUDE_CONFIG_DIR: _c, ...env } = process.env;
  const run = (...args) => spawnSync(process.execPath, [CLI, 'profile', ...args], { cwd: root, encoding: 'utf8', env: { ...env, HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: root } });
  return { root, home, settings, run, now: () => JSON.parse(fs.readFileSync(settings, 'utf8')) };
}

test('it prints what it adds, then adds that key alone', () => {
  const before = { model: 'opus', permissions: { deny: ['Read(./.env)'] }, hooks: {} };
  const { root, home, run, now } = world({ project: before });
  const r = run('--statusline');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(now(), { ...before, statusLine: LINE });
  assert.ok(r.stdout.indexOf('+   "statusLine"') >= 0 && r.stdout.indexOf('+   "statusLine"') < r.stdout.indexOf('Written'), r.stdout);
  assert.deepEqual(fs.readdirSync(root).sort(), ['.claude', '.git']);
  assert.deepEqual(fs.readdirSync(home), []);
  const again = run('--statusline');
  assert.equal(again.status, 0);
  assert.match(again.stdout, /already/);
});

test('a project with no settings file gets one that holds only this', () => {
  const { run, now } = world();
  assert.equal(run('--statusline').status, 0);
  assert.deepEqual(now(), { statusLine: LINE });
});

test('a status line that somebody chose is never replaced or hidden, wherever it is', () => {
  const mine = { statusLine: { type: 'command', command: 'MARKER' } };
  for (const where of ['project', 'local', 'user']) {
    const { settings, run } = world({ [where]: mine });
    const before = fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : null;
    const r = run('--statusline');
    assert.equal(r.status, 1, where);
    assert.match(r.stderr, /already have a status line/);
    assert.doesNotMatch(r.stdout + r.stderr, /MARKER/, 'the command of the person is not repeated');
    assert.equal(fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : null, before, where);
  }
});

test('a settings file that cannot be read is left as it is, and a profile is not applied in the same step', () => {
  for (const where of ['project', 'local', 'user']) {
    const { settings, run } = world({ [where]: '{ "model": "opus", }' });
    const before = fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : null;
    assert.equal(run('--statusline').status, 1, where);
    assert.equal(fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : null, before);
  }
  const { root, run } = world();
  assert.equal(run('startup-mvp', '--statusline').status, 1);
  assert.equal(run('--statusline', '--scale', 'solo').status, 1);
  assert.deepEqual(fs.readdirSync(root), ['.git']);
});

test('it refuses a folder that is no project, as every profile does', () => {
  const { root, run } = world();
  fs.rmdirSync(path.join(root, '.git'));
  assert.equal(run('--statusline').status, 1);
  assert.deepEqual(fs.readdirSync(root), []);
});
