/**
 * Regression tests for the re-review of 03a6e37 (2026-12-05).
 *
 *  F1d. Outside any initialised project the CLI root fell back to the working directory, which
 *       counted as "fresh", so `cd ~ && emberdoor profile startup-mvp`,
 *       `EMBERDOOR_PROJECT_DIR=$HOME emberdoor profile startup-mvp` and
 *       `scripts/install.mjs --profile startup-mvp --target ~` wrote `allow` rules and
 *       `defaultMode: acceptEdits` into ~/.claude/settings.json and `enforcement: warn` into
 *       ~/.emberdoor/config.json. Now nothing that widens permissions or lowers a gate is applied
 *       automatically anywhere, and the home directory, a settings.json that resolves to the
 *       user's own, and a directory that is no project are refused before anything is written.
 *  Low. install.mjs judged "initialised" by the target's own .emberdoor/ only.
 *  Record. A forged .emberdoor/install-state.json could make uninstall delete, and repair create,
 *       files the installer never wrote, and make uninstall strip other plugins, the person's own
 *       hooks and other MCP servers from settings.
 *
 * Every run uses a temporary HOME; the real one is never read or written. CLI and installer are
 * real processes (AUTHORING §1.7).
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { ended } from './installer-status.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { sha256, STATE_VERSION } from '../lib/install-record.mjs';
import { guardPermissions, unsafeProjectRoot, homeDirs, withheldEdits } from '../lib/profile-guard.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.join(HERE, '..');
const CLI = path.join(PLUGIN, 'bin', 'emberdoor.mjs');
const INSTALL = path.join(PLUGIN, '..', '..', 'scripts', 'install.mjs');
const LOOSE_ALLOW = 'Bash(npm:*)';

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });
function tmp(prefix) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  tmpRoots.push(dir);
  return dir;
}

/** A fake home with a user settings file of its own, as a person's machine has. */
function fakeHome() {
  const home = tmp('emberdoor-review6-home-');
  fs.mkdirSync(path.join(home, '.claude'));
  fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: { deny: ['Read(./.env)'] } }));
  return home;
}
const snapshot = (home) => fs.readFileSync(path.join(home, '.claude', 'settings.json'), 'utf8');

function envFor(home, extra = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, ...extra };
  for (const k of ['CLAUDECODE', 'CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR']) if (!(k in extra)) delete env[k];
  return env;
}
const run = (file, args, cwd, home, extra = {}) => spawnSync(process.execPath, [file, ...args], {
  cwd, encoding: 'utf8', env: envFor(home, extra), stdio: ['ignore', 'pipe', 'pipe'],
});

function repo() {
  const dir = tmp('emberdoor-review6-repo-');
  fs.mkdirSync(path.join(dir, '.git'));
  return dir;
}
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

/** The home directory was not touched: same user settings, no .emberdoor/. */
function assertHomeUntouched(home, before, label) {
  assert.equal(snapshot(home), before, `${label}: ~/.claude/settings.json changed`);
  assert.ok(!fs.existsSync(path.join(home, '.emberdoor')), `${label}: ~/.emberdoor created`);
}

/* ------------------------------------------------------------------ F1d */

describe('F1d: the CLI and the installer never widen permissions, and never touch the home directory', () => {
  test('`cd ~ && emberdoor profile startup-mvp` is refused and writes nothing', () => {
    const home = fakeHome();
    const before = snapshot(home);
    const r = run(CLI, ['profile', 'startup-mvp'], home, home);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /is your home directory/);
    assertHomeUntouched(home, before, 'cd ~');
  });

  test('`EMBERDOOR_PROJECT_DIR=$HOME emberdoor profile startup-mvp` is refused', () => {
    const home = fakeHome();
    const before = snapshot(home);
    const r = run(CLI, ['profile', 'startup-mvp'], repo(), home, { EMBERDOOR_PROJECT_DIR: home });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /is your home directory/);
    assertHomeUntouched(home, before, 'EMBERDOOR_PROJECT_DIR=$HOME');
  });

  test('the home directory is refused even when it is a git repository (dotfiles)', () => {
    const home = fakeHome();
    fs.mkdirSync(path.join(home, '.git'));
    const before = snapshot(home);
    const r = run(CLI, ['profile', 'startup-mvp'], home, home);
    assert.equal(r.status, 1);
    assertHomeUntouched(home, before, 'home with .git');
  });

  test('a home reached through a symlink is still the home directory', () => {
    const home = fakeHome();
    const link = path.join(tmp('emberdoor-review6-link-'), 'h');
    fs.symlinkSync(home, link);
    const before = snapshot(home);
    const r = run(CLI, ['profile', 'startup-mvp'], repo(), link, { EMBERDOOR_PROJECT_DIR: home });
    assert.equal(r.status, 1);
    assertHomeUntouched(home, before, 'symlinked HOME');
  });

  test('`install.mjs --profile startup-mvp --target ~` is refused and writes nothing', () => {
    const home = fakeHome();
    const before = snapshot(home);
    const r = run(INSTALL, ['--profile', 'startup-mvp', '--target', home], home, home);
    ended(r, 1);
    assert.match(r.stderr, /refusing to install: .*is your home directory/);
    assertHomeUntouched(home, before, 'install --target ~');
  });

  test('a project whose .claude is a symlink to the user .claude is refused, CLI and installer', () => {
    const home = fakeHome();
    const root = repo();
    fs.symlinkSync(path.join(home, '.claude'), path.join(root, '.claude'));
    const before = snapshot(home);
    const r = run(CLI, ['profile', 'startup-mvp'], root, home);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /resolves to your user settings file/);
    const i = run(INSTALL, ['--profile', 'startup-mvp', '--target', root], root, home);
    ended(i, 1);
    assert.match(i.stderr, /resolves to your user settings file/);
    assertHomeUntouched(home, before, '.claude symlink');
  });

  test('a hard link to the user settings file is refused (compared by device and inode)', () => {
    const home = fakeHome();
    const root = repo();
    fs.mkdirSync(path.join(root, '.claude'));
    fs.linkSync(path.join(home, '.claude', 'settings.json'), path.join(root, '.claude', 'settings.json'));
    const before = snapshot(home);
    const r = run(CLI, ['profile', 'startup-mvp'], root, home);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /resolves to your user settings file/);
    assertHomeUntouched(home, before, 'hard link');
  });

  test('the home directory spelled in another case is still the home directory', () => {
    const home = fakeHome();
    fs.mkdirSync(path.join(home, '.git'));
    const shouted = home.toUpperCase();
    if (shouted === home || !fs.existsSync(shouted)) return; // case-sensitive file system: nothing to prove
    const before = snapshot(home);
    const r = run(CLI, ['profile', 'startup-mvp'], repo(), home, { EMBERDOOR_PROJECT_DIR: shouted });
    assert.equal(r.status, 1, r.stdout);
    assertHomeUntouched(home, before, 'case');
  });

  test('changing HOME does not hide the account home: every home in the list is protected', () => {
    let account = null;
    try { account = os.userInfo().homedir; } catch { /* none */ }
    if (account) assert.ok(homeDirs().includes(account), 'the user-database home is always protected');
    const home = fakeHome();
    fs.mkdirSync(path.join(home, '.git'));
    const other = tmp('emberdoor-review6-other-');
    assert.match(unsafeProjectRoot(home, [other, home]), /home directory/);
  });

  test('a directory that is neither a repository nor a project is refused', () => {
    const home = fakeHome();
    const loose = tmp('emberdoor-review6-loose-');
    const r = run(CLI, ['profile', 'startup-mvp'], loose, home, { EMBERDOOR_PROJECT_DIR: loose });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /neither a git repository nor an Emberdoor project; run this inside a repository/);
    assert.ok(!fs.existsSync(path.join(loose, '.claude')) && !fs.existsSync(path.join(loose, '.emberdoor')));
    const i = run(INSTALL, ['--profile', 'startup-mvp', '--target', loose], loose, home);
    ended(i, 1);
    assert.ok(!fs.existsSync(path.join(loose, '.claude')) && !fs.existsSync(path.join(loose, '.emberdoor')));
  });

  test('listing the profiles writes nothing and is not refused anywhere', () => {
    const home = fakeHome();
    const r = run(CLI, ['profile'], home, home);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Available profiles/);
  });

  for (const [name, runIt] of [
    ['emberdoor profile', (root, home) => run(CLI, ['profile', 'startup-mvp'], root, home)],
    ['install.mjs --profile', (root, home) => run(INSTALL, ['--profile', 'startup-mvp', '--target', root], root, home)],
  ]) {
    test(`${name} in a fresh repository: tightening applied at gate, the rest printed`, () => {
      const home = fakeHome();
      const root = repo();
      const r = runIt(root, home);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const cfg = readJson(path.join(root, '.emberdoor', 'config.json'));
      assert.equal(cfg.enforcement, 'gate');
      assert.ok(cfg.protectedPaths.includes('**/*.lock'), 'the profile\'s protected paths are added');
      const perms = readJson(path.join(root, '.claude', 'settings.json')).permissions || {};
      assert.ok(!(perms.allow || []).includes(LOOSE_ALLOW));
      assert.equal(perms.defaultMode, undefined);
      assert.deepEqual(perms.deny, ['Read(./.env)', 'Read(./.env.*)'], 'deny rules tighten, so they apply');
      assert.match(r.stdout, /Not applied/);
      assert.match(r.stdout, /"enforcement": "warn"/);
      assert.match(r.stdout, /"defaultMode": "acceptEdits"/);
      // The paste block never narrows a list: protectedPaths was applied as a union, so it is
      // not printed, and pasting what is printed keeps the defaults.
      assert.doesNotMatch(r.stdout, /"protectedPaths"/);
    });
  }

  test('a strictly stricter defaultMode than the one the settings name still applies', () => {
    assert.deepEqual(guardPermissions({ defaultMode: 'default' }, { defaultMode: 'acceptEdits' }).permissions, { defaultMode: 'default' });
    assert.equal(guardPermissions({ defaultMode: 'default' }, {}).permissions.defaultMode, undefined, 'unset is not "default"');
    assert.equal(guardPermissions({ defaultMode: 'acceptEdits' }, { defaultMode: 'default' }).permissions.defaultMode, undefined);
    assert.equal(guardPermissions({ defaultMode: 'weird' }, { defaultMode: 'bypassPermissions' }).permissions.defaultMode, undefined);
  });

  test('unsafeProjectRoot: home, user settings, non-project; a repository passes', () => {
    const home = fakeHome();
    assert.match(unsafeProjectRoot(home, home), /home directory/);
    assert.match(unsafeProjectRoot(tmp('emberdoor-review6-u-'), home), /neither a git repository/);
    assert.equal(unsafeProjectRoot(repo(), home), null);
    const onlyEmberdoor = tmp('emberdoor-review6-f-');
    ensureDirs(onlyEmberdoor);
    assert.equal(unsafeProjectRoot(onlyEmberdoor, home), null);
  });
});

// NTFS file numbers are 64 bits: a sequence number above a 48-bit record number. Past 2^53 a JavaScript number
// rounds them, so two folders made one after the other can read as one. Told here to the file system, so that it
// fails on every platform: `bigint` gets the number, a plain stat gets it rounded, as Node does.
test('two folders whose file numbers differ past 2^53 are two folders, and one number is still one', (t) => {
  const root = tmp('emberdoor-review6-id-');
  fs.mkdirSync(path.join(root, '.git'));
  const home = tmp('emberdoor-review6-idhome-');
  const first = (1000n << 48n) + 5000n;
  const ids = new Map([[root, first], [home, first + 1n]]);
  assert.equal(Number(first), Number(first + 1n), 'the fixture is past what a double holds');
  const real = fs.statSync.bind(fs);
  t.mock.method(fs, 'statSync', (file, options) => {
    const ino = ids.get(file);
    if (ino === undefined) return real(file, options);
    return options?.bigint ? { dev: 1n, ino } : { dev: 1, ino: Number(ino) };
  });
  assert.equal(unsafeProjectRoot(root, [home]), null);
  ids.set(home, first);
  assert.match(unsafeProjectRoot(root, [home]), /is your home directory/);
});

test('withheldEdits prints lists as the union with what the project has', () => {
  const e = withheldEdits({
    applied: { connectors: { toolClasses: { read: ['a'] } } },
    wanted: { connectors: { toolClasses: { read: ['b'] } } },
    current: { connectors: { toolClasses: { read: ['a'] } } },
    perms: {},
  });
  assert.deepEqual(e.config.connectors.toolClasses.read, ['a', 'b']);
});

/* ------------------------------------------------------------------ Low */

describe('Low: install.mjs judges "initialised" by every governing .emberdoor/', () => {
  test('a subdirectory of an initialised repository is reported as initialised', () => {
    const home = fakeHome();
    const root = repo();
    ensureDirs(root);
    const sub = path.join(root, 'pkg');
    fs.mkdirSync(sub);
    fs.mkdirSync(path.join(sub, '.git'));
    const r = run(INSTALL, ['--profile', 'startup-mvp', '--target', sub], sub, home);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Not applied \(the project was already initialised;/);
  });
});

/* ------------------------------------------------------------------ install record */

describe('a forged install record cannot steer repair or uninstall outside what the installer writes', () => {
  const SHIPPED_REL = 'skills/contracts/SKILL.md';
  const SHIPPED = path.join(PLUGIN, ...SHIPPED_REL.split('/'));

  function project({ gatesOff = false } = {}) {
    const root = repo();
    ensureDirs(root);
    if (gatesOff) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify({ enforcement: 'off', lateralStrike: 'off' }));
    return root;
  }
  function forge(root, files, merged = {}) {
    fs.writeFileSync(path.join(root, '.emberdoor', 'install-state.json'), JSON.stringify({
      version: STATE_VERSION, mode: 'local', files, merged,
    }));
  }
  const shippedHash = sha256(fs.readFileSync(SHIPPED));

  test('repair --apply does not create a shipped file under a name the installer never uses', () => {
    const home = fakeHome();
    const root = project();
    forge(root, [
      { path: '.claude/skills/evil/SKILL.md', sha256: shippedHash, source: { plugin: 'emberdoor-core', rel: SHIPPED_REL } },
      { path: '.claude/agents/x.md', sha256: shippedHash, source: { plugin: 'emberdoor-core', rel: SHIPPED_REL } },
      { path: '.claude/settings.json', sha256: shippedHash, source: { plugin: 'emberdoor-core', rel: SHIPPED_REL } },
      { path: '../outside.md', sha256: shippedHash, source: { plugin: 'emberdoor-core', rel: SHIPPED_REL } },
      { path: `.claude/${SHIPPED_REL}`, sha256: shippedHash, source: { plugin: '../emberdoor-core', rel: SHIPPED_REL } },
    ]);
    const r = run(CLI, ['repair', '--apply'], root, home, { EMBERDOOR_PROJECT_DIR: root });
    assert.equal(r.status, 1, r.stdout);
    assert.ok(!fs.existsSync(path.join(root, '.claude', 'skills', 'evil')), 'restored under a forged name');
    assert.ok(!fs.existsSync(path.join(root, '.claude', 'agents', 'x.md')));
    assert.ok(!fs.existsSync(path.join(root, '.claude', 'settings.json')));
    assert.ok(!fs.existsSync(path.join(path.dirname(root), 'outside.md')));
    assert.equal((r.stdout.match(/unsafe /g) || []).length, 5, r.stdout);
  });

  test('repair --apply still restores a genuine entry (positive control)', () => {
    const home = fakeHome();
    const root = project();
    forge(root, [{ path: `.claude/${SHIPPED_REL}`, sha256: shippedHash, source: { plugin: 'emberdoor-core', rel: SHIPPED_REL } }]);
    const r = run(CLI, ['repair', '--apply'], root, home, { EMBERDOOR_PROJECT_DIR: root });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(sha256(fs.readFileSync(path.join(root, '.claude', ...SHIPPED_REL.split('/')))), shippedHash);
  });

  test('uninstall --apply does not delete a person\'s own agent named in a forged record', () => {
    const home = fakeHome();
    const root = project({ gatesOff: true });
    const mine = path.join(root, '.claude', 'agents', 'mine.md');
    fs.mkdirSync(path.dirname(mine), { recursive: true });
    fs.writeFileSync(mine, 'my own agent\n');
    forge(root, [{ path: '.claude/agents/mine.md', sha256: sha256(fs.readFileSync(mine)), source: { plugin: 'emberdoor-core', rel: 'agents/mine.md' } }]);
    const r = run(CLI, ['uninstall', '--apply'], root, home, { EMBERDOOR_PROJECT_DIR: root });
    assert.ok(fs.existsSync(mine), `deleted: ${r.stdout}`);
    assert.match(r.stdout, /unsafe "\.claude\/agents\/mine\.md"/);
  });

  test('uninstall --apply removes only Emberdoor entries from settings.json and .mcp.json', () => {
    const home = fakeHome();
    const root = project({ gatesOff: true });
    const ownHook = { type: 'command', command: 'node /opt/my-audit/hook.mjs' };
    const emberdoorHook = { type: 'command', command: `node "${path.join(PLUGIN, 'hooks', 'guard-bash.mjs')}"` };
    const key = (h) => JSON.stringify([h.type, h.command, h.args || []]);
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({
      enabledPlugins: { 'security-guard@market': true, 'emberdoor-core@emberdoor': true },
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [ownHook, emberdoorHook] }] },
    }));
    fs.writeFileSync(path.join(root, '.mcp.json'), JSON.stringify({ mcpServers: { mine: { command: 'x' }, emberdoor: { command: 'node' } } }));
    forge(root, [], {
      settings: {
        enabledPlugins: ['security-guard@market', 'emberdoor-core@emberdoor'],
        hooks: [{ event: 'PreToolUse', key: key(ownHook) }, { event: 'PreToolUse', key: key(emberdoorHook) }],
      },
      mcp: { servers: ['mine', 'emberdoor'] },
    });
    const r = run(CLI, ['uninstall', '--apply'], root, home, { EMBERDOOR_PROJECT_DIR: root });
    const settings = readJson(path.join(root, '.claude', 'settings.json'));
    assert.equal(settings.enabledPlugins['security-guard@market'], true, r.stdout);
    assert.equal(settings.enabledPlugins['emberdoor-core@emberdoor'], undefined);
    assert.deepEqual(settings.hooks.PreToolUse[0].hooks, [ownHook]);
    const mcp = readJson(path.join(root, '.mcp.json'));
    assert.ok(mcp.mcpServers.mine, 'another MCP server was removed');
    assert.equal(mcp.mcpServers.emberdoor, undefined);
    assert.match(r.stdout, /refused enabledPlugins "security-guard@market"/);
    assert.match(r.stdout, /refused PreToolUse hook/);
    assert.match(r.stdout, /refused server "mine"/);
  });
});

describe('re-review of 28b2672: never write settings through a symbolic link', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-r7-'));
  after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const home = path.join(tmp, 'home');
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });

  test('a dangling settings.json link to the user settings is refused', () => {
    const repo = path.join(tmp, 'repo1');
    fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
    fs.mkdirSync(path.join(repo, '.claude'));
    try { fs.symlinkSync(path.join(home, '.claude', 'settings.json'), path.join(repo, '.claude', 'settings.json')); }
    catch { return; } // symlinks unavailable (e.g. Windows without privilege): nothing to guard
    assert.equal(fs.existsSync(path.join(home, '.claude', 'settings.json')), false, 'precondition: the target does not exist');
    assert.match(unsafeProjectRoot(repo, [home]), /symbolic link/);
  });

  test('a symlinked .claude directory is refused', () => {
    const repo = path.join(tmp, 'repo2');
    fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
    const elsewhere = path.join(tmp, 'elsewhere');
    fs.mkdirSync(elsewhere);
    try { fs.symlinkSync(elsewhere, path.join(repo, '.claude'), 'dir'); } catch { return; }
    assert.match(unsafeProjectRoot(repo, [home]), /symbolic link/);
  });

  test('a plain repository is still accepted', () => {
    const repo = path.join(tmp, 'repo3');
    fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
    assert.equal(unsafeProjectRoot(repo, [home]), null);
  });
});
