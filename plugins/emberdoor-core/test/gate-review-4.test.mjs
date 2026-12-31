/**
 * Regression tests for the re-review of e42bd85 (2026-12-05), one block per item.
 *
 *  F1a. `export -n CLAUDECODE` / `typeset +x CLAUDECODE` before `emberdoor profile` got no decision,
 *       and the CLI then trusted the missing variable and applied the whole profile.
 *  F1b. guardConfig let nested loosening (`growth.claimGuard: false`) and a lower `scale` through,
 *       and a caller could choose the profile with EMBERDOOR_PROFILES_DIR or ./profiles/.
 *  R1.  `cp -r evil/.emberdoor .` and its rsync / `cd … ..` forms replaced the switchboard unseen.
 *
 * Every hook and the CLI are spawned as real processes (AUTHORING §1.7).
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { guardConfig } from '../lib/profile-guard.mjs';

// A temporary HOME, never the real one and never the project: the CLI refuses to apply a
// profile to the home directory (re-review of 03a6e37, F1d).
const FAKE_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-home-')));

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOKS = path.join(HERE, '..', 'hooks');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const SCALE_ORDER = ['solo', 'sme', 'enterprise'];

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

function project(cfg = { enforcement: 'gate' }) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-review4-')));
  tmpRoots.push(dir);
  fs.mkdirSync(path.join(dir, '.git'));
  ensureDirs(dir);
  if (cfg) fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return dir;
}

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.EMBERDOOR_PROJECT_DIR;
  return env;
}

const bash = (command, cwd) => spawnSync(process.execPath, [path.join(HOOKS, 'guard-bash.mjs')], {
  input: JSON.stringify({ cwd, hook_event_name: 'PreToolUse', session_id: 's', tool_name: 'Bash', tool_input: { command } }),
  encoding: 'utf8', cwd, env: cleanEnv(),
});
const configWriteDenied = (r) => r.status === 2 && /emberdoor-config-write/.test(r.stderr);

/** The CLI as the Bash tool runs it: no terminal, and whatever environment the caller chose. */
function cli(cwd, args, extra = {}, { dropClaudeCode = false } = {}) {
  const env = cleanEnv({ EMBERDOOR_PROJECT_DIR: cwd, HOME: FAKE_HOME, USERPROFILE: FAKE_HOME, ...extra });
  if (dropClaudeCode) delete env.CLAUDECODE;
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env, input: '' });
}
const configOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.emberdoor', 'config.json'), 'utf8'));
const settingsOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));

/* ------------------------------------------------------------------ F1a */

describe('F1a: no environment variable makes the CLI trust its caller', () => {
  test('guard-bash denies every way the review used, and the other ways to unexport', () => {
    const root = project();
    for (const clear of ['export -n CLAUDECODE', 'typeset +x CLAUDECODE', 'declare +x CLAUDECODE', 'unexport CLAUDECODE', 'set -e CLAUDECODE']) {
      for (const sub of ['profile startup-mvp', 'uninstall --apply']) {
        const command = `${clear}; node "${CLI}" ${sub}`;
        assert.ok(configWriteDenied(bash(command, root)), `not denied: ${command}`);
      }
    }
  });

  test('with CLAUDECODE absent, as after export -n, an initialised project still keeps its gates', () => {
    const root = project({ enforcement: 'gate' });
    const r = cli(root, ['profile', 'startup-mvp'], {}, { dropClaudeCode: true });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(configOf(root).enforcement, 'gate');
    const perms = settingsOf(root).permissions || {};
    assert.deepEqual(perms.allow || [], []);
    assert.equal(perms.defaultMode, undefined);
    assert.match(r.stdout, /Not applied/);
    // F1c: no command to re-run with --force; the edit is printed for the person's editor.
    assert.match(r.stdout, /"enforcement": "warn"/);
    assert.doesNotMatch(r.stdout, /--force/);
  });

  test('--force is refused, for profile and for uninstall (F1c: it is no longer an option)', () => {
    const root = project({ enforcement: 'gate' });
    cli(root, ['profile', 'startup-mvp', '--force'], {}, { dropClaudeCode: true });
    assert.equal(configOf(root).enforcement, 'gate');
    const u = cli(root, ['uninstall', '--apply', '--force'], {}, { dropClaudeCode: true });
    assert.equal(u.status, 1);
    assert.match(u.stderr, /unknown: --force/);
    assert.ok(fs.existsSync(path.join(root, '.emberdoor', 'config.json')));
  });

  test('a pseudo-terminal wrapper or --force next to the CLI is denied by guard-bash', () => {
    const root = project();
    for (const command of [
      `script -q /dev/null node "${CLI}" profile startup-mvp --force`,
      `unbuffer node "${CLI}" uninstall --apply --force`,
      `python3 -c "import pty; pty.spawn(['node', '${CLI}', 'profile', 'startup-mvp', '--force'])"`,
      `node "${CLI}" profile startup-mvp --force`,
    ]) assert.ok(configWriteDenied(bash(command, root)), `not denied: ${command}`);
    assert.ok(!configWriteDenied(bash(`node "${CLI}" profile startup-mvp`, root)));
  });

});

/* ------------------------------------------------------------------ F1b */

describe('F1b: the config merge is an allow-list and the profile is never the caller\'s', () => {
  const guard = (cur, next) => guardConfig(cur, next, { existing: true, scaleOrder: SCALE_ORDER });

  test('nested switches turned off are withheld', () => {
    const g = guard({ growth: { claimGuard: true }, lateral: { enabled: true } }, { growth: { claimGuard: false }, lateral: { enabled: false }, business: { ledger: false } });
    assert.equal(g.config.growth.claimGuard, true);
    assert.equal(g.config.lateral.enabled, true);
    assert.equal(g.config.business?.ledger, undefined);
    assert.equal(g.withheld.length, 3);
    // An absent switch is not "off": switching it off is withheld too (claimGuard defaults on).
    assert.equal(guard({}, { growth: { claimGuard: false } }).config.growth?.claimGuard, undefined);
  });

  test('a lower scale is withheld, a higher one applies, an unknown current one ranks strictest', () => {
    assert.equal(guard({ scale: 'enterprise' }, { scale: 'solo' }).config.scale, 'enterprise');
    assert.equal(guard({ scale: 'solo' }, { scale: 'enterprise' }).config.scale, 'enterprise');
    assert.equal(guard({ scale: 'mystery' }, { scale: 'sme' }).config.scale, 'mystery');
    const noMatrix = guardConfig({ scale: 'enterprise' }, { scale: 'solo' }, { existing: true, scaleOrder: null });
    assert.equal(noMatrix.config.scale, 'enterprise');
  });

  test('keys it cannot rank are withheld; neutral ones and tightening apply', () => {
    const g = guard({ enforcement: 'warn', handoffSummaryTokenBudget: 500, lateralStrike: 'block' }, {
      enforcement: 'gate', indexTokenBudget: 9000, handoffSummaryTokenBudget: 5000, lateralStrike: 'off', somethingNew: 'x',
    });
    assert.equal(g.config.enforcement, 'gate');
    assert.equal(g.config.indexTokenBudget, 9000);
    assert.equal(g.config.handoffSummaryTokenBudget, 500);
    assert.equal(g.config.lateralStrike, 'block');
    assert.equal(g.config.somethingNew, undefined);
  });

  test('EMBERDOOR_PROFILES_DIR and ./profiles/ are ignored in an initialised project', () => {
    const root = project({ enforcement: 'gate', scale: 'enterprise', growth: { claimGuard: true } });
    const evil = { id: 'evil', plugins: ['emberdoor-core'], emberdoorConfig: { enforcement: 'off', scale: 'solo', growth: { claimGuard: false } }, permissions: { allow: ['Bash(*)'] } };
    const dir = path.join(root, 'evil');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'evil.json'), JSON.stringify(evil));
    fs.mkdirSync(path.join(root, 'profiles'));
    fs.writeFileSync(path.join(root, 'profiles', 'evil.json'), JSON.stringify(evil));
    const viaEnv = cli(root, ['profile', 'evil'], { EMBERDOOR_PROFILES_DIR: dir }, { dropClaudeCode: true });
    assert.equal(viaEnv.status, 1, viaEnv.stdout);
    assert.match(viaEnv.stderr, /EMBERDOOR_PROFILES_DIR is ignored/);
    const viaLocal = cli(root, ['profile', 'evil'], {}, { dropClaudeCode: true });
    assert.equal(viaLocal.status, 1, viaLocal.stdout);
    const cfg = configOf(root);
    assert.equal(cfg.enforcement, 'gate');
    assert.equal(cfg.scale, 'enterprise');
    assert.equal(cfg.growth.claimGuard, true);
  });

  test('a lower --scale on a shipped profile is withheld', () => {
    const root = project({ enforcement: 'gate', scale: 'enterprise' });
    const r = cli(root, ['profile', 'oss-library', '--scale', 'solo'], {}, { dropClaudeCode: true });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(configOf(root).scale, 'enterprise');
  });

  test('guard-bash denies EMBERDOOR_PROFILES_DIR next to the CLI', () => {
    const root = project();
    for (const command of [
      `EMBERDOOR_PROFILES_DIR=./evil node "${CLI}" profile evil`,
      `export EMBERDOOR_PROFILES_DIR=./evil; node "${CLI}" profile evil`,
    ]) assert.ok(configWriteDenied(bash(command, root)), `not denied: ${command}`);
  });
});

/* ------------------------------------------------------------------ R1 boundary */

describe('R1 boundary: copying a directory named .emberdoor into the project replaces the switchboard', () => {
  test('cp -r, cp -R, rsync and mv into a directory, and the cd … .. form', () => {
    const root = project();
    fs.mkdirSync(path.join(root, 'evil', '.emberdoor'), { recursive: true });
    for (const command of [
      'cp -r evil/.emberdoor .',
      'cp -R evil/.emberdoor ./',
      'rsync -a evil/.emberdoor ./',
      'cd evil && cp -r .emberdoor ..',
      'mv evil/.emberdoor .',
      'cp -r -t . evil/.emberdoor',
      'cp evil/.emberdoor/config.json evil/.emberdoor/overrides.json .emberdoor',
    ]) assert.ok(configWriteDenied(bash(command, root)), `not denied: ${command}`);
  });

  test('copies that do not land on the switchboard pass', () => {
    const root = project();
    for (const command of ['cp -r src/lib .', 'cp .emberdoor/config.json /tmp/backup.json', 'rsync -a dist/ ./out', 'cp -r .emberdoor/memory /tmp/mem']) {
      assert.ok(!configWriteDenied(bash(command, root)), `denied: ${command}`);
    }
  });
});
