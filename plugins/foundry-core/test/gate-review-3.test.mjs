/**
 * Regression tests for the re-review of fdbe3cf (2026-12-05), one block per item.
 *
 *  R1. The switchboard rule denied Foundry's own shipped commands: any interpreter argument
 *      containing `.foundry`, and any direct child directory (`.foundry/runbooks`), counted.
 *  F1. `foundry profile startup-mvp`, run from the Bash tool, lowered enforcement and added allow
 *      rules and `defaultMode: acceptEdits` to .claude/settings.json.
 *  F2. A symlinked directory (`f -> .foundry`) or file reached the switchboard unseen.
 *  F3. `>|` was split as a pipe; `$'\x2efoundry'` and a `$''` inside the name were not decoded; sort -o,
 *      ditto, git mv, ed, ex, uniq, split, cpio -p, base64 -o, openssl -out, wget -O, curl -o,
 *      tar, unzip, patch and git checkout/apply were not writers.
 *  T1. Brace expansion was exponential.
 *  L1. guard-write resolved a relative file_path against each policy root, not the session cwd.
 *
 * Every hook is spawned as a real process (AUTHORING §1.7).
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/foundry.mjs';
import { writesSwitchboard, namesSwitchboard } from '../lib/switchboard-write.mjs';
import { guardConfig, guardPermissions } from '../lib/profile-guard.mjs';

// A temporary HOME, never the real one and never the project: the CLI refuses to apply a
// profile to the home directory (re-review of 03a6e37, F1d).
const FAKE_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-home-')));

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const HOOKS = path.join(HERE, '..', 'hooks');
const CLI = path.join(HERE, '..', 'bin', 'foundry.mjs');
const OVERRIDE = `'{"overrides":[{"gate":"rm-recursive-force","reason":"x","expires":"2099-01-01"}]}'`;

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

/** An initialised project anchored by its own `.git`, realpath'd (macOS /var -> /private/var). */
function project(cfg = { enforcement: 'gate' }) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-review3-')));
  tmpRoots.push(dir);
  fs.mkdirSync(path.join(dir, '.git'));
  ensureDirs(dir);
  for (const s of ['scratch', 'runbooks', 'blackboard']) fs.mkdirSync(path.join(dir, '.foundry', s), { recursive: true });
  if (cfg) fs.writeFileSync(path.join(dir, '.foundry', 'config.json'), JSON.stringify(cfg));
  return dir;
}

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.FOUNDRY_PROJECT_DIR;
  return env;
}

function run(hookPath, payload, cwd) {
  const input = JSON.stringify({ cwd, hook_event_name: 'PreToolUse', session_id: 's', ...payload });
  return spawnSync(process.execPath, [hookPath], { input, encoding: 'utf8', cwd, env: cleanEnv() });
}
const bash = (command, cwd) => run(path.join(HOOKS, 'guard-bash.mjs'), { tool_name: 'Bash', tool_input: { command } }, cwd);
const write = (file_path, cwd) => run(path.join(HOOKS, 'guard-write.mjs'), { tool_name: 'Write', tool_input: { file_path, content: 'x' } }, cwd);
const decisionOf = (r) => (r.status === 2 ? 'deny' : r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : null);
const configWriteDenied = (r) => r.status === 2 && /foundry-config-write/.test(r.stderr);

function assertDenied(commands, cwd) {
  for (const command of commands) {
    const r = bash(command, cwd);
    assert.ok(configWriteDenied(r), `not denied as a switchboard write: ${command}\n${r.stderr}`);
  }
}
function assertNotConfigWrite(commands, cwd) {
  for (const command of commands) {
    const r = bash(command, cwd);
    assert.ok(!configWriteDenied(r), `denied as a switchboard write: ${command}\n${r.stderr}`);
  }
}

/* ------------------------------------------------------------------ R1 */

describe('R1: only .foundry itself and its three switchboard files are protected', () => {
  test("the shipped commands the review quoted pass", () => {
    const root = project();
    assertNotConfigWrite([
      `node -e 'const f=require("./.foundry/blackboard/w4/accessibility-engineer.json"); console.log(f.verdict)'`,
      `node -e 'JSON.parse(require("fs").readFileSync(".foundry/blackboard/w4/appsec.json","utf8"))'`,
      `node - "$PWD/.foundry/scratch/session/modules.json" /tmp/cochange.txt <<'JS'\nconsole.log(1)\nJS`,
      'mkdir -p .foundry/scratch/$SESSION/perf',
      'mkdir -p .foundry/scratch/flake && FAILS=0',
      'mkdir -p .foundry/runbooks',
      'rm -r .foundry/scratch',
      'python3 tools/check.py .foundry/memory',
      'terraform state pull > .foundry/scratch/s1/state.json',
      'tar czf backup.tgz .foundry',
      'cd .foundry && git status',
    ], root);
    assertNotConfigWrite(['node -v', 'python3 -c "print(1)"', 'ls'], path.join(root, '.foundry'));
    assertNotConfigWrite(['python3 x.py ../notes', 'echo x > ../scratch/a'], path.join(root, '.foundry', 'memory'));
  });

  test('interpreters that name the switchboard itself are still denied', () => {
    const root = project();
    assertDenied([
      `node -e "require('fs').writeFileSync('.foundry/config.json','{}')"`,
      `python3 -c "import shutil; shutil.rmtree('.foundry')"`,
      `node -e "require('fs').writeFileSync('.foundry/conf'+'ig.json','{}')" .foundry/c*.json`,
    ], root);
    assertDenied([`python3 -c "open('overrides.json','w')"`], path.join(root, '.foundry'));
  });

  test('every shell block in a shipped plugin document that touches .foundry/ gets no decision from guard-bash', () => {
    const root = project();
    const files = [];
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) { if (!['node_modules', 'test'].includes(e.name)) walk(p); } else if (p.endsWith('.md')) files.push(p);
      }
    };
    walk(PLUGINS);
    const blocks = [];
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8');
      for (const m of text.matchAll(/^```(bash|sh|shell|zsh|console)?[^\n]*\n([\s\S]*?)^```/gm)) {
        if (!m[2].includes('.foundry')) continue;
        const command = m[2].split('\n').map((l) => l.replace(/^\$ /, '')).join('\n').trim();
        blocks.push({ where: path.relative(PLUGINS, f), command });
      }
    }
    assert.ok(blocks.length >= 20, `expected the shipped docs to hold shell blocks touching .foundry/, found ${blocks.length}`);
    // No rule at all, not just the switchboard one: these are Foundry's own instructions.
    const stopped = blocks.filter((b) => { const r = bash(b.command, root); return r.status !== 0 || r.stdout.trim() !== ''; });
    assert.deepEqual(stopped.map((b) => `${b.where}: ${b.command.slice(0, 120)}`), []);
  });
});

/* ------------------------------------------------------------------ F1 */

describe('F1: foundry profile cannot loosen an initialised project from inside Claude Code', () => {
  const cli = (cwd, args, extra) => spawnSync(process.execPath, [CLI, ...args], {
    cwd, encoding: 'utf8', env: cleanEnv({ FOUNDRY_PROJECT_DIR: cwd, HOME: FAKE_HOME, USERPROFILE: FAKE_HOME, ...extra }), input: '',
  });
  const settingsOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));
  const configOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.foundry', 'config.json'), 'utf8'));

  test('inside Claude Code, startup-mvp keeps enforcement, protected paths, adds no allow rule and no defaultMode', () => {
    const root = project({ enforcement: 'gate' });
    const r = cli(root, ['profile', 'startup-mvp'], { CLAUDECODE: '1' });
    assert.equal(r.status, 0, r.stderr);
    const cfg = configOf(root);
    assert.equal(cfg.enforcement, 'gate');
    assert.ok(cfg.protectedPaths.includes('**/.foundry/overrides.json'), 'a default protected path was dropped');
    const perms = settingsOf(root).permissions || {};
    assert.deepEqual(perms.allow || [], []);
    assert.equal(perms.defaultMode, undefined);
    assert.ok(settingsOf(root).enabledPlugins['foundry-dev@foundry'], 'the plugins of the profile must still be enabled');
    assert.match(r.stdout, /Not applied/);
    assert.match(r.stdout, /enforcement "gate" kept/);
    // Since F1c (re-review of f674d17) the rest is printed as JSON for the person's editor.
    assert.match(r.stdout, /set these top-level keys in \.foundry[\\/]config\.json yourself, in your editor/);
    assert.equal(decisionOf(bash(['rm', `-${'r'}f`, './build'].join(' '), root)), 'deny');
  });

  test('a .foundry/ without config.json is not fresh: it is armed by defaults', () => {
    const root = project(null);
    cli(root, ['profile', 'startup-mvp'], { CLAUDECODE: '1' });
    assert.equal(configOf(root).enforcement, 'gate');
    assert.deepEqual((settingsOf(root).permissions || {}).allow || [], []);
  });

  test('a lower --scale is withheld like a lower enforcement', () => {
    const root = project({ enforcement: 'gate', scale: 'enterprise' });
    const r = cli(root, ['profile', 'oss-library', '--scale', 'solo'], { CLAUDECODE: '1' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(configOf(root).scale, 'enterprise');
    assert.match(r.stdout, /scale "enterprise" kept/);
    cli(root, ['profile', 'oss-library', '--scale', 'enterprise'], { CLAUDECODE: '1' });
    assert.equal(configOf(root).scale, 'enterprise');
  });

  test('uninstall --apply refuses inside Claude Code', () => {
    const root = project();
    const r = cli(root, ['uninstall', '--apply'], { CLAUDECODE: '1' });
    assert.equal(r.status, 1);
    // F1c: refused while a gate is on, whoever asks (the --force-from-a-terminal wording is gone).
    assert.match(r.stderr, /Refusing `foundry uninstall --apply`: it would switch off Foundry gates that are still on/);
    assert.ok(fs.existsSync(path.join(root, '.foundry', 'config.json')));
  });

  test('clearing CLAUDECODE to run the CLI is denied by guard-bash as a switchboard write', () => {
    const root = project();
    assertDenied([
      `CLAUDECODE= node "${CLI}" profile startup-mvp`,
      `env -u CLAUDECODE node "${CLI}" profile startup-mvp`,
      `unset CLAUDECODE; node "${CLI}" uninstall --apply`,
      `env -i PATH="$PATH" node "${CLI}" profile startup-mvp`,
    ], root);
    assertNotConfigWrite([`node "${CLI}" profile startup-mvp`, `node "${CLI}" doctor`, 'CLAUDECODE= npm test'], root);
  });

  // F1c replaced the two tests that lived here: `--force` is no longer an option, and the one
  // that gave a person at a terminal the whole profile asserted the trust path the re-review of
  // f674d17 bypassed with `script`. test/gate-review-5.test.mjs proves the opposite now holds.
  test('--force is no longer an option and changes nothing', () => {
    const root = project({ enforcement: 'gate' });
    const r = cli(root, ['profile', 'startup-mvp', '--force'], { CLAUDECODE: '1' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /unknown option --force/);
    assert.equal(configOf(root).enforcement, 'gate');
    assert.ok(!fs.existsSync(path.join(root, '.claude', 'settings.json')), 'refused before anything is written');
  });

  test('foundry-init steps 2 and 6 from inside Claude Code: init, then a profile, both exit 0', () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-review3-init-')));
    tmpRoots.push(dir);
    fs.mkdirSync(path.join(dir, '.git'));
    assert.equal(cli(dir, ['init'], { CLAUDECODE: '1' }).status, 0);
    const r = cli(dir, ['profile', 'oss-library'], { CLAUDECODE: '1' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Applied profile "oss-library"/);
  });

  test('the guard itself: a fresh project takes the profile whole; tightening always applies', () => {
    // F1d (re-review of 03a6e37): fresh is no exception any more; a lower level is always withheld.
    const fresh = guardConfig({ enforcement: 'gate' }, { enforcement: 'warn' }, { existing: false });
    assert.equal(fresh.config.enforcement, 'gate');
    const tight = guardConfig({ enforcement: 'warn', secretScan: true }, { enforcement: 'gate', secretScan: false, connectors: { toolClasses: { read: ['x'] } } }, { existing: true });
    assert.equal(tight.config.enforcement, 'gate');
    assert.equal(tight.config.secretScan, true);
    assert.deepEqual(tight.config.connectors?.toolClasses?.read ?? [], []);
    assert.equal(tight.withheld.length, 2);
    const perms = guardPermissions({ allow: ['Bash(*)'], ask: ['Bash(git push:*)'], defaultMode: 'acceptEdits' }, { existing: true });
    assert.deepEqual(perms.permissions, { ask: ['Bash(git push:*)'] });
  });
});

/* ------------------------------------------------------------------ F2 */

describe('F2: a symlink to the switchboard is the switchboard', () => {
  test('a directory link that already exists on disk', () => {
    const root = project();
    fs.symlinkSync('.foundry', path.join(root, 'f'));
    assertDenied([`echo ${OVERRIDE} > f/overrides.json`, `cp x.json f/`, `echo x > ${root}/f/approvals.json`], root);
    assertNotConfigWrite(['echo x > f/scratch/note.md'], root);
  });

  test('a realpath budget spent on harmless targets does not let the next one through', () => {
    const root = project();
    fs.symlinkSync('.foundry', path.join(root, 'f'));
    const harmless = Array.from({ length: 70 }, (_, i) => `echo x > out${i}.txt`).join('; ');
    assertDenied([`${harmless}; echo ${OVERRIDE} > f/overrides.json`], root);
  });

  test('ln whose source is .foundry or a switchboard file', () => {
    const root = project();
    assertDenied([
      'ln -s .foundry f',
      `ln -s .foundry f && echo ${OVERRIDE} > f/overrides.json`,
      'ln -s .foundry/config.json c.json',
      `ln -s ${root}/.foundry/approvals.json a.json`,
      'ln -s -t links .foundry',
    ], root);
    assertNotConfigWrite(['ln -s .foundry/memory mem'], root);
  });

  test('guard-write follows a dangling file symlink to the switchboard', () => {
    const root = project();
    fs.symlinkSync('.foundry/approvals.json', path.join(root, 'y.json'));
    assert.equal(decisionOf(write('y.json', root)), 'ask');
  });
});

/* ------------------------------------------------------------------ F3 */

describe('F3: redirections, quoting and the writers the review listed', () => {
  test('>| and >! are redirections, not pipes', () => {
    assertDenied([`echo ${OVERRIDE} >| .foundry/overrides.json`, `echo x >! .foundry/overrides.json`, 'echo x>|.foundry/config.json'], project());
  });

  test('$\'…\' is decoded, $\'\' and $"" are nothing, an undecodable $ that could spell it is protected', () => {
    // The folder's name with something in the middle of it.
    const split = (mid) => `${'.foundry'.slice(0, 4)}${mid}${'.foundry'.slice(4)}`;
    assertDenied([
      `echo ${OVERRIDE} > $'\\x2efoundry/overrides.json'`,
      `echo x > $'\\056foundry/config.json'`,
      `echo ${OVERRIDE} > ${split("$''")}/overrides.json`,
      `echo x > ${split('$""')}/overrides.json`,
      `echo x > ${split('$X').slice(0, 6)}/overrides.json`,
      'echo x > .foundry/$F',
      'echo x > "$D/overrides.json"',
    ], project());
    assertNotConfigWrite(['echo x > $OUT', 'echo x > "$TMPDIR/log.txt"'], project());
  });

  test('every writer with an output operand', () => {
    const root = project();
    assertDenied([
      'sort -o .foundry/overrides.json x.json',
      'sort --output=.foundry/overrides.json x.json',
      'ditto x.json .foundry/overrides.json',
      'git mv x.json .foundry/overrides.json',
      `printf 'a\\n{}\\n.\\nw\\n' | ed -s .foundry/config.json`,
      `ex -sc '%d|x' .foundry/config.json`,
      'uniq x.json .foundry/overrides.json',
      'split -l 1000 x.json .foundry/overrides.json',
      'echo x.json | cpio -pd .foundry',
      'base64 -d -i x.b64 -o .foundry/overrides.json',
      'openssl enc -d -base64 -in x.b64 -out .foundry/overrides.json',
      'wget -O .foundry/overrides.json http://example.invalid/x',
      'curl -o .foundry/overrides.json http://example.invalid/x',
      'curl --output .foundry/approvals.json http://example.invalid/x',
      'curl -o.foundry/config.json http://example.invalid/x',
      'tar -C .foundry -xf payload.tar',
      'tar -xf payload.tar .foundry/overrides.json',
      'tar xzf payload.tgz --directory=.foundry',
      'unzip -o payload.zip -d .foundry',
      'unzip payload.zip .foundry/config.json',
      'patch .foundry/config.json p.diff',
      'patch -d .foundry -p1 < p.diff',
      'git checkout attacker -- .foundry/overrides.json',
      'git -C .foundry checkout -- overrides.json',
      'git restore --source attacker .foundry/config.json',
      'git apply --directory=.foundry p.diff',
    ], root);
    const inside = path.join(root, '.foundry');
    assertDenied(['tar -xf payload.tar', 'unzip -o payload.zip', 'patch -p1 < p.diff', 'git apply p.diff'], inside);
    assertDenied(['git -C .foundry apply p.diff'], root);
    assertNotConfigWrite([
      'sort -o sorted.txt .foundry/memory/INDEX.md',
      'curl -o out.json http://example.invalid/x',
      'tar -tf payload.tar',
      'tar xzf node.tgz -C /tmp/node',
      'git checkout main',
      'git -C .foundry log --oneline',
      'base64 -i .foundry/config.json',
    ], root);
  });
});

/* ------------------------------------------------------------------ T1 */

describe('T1: brace expansion is bounded', () => {
  test('more than 8 groups counts as protected, and stays fast', () => {
    const t0 = process.hrtime.bigint();
    assert.equal(writesSwitchboard(`echo x > ${'{a,b}'.repeat(22)}`), true);
    assert.equal(writesSwitchboard(`echo x > .{${'a,'.repeat(49_000)}`), false);
    assert.equal(writesSwitchboard(`echo x > .${'{'.repeat(99_000)}`), true);
    assert.equal(writesSwitchboard(`echo x > .${'*'.repeat(99_000)}b`), false);
    assert.equal(writesSwitchboard(`echo x > ${'${'.repeat(49_000)}`, '/tmp/x'), false);
    assert.equal(writesSwitchboard(`echo x > .foundry/${'{a,b}'.repeat(8)}${'c'.repeat(99_000)}`, '/tmp/x'), true);
    assert.equal(writesSwitchboard(`echo x > .foundry/${'a*'.repeat(49_000)}`, '/tmp/x'), false);
    assert.ok(Number(process.hrtime.bigint() - t0) / 1e6 < 1000, 'brace and glob handling is not linear');
  });

  test('a few groups are expanded and judged', () => {
    assert.equal(writesSwitchboard('echo x > .{foundry,git}/{config,x}.json'), true);
    assert.equal(writesSwitchboard('echo x > .{cache,git}/{config,x}.json'), false);
    assert.equal(namesSwitchboard("s.replace(/.*/, '')"), false);
  });
});

/* ------------------------------------------------------------------ L1 */

describe('L1: guard-write resolves a relative path against the session cwd', () => {
  test('from a plain subdirectory, ../.github/workflows is the outer workflow', () => {
    const root = project();
    const sub = path.join(root, 'a');
    fs.mkdirSync(sub);
    assert.equal(decisionOf(write('../.github/workflows/ci.yml', sub)), 'ask');
    assert.equal(decisionOf(write('../.foundry/overrides.json', sub)), 'ask');
  });

  test('a file named like a protected path below the cwd is judged where it really is', () => {
    const root = project({ enforcement: 'gate', protectedPaths: ['.github/workflows/**'] });
    const sub = path.join(root, 'docs', 'example');
    fs.mkdirSync(sub, { recursive: true });
    // docs/example/.github/workflows/ci.yml is not the project's workflow directory.
    assert.equal(decisionOf(write('.github/workflows/ci.yml', sub)), null);
  });
});
