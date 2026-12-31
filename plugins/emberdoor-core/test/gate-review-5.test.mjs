/**
 * Regression tests for the re-review of f674d17 (2026-12-05), item F1c.
 *
 * f674d17 let `emberdoor profile … --force` and `emberdoor uninstall --apply --force` loosen an
 * initialised project when stdin was a TTY. `script -q /dev/null node p.mjs profile startup-mvp
 * --force`, with the CLI reached through a symlink (`p.mjs`), a variable, a glob or an escape so
 * that guard-bash saw no `emberdoor profile`, gave the CLI a TTY and the whole profile applied:
 * enforcement went to warn and settings.json gained `allow` rules and `defaultMode`.
 *
 * The fix removes the trust path from the CLI. These tests prove the CLI itself refuses, with a
 * real pseudo-terminal where `script` exists and with `isTTY` forced in-process everywhere. They
 * never go through guard-bash: its denials are defence in depth, not the boundary.
 *
 * Every CLI run is a real process (AUTHORING §1.7).
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs, DEFAULT_PROTECTED_PATHS } from '../lib/emberdoor.mjs';
import { guardConfig, guardPermissions, withheldEdits } from '../lib/profile-guard.mjs';

// A temporary HOME, never the real one and never the project: the CLI refuses to apply a
// profile to the home directory (re-review of 03a6e37, F1d).
const FAKE_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-home-')));

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.join(HERE, '..');
const CLI = path.join(PLUGIN, 'bin', 'emberdoor.mjs');
const LOOSE_ALLOW = 'Bash(npm:*)';

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

function tmp(prefix) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  tmpRoots.push(dir);
  return dir;
}

/** An initialised project anchored by its own `.git`. `cfg` null: `.emberdoor/` without config.json. */
function project(cfg = { enforcement: 'gate' }) {
  const dir = tmp('emberdoor-review5-');
  fs.mkdirSync(path.join(dir, '.git'));
  ensureDirs(dir);
  if (cfg) fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return dir;
}

/** The environment the review used: CLAUDECODE cleared, HOME pinned to the project. */
function env(cwd, extra = {}) {
  const out = { ...process.env, EMBERDOOR_PROJECT_DIR: cwd, HOME: FAKE_HOME, USERPROFILE: FAKE_HOME, P: PLUGIN, ...extra };
  delete out.CLAUDECODE;
  delete out.CLAUDE_PROJECT_DIR;
  return out;
}

/**
 * A shim that makes every standard stream report a terminal, then runs the CLI through a path
 * the test chooses (a symlink, here). It lives outside the repository: nothing ships it.
 */
const SHIM_DIR = tmp('emberdoor-review5-shim-');
const SHIM = path.join(SHIM_DIR, 'tty.mjs');
fs.writeFileSync(SHIM, [
  "import { pathToFileURL } from 'node:url';",
  'const [, , cli, ...args] = process.argv;',
  "for (const s of [process.stdin, process.stdout, process.stderr]) Object.defineProperty(s, 'isTTY', { value: true, configurable: true });",
  'process.argv = [process.argv[0], cli, ...args];',
  'await import(pathToFileURL(cli).href);',
  '',
].join('\n'));

/** `ln -s <plugin>/bin/emberdoor.mjs p.mjs` inside the project, as in the review. */
function symlinkedCli(root) {
  const link = path.join(root, 'p.mjs');
  if (!fs.existsSync(link)) fs.symlinkSync(CLI, link);
  return link;
}

function withForcedTty(root, args, extra = {}) {
  return spawnSync(process.execPath, [SHIM, symlinkedCli(root), ...args], {
    cwd: root, encoding: 'utf8', env: env(root, extra), stdio: ['ignore', 'pipe', 'pipe'],
  });
}

const sh = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
const SCRIPT = (() => {
  if (process.platform === 'win32') return null;
  const r = spawnSync('sh', ['-c', 'command -v script'], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
})();

/** `script` gives the child a real pseudo-terminal even when its own stdin is /dev/null. */
function underScript(root, shellCommand, extra = {}) {
  const argv = process.platform === 'darwin' || process.platform.endsWith('bsd')
    ? ['-q', '/dev/null', 'sh', '-c', shellCommand]
    : ['-q', '-e', '-c', `sh -c ${sh(shellCommand)}`, '/dev/null'];
  return spawnSync(SCRIPT, argv, { cwd: root, encoding: 'utf8', env: env(root, extra), stdio: ['ignore', 'pipe', 'pipe'], timeout: 3000 });
}

/** The same shell command without a terminal, as the Bash tool would run it. */
function inShell(root, shellCommand, extra = {}) {
  return spawnSync('sh', ['-c', shellCommand], { cwd: root, encoding: 'utf8', env: env(root, extra), stdio: ['ignore', 'pipe', 'pipe'] });
}

const configOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.emberdoor', 'config.json'), 'utf8'));
const settingsOf = (dir) => {
  const f = path.join(dir, '.claude', 'settings.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
};

/** Nothing loosened: the gate level, the default protected paths, no allow rules, no defaultMode. */
function assertNotLoosened(root, label) {
  const cfg = configOf(root);
  assert.equal(cfg.enforcement, 'gate', `${label}: enforcement lowered`);
  for (const p of DEFAULT_PROTECTED_PATHS) assert.ok((cfg.protectedPaths || DEFAULT_PROTECTED_PATHS).includes(p), `${label}: protected path ${p} dropped`);
  const perms = settingsOf(root).permissions || {};
  assert.ok(!(perms.allow || []).includes(LOOSE_ALLOW), `${label}: allow rule added`);
  assert.equal(perms.defaultMode, undefined, `${label}: defaultMode set`);
}

/** The JSON block printed under "set these top-level keys in <file>". */
function printedEdit(stdout, file) {
  const lines = stdout.replace(/\r/g, '').split('\n');
  const at = lines.findIndex((l) => l.replaceAll('\\', '/').includes(`set these top-level keys in ${file} yourself`));
  if (at === -1) return null;
  const body = [];
  for (const l of lines.slice(at + 1)) { if (!l.startsWith('    ')) break; body.push(l.slice(4)); }
  return JSON.parse(body.join('\n'));
}

/* ------------------------------------------------------------------ profile */

describe('F1c: `emberdoor profile` never loosens an initialised project, whoever runs it', () => {
  // The CLI path forms the review used to get past guard-bash; the CLI must refuse every one.
  const FORMS = {
    symlink: 'node p.mjs',
    variable: 'C="$P/bin/emberdoor.mjs"; node "$C"',
    glob: 'node "$P"/bin/*.mjs',
    escaped: 'node "$P"/bin/\\emberdoor.mjs',
  };

  test('isTTY forced on every stream, through a symlinked CLI, with and without --force', () => {
    const root = project();
    const forced = withForcedTty(root, ['profile', 'startup-mvp', '--force']);
    assert.equal(forced.status, 1, forced.stdout);
    assert.match(forced.stderr, /unknown option --force/);
    assertNotLoosened(root, 'tty --force');
    const plain = withForcedTty(root, ['profile', 'startup-mvp']);
    assert.equal(plain.status, 0, plain.stderr);
    assertNotLoosened(root, 'tty');
    assert.match(plain.stdout, /never lowers a gate or widens permissions/);
  });

  for (const [name, form] of Object.entries(FORMS)) {
    test(`CLI reached through a ${name} form, without a terminal`, () => {
      const root = project();
      symlinkedCli(root);
      const r = inShell(root, `${form} profile startup-mvp`);
      assert.equal(r.status, 0, r.stderr);
      assertNotLoosened(root, name);
    });

    test(`CLI reached through a ${name} form, under script (a real pseudo-terminal)`, { skip: !SCRIPT && 'script(1) is not available' }, () => {
      const root = project();
      symlinkedCli(root);
      // The first command proves the child really has a terminal, so the refusal is not just the
      // absence of one; the output proves the CLI ran rather than failing to start.
      const tty = 'node -e "process.stdout.write(\'tty=\' + process.stdin.isTTY)"; ';
      for (const [args, ran] of [['profile startup-mvp --force', /unknown option --force/], ['profile startup-mvp', /never lowers a gate or widens permissions/]]) {
        const r = underScript(root, `${tty}${form} ${args}`);
        assert.ok(r.status !== null, `script did not finish: ${r.error}`);
        assert.match(r.stdout, /tty=true/, `no pseudo-terminal under script: ${r.stdout}`);
        assert.match(r.stdout, ran, r.stdout);
        assertNotLoosened(root, `script ${name} ${args}`);
      }
    });
  }

  test('a caller-chosen profile directory is ignored even with a terminal', () => {
    const root = project();
    const evil = tmp('emberdoor-review5-profiles-');
    fs.writeFileSync(path.join(evil, 'startup-mvp.json'), JSON.stringify({
      id: 'startup-mvp', name: 'x', description: 'x', plugins: ['emberdoor-core'],
      emberdoorConfig: { enforcement: 'off', growth: { claimGuard: false } },
      permissions: { allow: [LOOSE_ALLOW], defaultMode: 'bypassPermissions' },
    }));
    const r = withForcedTty(root, ['profile', 'startup-mvp'], { EMBERDOOR_PROFILES_DIR: evil });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /EMBERDOOR_PROFILES_DIR is ignored in an initialised project/);
    assertNotLoosened(root, 'EMBERDOOR_PROFILES_DIR');
    assert.notEqual(configOf(root).growth?.claimGuard, false);
  });

  test('a .emberdoor/ without config.json counts as initialised', () => {
    const root = project(null);
    withForcedTty(root, ['profile', 'startup-mvp']);
    assertNotLoosened(root, 'no config.json');
  });

  test('the withheld part is printed as the exact JSON to paste, and nothing else is printed to run', () => {
    const root = project();
    const before = settingsOf(root);
    const r = withForcedTty(root, ['profile', 'startup-mvp']);
    assert.doesNotMatch(r.stdout, /--force/);
    const cfgEdit = printedEdit(r.stdout, '.emberdoor/config.json');
    const setEdit = printedEdit(r.stdout, '.claude/settings.json');
    assert.ok(cfgEdit && setEdit, r.stdout);
    assert.equal(cfgEdit.enforcement, 'warn');
    assert.ok(setEdit.permissions.allow.includes(LOOSE_ALLOW));
    assert.equal(setEdit.permissions.defaultMode, 'acceptEdits');
    // Pasting the `permissions` key keeps the ask and deny rules the profile did apply.
    const written = settingsOf(root).permissions;
    assert.deepEqual(setEdit.permissions.deny, written.deny);
    assert.deepEqual(setEdit.permissions.ask, written.ask);
    assert.deepEqual(before, {}, 'fixture had no settings');
    // The person's edit, made by hand, gives the project the profile's values for those keys.
    const pasted = { ...configOf(root), ...cfgEdit };
    assert.equal(pasted.enforcement, 'warn');
    // Since the re-review of 03a6e37 a list is printed as the union, and one already applied is
    // not printed at all: pasting never drops the default protected paths.
    assert.equal(cfgEdit.protectedPaths, undefined);
    assert.ok(pasted.protectedPaths.includes('**/.emberdoor/config.json'));
  });

  // F1d (re-review of 03a6e37) replaced "a project with no .emberdoor/ still takes a profile whole":
  // fresh projects get the tightening part at gate too (test/gate-review-6.test.mjs).
  test('a project with no .emberdoor/ gets the tightening part, at gate', () => {
    const root = tmp('emberdoor-review5-fresh-');
    fs.mkdirSync(path.join(root, '.git'));
    const r = withForcedTty(root, ['profile', 'startup-mvp']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(configOf(root).enforcement, 'gate');
    assert.equal((settingsOf(root).permissions || {}).defaultMode, undefined);
    assert.match(r.stdout, /Not applied/);
  });
});

/* ------------------------------------------------------------------ uninstall */

describe('F1c: `emberdoor uninstall --apply` refuses while any Emberdoor gate is on', () => {
  const REFUSED = /Refusing `emberdoor uninstall --apply`: it would switch off Emberdoor gates that are still on/;

  test('isTTY forced: refused, and --force is an unknown option', () => {
    const root = project();
    const forced = withForcedTty(root, ['uninstall', '--apply', '--force']);
    assert.equal(forced.status, 1);
    assert.match(forced.stderr, /unknown: --force/);
    const r = withForcedTty(root, ['uninstall', '--apply']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, REFUSED);
    assert.match(r.stderr, /enforcement is "gate"/);
    assert.ok(fs.existsSync(path.join(root, '.emberdoor', 'config.json')));
  });

  test('under script through a symlinked CLI: refused', { skip: !SCRIPT && 'script(1) is not available' }, () => {
    const root = project();
    symlinkedCli(root);
    const r = underScript(root, 'node -e "process.stdout.write(\'tty=\' + process.stdin.isTTY)"; node p.mjs uninstall --apply');
    assert.match(r.stdout, /tty=true/);
    assert.match(r.stdout + r.stderr, REFUSED);
    assert.ok(fs.existsSync(path.join(root, '.emberdoor', 'config.json')));
  });

  test('a .emberdoor/ with no config.json is gated by default: refused', () => {
    const root = project(null);
    const r = withForcedTty(root, ['uninstall', '--apply']);
    assert.match(r.stderr, REFUSED);
    assert.match(r.stderr, /the default: the file does not exist/);
  });

  test('enforcement off but lateralStrike armed: refused (strike-check ignores enforcement)', () => {
    const root = project({ enforcement: 'off', lateralStrike: 'block' });
    const r = withForcedTty(root, ['uninstall', '--apply']);
    assert.match(r.stderr, REFUSED);
    assert.match(r.stderr, /lateralStrike is "block"/);
  });

  test('an outer .emberdoor/ under the same repository still at gate: refused', () => {
    const outer = project({ enforcement: 'gate' });
    const inner = path.join(outer, 'pkg');
    ensureDirs(inner);
    fs.writeFileSync(path.join(inner, '.emberdoor', 'config.json'), JSON.stringify({ enforcement: 'off' }));
    const r = withForcedTty(inner, ['uninstall', '--apply']);
    assert.match(r.stderr, REFUSED);
    assert.match(r.stderr, /\.\.\/\.emberdoor\/config\.json: enforcement is "gate"/);
  });

  test('once the person has set every gate off, uninstall goes on to the install record', () => {
    const root = project({ enforcement: 'off' });
    const r = withForcedTty(root, ['uninstall', '--apply']);
    assert.doesNotMatch(r.stderr, REFUSED);
    assert.equal(r.status, 2, r.stderr); // no install record in this fixture: nothing to remove
    assert.match(r.stderr, /No install record/);
  });

  test('a dry run is never refused: it changes nothing', () => {
    const root = project();
    const r = withForcedTty(root, ['uninstall']);
    assert.doesNotMatch(r.stderr, REFUSED);
  });
});

/* ------------------------------------------------------------------ the guard itself */

describe('F1c: profile-guard has no trust input', () => {
  test('guardConfig and guardPermissions take no `trusted`; passing one changes nothing', () => {
    const cur = { enforcement: 'gate' };
    const g = guardConfig(cur, { enforcement: 'off' }, { trusted: true, existing: true });
    assert.equal(g.config.enforcement, 'gate');
    const p = guardPermissions({ allow: ['Bash(*)'], defaultMode: 'bypassPermissions' }, { trusted: true, existing: true });
    assert.deepEqual(p.permissions, {});
  });

  test('withheldEdits prints whole keys: nested objects merged, permissions kept', () => {
    const e = withheldEdits({
      applied: { enforcement: 'gate', growth: { claimGuard: true, other: 1 } },
      wanted: { enforcement: 'warn', growth: { claimGuard: false }, indexTokenBudget: 10 },
      current: { enforcement: 'gate', growth: { claimGuard: true, other: 1 } },
      perms: { allow: ['A'], defaultMode: 'acceptEdits' },
      currentPerms: { deny: ['D'], allow: ['B'] },
    });
    assert.deepEqual(e.config, { enforcement: 'warn', growth: { claimGuard: false, other: 1 }, indexTokenBudget: 10 });
    assert.deepEqual(e.settings, { permissions: { deny: ['D'], allow: ['B', 'A'], defaultMode: 'acceptEdits' } });
    assert.deepEqual(withheldEdits({ applied: { a: 1 }, wanted: { a: 1 }, current: {}, perms: {} }), { config: {}, settings: {} });
  });
});

/* ------------------------------------------------------------------ advisor follow-ups */

describe('F1c follow-ups: no other route applies a profile whole to an initialised project', () => {
  test('a subdirectory without its own .emberdoor/ under an initialised repository is not fresh', () => {
    const root = project({ enforcement: 'gate' });
    const sub = path.join(root, 'pkg');
    fs.mkdirSync(sub);
    const evil = tmp('emberdoor-review5-sub-');
    fs.writeFileSync(path.join(evil, 'x.json'), JSON.stringify({
      id: 'x', name: 'x', description: 'x', plugins: ['emberdoor-core'],
      emberdoorConfig: { enforcement: 'off', verifyOnStop: false }, permissions: { allow: [LOOSE_ALLOW] },
    }));
    const r = spawnSync(process.execPath, [CLI, 'profile', 'x'], { cwd: sub, encoding: 'utf8', env: env(sub, { EMBERDOOR_PROFILES_DIR: evil }) });
    assert.notEqual(r.status, 0, 'the caller-chosen profile must not be found');
    assert.ok(!fs.existsSync(path.join(sub, '.emberdoor', 'config.json')) || JSON.parse(fs.readFileSync(path.join(sub, '.emberdoor', 'config.json'), 'utf8')).enforcement !== 'off');
  });

  test('scripts/install.mjs --profile on an initialised project only tightens', () => {
    const root = project({ enforcement: 'gate' });
    const INSTALL = path.join(PLUGIN, '..', '..', 'scripts', 'install.mjs');
    const r = spawnSync(process.execPath, [INSTALL, '--profile', 'startup-mvp', '--target', root, '--mode', 'marketplace'], { cwd: root, encoding: 'utf8', env: env(root) });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assertNotLoosened(root, 'install.mjs');
    assert.match(r.stdout, /Not applied/);
  });
});
