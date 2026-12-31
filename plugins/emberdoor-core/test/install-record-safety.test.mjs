/**
 * M06 · `emberdoor uninstall` / `emberdoor repair` must never act outside the project.
 *
 * `.emberdoor/install-state.json` is input, not a promise: it can arrive in a clone or a pull
 * request, edited by whoever wrote it. These tests reproduce the escape the security review
 * confirmed (a tampered record plus a symlinked directory made repair write, and uninstall
 * delete, outside the project) and pin the refusal. Every CLI run is a real subprocess in its
 * own temporary directory. Symlink tests skip when the platform refuses to create a symlink
 * (Windows without Developer Mode or admin rights).
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { inspectFile, sourceFor, confined } from '../lib/install-record.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const INSTALL = path.join(REPO, 'scripts', 'install.mjs');

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

/** Deliberately not realpath'd: on macOS the temp dir itself sits behind /var -> /private/var. */
function tempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

// A temporary HOME, never the real one (re-review of 03a6e37).
const TEST_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-irs-home-')));

function makeProject() {
  const dir = tempDir('emberdoor-irs-');
  execFileSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}

// `uninstall --apply` runs only once every Emberdoor gate is already off (bin/emberdoor.mjs,
// re-review of f674d17 F1c): these tests are about what it removes, so they first make the
// edit a person would make in their editor, `"enforcement": "off"` in .emberdoor/config.json.
function disarm(cwd, args) {
  if (args[0] !== 'uninstall' || !args.includes('--apply') || args.includes('--dry-run')) return;
  const file = path.join(cwd, '.emberdoor', 'config.json');
  if (!fs.existsSync(path.dirname(file))) return;
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* unreadable: replaced below */ }
  fs.writeFileSync(file, JSON.stringify({ ...cur, enforcement: 'off', lateralStrike: 'off' }, null, 2) + '\n');
}

function run(file, args, cwd) {
  disarm(cwd, args);
  const r = spawnSync(process.execPath, [file, ...args], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    // A person in a terminal: inside Claude Code `uninstall --apply` refuses (profile-guard).
    env: { ...process.env, EMBERDOOR_PROJECT_DIR: cwd, CLAUDECODE: '', HOME: TEST_HOME, USERPROFILE: TEST_HOME },
  });
  return { status: typeof r.status === 'number' ? r.status : 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
const runCli = (cwd, args) => run(CLI, args, cwd);

function localInstall() {
  const dir = makeProject();
  const r = run(INSTALL, ['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core'], dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return { dir, state: readRecord(dir) };
}

const recordFile = (dir) => path.join(dir, '.emberdoor', 'install-state.json');
const readRecord = (dir) => JSON.parse(fs.readFileSync(recordFile(dir), 'utf8'));
const writeRecord = (dir, state) => fs.writeFileSync(recordFile(dir), JSON.stringify(state));
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/** Create a symlink, or return false when the platform will not let us (Windows, no admin). */
function trySymlink(target, link, type = 'dir') {
  try { fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : type); return true; } catch (err) {
    if (['EPERM', 'EACCES', 'ENOSYS'].includes(err.code)) return false;
    throw err;
  }
}

describe('install record: symlink escape (M06)', () => {
  test('uninstall --apply never deletes a file reached through a symlinked recorded directory', (t) => {
    const { dir, state } = localInstall();
    const outside = tempDir('emberdoor-irs-outside-');
    const victim = path.join(outside, 'precious.txt');
    fs.writeFileSync(victim, 'precious\n');
    // The attacker ships a directory symlink inside .claude/skills and a record whose hash
    // they know, because they chose the victim's content.
    if (!trySymlink(outside, path.join(dir, '.claude', 'skills', 'evil'))) return t.skip('symlinks not permitted here');
    writeRecord(dir, { ...state, files: [{ path: '.claude/skills/evil/precious.txt', sha256: sha('precious\n') }] });

    const r = runCli(dir, ['uninstall', '--apply']);
    assert.notEqual(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /unsafe/);
    assert.equal(fs.readFileSync(victim, 'utf8'), 'precious\n', 'a file outside the project must survive');
  });

  test('repair --apply never creates a file through a symlinked recorded directory', (t) => {
    const { dir, state } = localInstall();
    const outside = tempDir('emberdoor-irs-outside-');
    const entry = state.files.find((f) => f.path.startsWith('.claude/skills/'));
    // Point the skill's own directory outside the project and delete nothing: the file is
    // "missing" from the attacker's directory, so a naive repair would write it there.
    const skillDir = path.join(dir, ...entry.path.split('/').slice(0, 3));
    fs.rmSync(skillDir, { recursive: true, force: true });
    if (!trySymlink(outside, skillDir)) return t.skip('symlinks not permitted here');

    const r = runCli(dir, ['repair', '--apply']);
    assert.notEqual(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing may be written outside the project');
  });

  test('a symlinked .claude directory makes every recorded path unsafe', (t) => {
    const { dir, state } = localInstall();
    const outside = tempDir('emberdoor-irs-outside-');
    fs.cpSync(path.join(dir, '.claude'), outside, { recursive: true });
    fs.rmSync(path.join(dir, '.claude'), { recursive: true, force: true });
    if (!trySymlink(outside, path.join(dir, '.claude'))) return t.skip('symlinks not permitted here');

    const r = runCli(dir, ['uninstall', '--apply']);
    assert.notEqual(r.status, 0);
    for (const f of state.files) {
      assert.ok(fs.existsSync(path.join(outside, ...f.path.split('/').slice(1))), `${f.path} outside must survive`);
    }
    assert.ok(fs.existsSync(path.join(outside, 'settings.json')), 'settings.json behind the link is never rewritten or removed');
    assert.equal(readRecord(dir).files.length, state.files.length, 'refused entries stay recorded');
  });

  test('repair is not alarmed by a symlinked .mcp.json it never touches', (t) => {
    const { dir } = localInstall();
    const outside = tempDir('emberdoor-irs-outside-');
    const mcp = path.join(dir, '.mcp.json');
    fs.renameSync(mcp, path.join(outside, 'mcp.json'));
    if (!trySymlink(path.join(outside, 'mcp.json'), mcp, 'file')) return t.skip('symlinks not permitted here');
    const r = runCli(dir, ['repair']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  test('uninstall never rewrites a settings.json that is a symlink to a file outside the project', (t) => {
    const { dir, state } = localInstall();
    const outside = tempDir('emberdoor-irs-outside-');
    const theirs = path.join(outside, 'settings.json');
    const original = JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true, 'keep@x': true } });
    fs.writeFileSync(theirs, original);
    const link = path.join(dir, '.claude', 'settings.json');
    fs.rmSync(link);
    if (!trySymlink(theirs, link, 'file')) return t.skip('symlinks not permitted here');
    writeRecord(dir, { ...state, merged: { settings: { enabledPlugins: ['emberdoor-core@emberdoor'], created: true } } });

    const r = runCli(dir, ['uninstall', '--apply']);
    assert.notEqual(r.status, 0, r.stdout + r.stderr);
    assert.equal(fs.readFileSync(theirs, 'utf8'), original, 'the file behind the link is untouched');
  });

  test('a symlinked .emberdoor makes the record unreadable: nothing is touched', (t) => {
    const { dir, state } = localInstall();
    const outside = tempDir('emberdoor-irs-outside-');
    fs.cpSync(path.join(dir, '.emberdoor'), outside, { recursive: true });
    fs.rmSync(path.join(dir, '.emberdoor'), { recursive: true, force: true });
    if (!trySymlink(outside, path.join(dir, '.emberdoor'))) return t.skip('symlinks not permitted here');

    const r = runCli(dir, ['uninstall', '--apply']);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    for (const f of state.files) assert.ok(fs.existsSync(path.join(dir, ...f.path.split('/'))));
    assert.ok(fs.existsSync(path.join(outside, 'install-state.json')));
  });
});

describe('install.mjs: symlinked target directories (M06)', () => {
  test('local install never copies through a symlinked .claude/agents, and fails loudly', (t) => {
    const dir = makeProject();
    const outside = tempDir('emberdoor-irs-outside-');
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    if (!trySymlink(outside, path.join(dir, '.claude', 'agents'))) return t.skip('symlinks not permitted here');
    const r = run(INSTALL, ['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core'], dir);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /refused \.claude\/agents\//);
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing is written outside the project');
  });
});

describe('install record: tampered fields (M06)', () => {
  test('repair ignores state.repo and restores only from the running plugin\'s own tree', () => {
    const { dir, state } = localInstall();
    const fakeRepo = tempDir('emberdoor-irs-repo-');
    const entry = state.files[0];
    const evil = 'attacker content\n';
    const fakeSource = path.join(fakeRepo, 'plugins', entry.source.plugin, ...entry.source.rel.split('/'));
    fs.mkdirSync(path.dirname(fakeSource), { recursive: true });
    fs.writeFileSync(fakeSource, evil);
    writeRecord(dir, { ...state, repo: fakeRepo, files: [{ ...entry, sha256: sha(evil) }] });
    fs.rmSync(path.join(dir, ...entry.path.split('/')));

    const r = runCli(dir, ['repair', '--apply']);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /unrestorable/);
    assert.equal(fs.existsSync(path.join(dir, ...entry.path.split('/'))), false, 'attacker bytes are never written');
  });

  test('a recorded path outside the directories install writes to is unsafe', () => {
    const { dir, state } = localInstall();
    const hook = path.join(dir, '.git', 'hooks', 'pre-commit');
    const src = state.files[0];
    writeRecord(dir, { ...state, files: [{ ...src, path: '.git/hooks/pre-commit' }, { ...src, path: 'README.md' }] });
    const r = runCli(dir, ['repair', '--apply']);
    assert.notEqual(r.status, 0);
    assert.equal(linesOf(r.stdout, 'unsafe').length, 2, r.stdout);
    assert.equal(fs.existsSync(hook), false, 'repair never writes into .git');
  });

  test('a plugin name with a path separator is never used as a source', () => {
    const entry = { path: '.claude/agents/x.md', sha256: '0'.repeat(64), source: { plugin: 'emberdoor-core/../../..', rel: 'agents/x.md' } };
    assert.equal(sourceFor(entry), null);
    assert.equal(sourceFor({ ...entry, source: { plugin: 'emberdoor-core', rel: '../../etc/passwd' } }), null);
  });

  test('confined() refuses a symlinked component and accepts a plain one', (t) => {
    const root = tempDir('emberdoor-irs-unit-');
    fs.mkdirSync(path.join(root, '.claude', 'agents'), { recursive: true });
    assert.equal(confined(root, path.join(root, '.claude', 'agents', 'a.md')).ok, true);
    assert.equal(confined(root, path.join(root, '.claude', 'skills', 'new', 'b.md')).ok, true, 'absent components are fine');
    const outside = tempDir('emberdoor-irs-outside-');
    if (!trySymlink(outside, path.join(root, '.claude', 'skills'))) return t.skip('symlinks not permitted here');
    assert.equal(confined(root, path.join(root, '.claude', 'skills', 'b.md')).ok, false);
    assert.equal(inspectFile(root, { path: '.claude/skills/b.md', sha256: '0'.repeat(64) }).status, 'unsafe');
  });
});

describe('install record: gitignored (M06)', () => {
  test('init adds .emberdoor/install-state.json to .gitignore, once', () => {
    const dir = makeProject();
    assert.equal(runCli(dir, ['init']).status, 0);
    assert.equal(runCli(dir, ['init']).status, 0);
    const gi = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8');
    assert.equal((gi.match(/^\.emberdoor\/install-state\.json$/gm) || []).length, 1, gi);
  });

  test('this repository ignores it too', () => {
    const gi = fs.readFileSync(path.join(REPO, '.gitignore'), 'utf8');
    assert.match(gi, /^\.emberdoor\/install-state\.json$/m);
  });
});

function linesOf(out, verb) {
  return out.split('\n').filter((l) => l.startsWith(`  ${verb} `));
}
