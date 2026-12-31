/**
 * Regression tests for the re-review of fdbe3cf (2026-12-05), one block per item.
 *
 *  R1. The switchboard rule denied Emberdoor's own shipped commands: any interpreter argument
 *      containing `.emberdoor`, and any direct child directory (`.emberdoor/runbooks`), counted.
 *  F1. `emberdoor profile startup-mvp`, run from the Bash tool, lowered enforcement and added allow
 *      rules and `defaultMode: acceptEdits` to .claude/settings.json.
 *  F2. A symlinked directory (`f -> .emberdoor`) or file reached the switchboard unseen.
 *  F3. `>|` was split as a pipe; `$'\x2eemberdoor'` and a `$''` inside the name were not decoded; sort -o,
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
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { writesSwitchboard, namesSwitchboard } from '../lib/switchboard-write.mjs';
import { MOST, TIMES, cost, growth } from './growth.mjs';
import { guardConfig, guardPermissions } from '../lib/profile-guard.mjs';

// A temporary HOME, never the real one and never the project: the CLI refuses to apply a
// profile to the home directory (re-review of 03a6e37, F1d).
const FAKE_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-home-')));

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const HOOKS = path.join(HERE, '..', 'hooks');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const OVERRIDE = `'{"overrides":[{"gate":"rm-recursive-force","reason":"x","expires":"2099-01-01"}]}'`;

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

/** An initialised project anchored by its own `.git`, realpath'd (macOS /var -> /private/var). */
function project(cfg = { enforcement: 'gate' }) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-review3-')));
  tmpRoots.push(dir);
  fs.mkdirSync(path.join(dir, '.git'));
  ensureDirs(dir);
  for (const s of ['scratch', 'runbooks', 'blackboard']) fs.mkdirSync(path.join(dir, '.emberdoor', s), { recursive: true });
  if (cfg) fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return dir;
}

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.EMBERDOOR_PROJECT_DIR;
  return env;
}

function run(hookPath, payload, cwd) {
  const input = JSON.stringify({ cwd, hook_event_name: 'PreToolUse', session_id: 's', ...payload });
  return spawnSync(process.execPath, [hookPath], { input, encoding: 'utf8', cwd, env: cleanEnv() });
}
const bash = (command, cwd) => run(path.join(HOOKS, 'guard-bash.mjs'), { tool_name: 'Bash', tool_input: { command } }, cwd);
const write = (file_path, cwd) => run(path.join(HOOKS, 'guard-write.mjs'), { tool_name: 'Write', tool_input: { file_path, content: 'x' } }, cwd);
const decisionOf = (r) => (r.status === 2 ? 'deny' : r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : null);
const configWriteDenied = (r) => r.status === 2 && /emberdoor-config-write/.test(r.stderr);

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

describe('R1: only .emberdoor itself and its three switchboard files are protected', () => {
  test("the shipped commands the review quoted pass", () => {
    const root = project();
    assertNotConfigWrite([
      `node -e 'const f=require("./.emberdoor/blackboard/w4/accessibility-engineer.json"); console.log(f.verdict)'`,
      `node -e 'JSON.parse(require("fs").readFileSync(".emberdoor/blackboard/w4/appsec.json","utf8"))'`,
      `node - "$PWD/.emberdoor/scratch/session/modules.json" /tmp/cochange.txt <<'JS'\nconsole.log(1)\nJS`,
      'mkdir -p .emberdoor/scratch/$SESSION/perf',
      'mkdir -p .emberdoor/scratch/flake && FAILS=0',
      'mkdir -p .emberdoor/runbooks',
      'rm -r .emberdoor/scratch',
      'python3 tools/check.py .emberdoor/memory',
      'terraform state pull > .emberdoor/scratch/s1/state.json',
      'tar czf backup.tgz .emberdoor',
      'cd .emberdoor && git status',
    ], root);
    assertNotConfigWrite(['node -v', 'python3 -c "print(1)"', 'ls'], path.join(root, '.emberdoor'));
    assertNotConfigWrite(['python3 x.py ../notes', 'echo x > ../scratch/a'], path.join(root, '.emberdoor', 'memory'));
  });

  test('interpreters that name the switchboard itself are still denied', () => {
    const root = project();
    assertDenied([
      `node -e "require('fs').writeFileSync('.emberdoor/config.json','{}')"`,
      `python3 -c "import shutil; shutil.rmtree('.emberdoor')"`,
      `node -e "require('fs').writeFileSync('.emberdoor/conf'+'ig.json','{}')" .emberdoor/c*.json`,
    ], root);
    assertDenied([`python3 -c "open('overrides.json','w')"`], path.join(root, '.emberdoor'));
  });

  test('every shell block in a shipped plugin document that touches .emberdoor/ gets no decision from guard-bash', () => {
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
        if (!m[2].includes('.emberdoor')) continue;
        const command = m[2].split('\n').map((l) => l.replace(/^\$ /, '')).join('\n').trim();
        blocks.push({ where: path.relative(PLUGINS, f), command });
      }
    }
    assert.ok(blocks.length >= 20, `expected the shipped docs to hold shell blocks touching .emberdoor/, found ${blocks.length}`);
    // No rule at all, not just the switchboard one: these are Emberdoor's own instructions.
    const stopped = blocks.filter((b) => { const r = bash(b.command, root); return r.status !== 0 || r.stdout.trim() !== ''; });
    assert.deepEqual(stopped.map((b) => `${b.where}: ${b.command.slice(0, 120)}`), []);
  });
});

/* ------------------------------------------------------------------ F1 */

describe('F1: emberdoor profile cannot loosen an initialised project from inside Claude Code', () => {
  const cli = (cwd, args, extra) => spawnSync(process.execPath, [CLI, ...args], {
    cwd, encoding: 'utf8', env: cleanEnv({ EMBERDOOR_PROJECT_DIR: cwd, HOME: FAKE_HOME, USERPROFILE: FAKE_HOME, ...extra }), input: '',
  });
  const settingsOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));
  const configOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.emberdoor', 'config.json'), 'utf8'));

  test('inside Claude Code, startup-mvp keeps enforcement, protected paths, adds no allow rule and no defaultMode', () => {
    const root = project({ enforcement: 'gate' });
    const r = cli(root, ['profile', 'startup-mvp'], { CLAUDECODE: '1' });
    assert.equal(r.status, 0, r.stderr);
    const cfg = configOf(root);
    assert.equal(cfg.enforcement, 'gate');
    assert.ok(cfg.protectedPaths.includes('**/.emberdoor/overrides.json'), 'a default protected path was dropped');
    const perms = settingsOf(root).permissions || {};
    assert.deepEqual(perms.allow || [], []);
    assert.equal(perms.defaultMode, undefined);
    assert.ok(settingsOf(root).enabledPlugins['emberdoor-dev@emberdoor'], 'the plugins of the profile must still be enabled');
    assert.match(r.stdout, /Not applied/);
    assert.match(r.stdout, /enforcement "gate" kept/);
    // Since F1c (re-review of f674d17) the rest is printed as JSON for the person's editor.
    assert.match(r.stdout, /set these top-level keys in \.emberdoor[\\/]config\.json yourself, in your editor/);
    assert.equal(decisionOf(bash(['rm', `-${'r'}f`, './build'].join(' '), root)), 'deny');
  });

  test('a .emberdoor/ without config.json is not fresh: it is armed by defaults', () => {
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
    assert.match(r.stderr, /Refusing `emberdoor uninstall --apply`: it would switch off Emberdoor gates that are still on/);
    assert.ok(fs.existsSync(path.join(root, '.emberdoor', 'config.json')));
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

  test('emberdoor-init steps 2 and 6 from inside Claude Code: init, then a profile, both exit 0', () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-review3-init-')));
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
    fs.symlinkSync('.emberdoor', path.join(root, 'f'));
    assertDenied([`echo ${OVERRIDE} > f/overrides.json`, `cp x.json f/`, `echo x > ${root}/f/approvals.json`], root);
    assertNotConfigWrite(['echo x > f/scratch/note.md'], root);
  });

  test('a realpath budget spent on harmless targets does not let the next one through', () => {
    const root = project();
    fs.symlinkSync('.emberdoor', path.join(root, 'f'));
    const harmless = Array.from({ length: 70 }, (_, i) => `echo x > out${i}.txt`).join('; ');
    assertDenied([`${harmless}; echo ${OVERRIDE} > f/overrides.json`], root);
  });

  test('ln whose source is .emberdoor or a switchboard file', () => {
    const root = project();
    assertDenied([
      'ln -s .emberdoor f',
      `ln -s .emberdoor f && echo ${OVERRIDE} > f/overrides.json`,
      'ln -s .emberdoor/config.json c.json',
      `ln -s ${root}/.emberdoor/approvals.json a.json`,
      'ln -s -t links .emberdoor',
    ], root);
    assertNotConfigWrite(['ln -s .emberdoor/memory mem'], root);
  });

  test('guard-write follows a dangling file symlink to the switchboard', () => {
    const root = project();
    fs.symlinkSync('.emberdoor/approvals.json', path.join(root, 'y.json'));
    assert.equal(decisionOf(write('y.json', root)), 'ask');
  });
});

/* ------------------------------------------------------------------ F3 */

describe('F3: redirections, quoting and the writers the review listed', () => {
  test('>| and >! are redirections, not pipes', () => {
    assertDenied([`echo ${OVERRIDE} >| .emberdoor/overrides.json`, `echo x >! .emberdoor/overrides.json`, 'echo x>|.emberdoor/config.json'], project());
  });

  test('$\'…\' is decoded, $\'\' and $"" are nothing, an undecodable $ that could spell it is protected', () => {
    // The folder's name with something in the middle of it.
    const split = (mid) => `${'.emberdoor'.slice(0, 4)}${mid}${'.emberdoor'.slice(4)}`;
    assertDenied([
      `echo ${OVERRIDE} > $'\\x2eemberdoor/overrides.json'`,
      `echo x > $'\\056emberdoor/config.json'`,
      `echo ${OVERRIDE} > ${split("$''")}/overrides.json`,
      `echo x > ${split('$""')}/overrides.json`,
      `echo x > ${split('$X').slice(0, 6)}/overrides.json`,
      'echo x > .emberdoor/$F',
      'echo x > "$D/overrides.json"',
    ], project());
    assertNotConfigWrite(['echo x > $OUT', 'echo x > "$TMPDIR/log.txt"'], project());
  });

  test('every writer with an output operand', () => {
    const root = project();
    assertDenied([
      'sort -o .emberdoor/overrides.json x.json',
      'sort --output=.emberdoor/overrides.json x.json',
      'ditto x.json .emberdoor/overrides.json',
      'git mv x.json .emberdoor/overrides.json',
      `printf 'a\\n{}\\n.\\nw\\n' | ed -s .emberdoor/config.json`,
      `ex -sc '%d|x' .emberdoor/config.json`,
      'uniq x.json .emberdoor/overrides.json',
      'split -l 1000 x.json .emberdoor/overrides.json',
      'echo x.json | cpio -pd .emberdoor',
      'base64 -d -i x.b64 -o .emberdoor/overrides.json',
      'openssl enc -d -base64 -in x.b64 -out .emberdoor/overrides.json',
      'wget -O .emberdoor/overrides.json http://example.invalid/x',
      'curl -o .emberdoor/overrides.json http://example.invalid/x',
      'curl --output .emberdoor/approvals.json http://example.invalid/x',
      'curl -o.emberdoor/config.json http://example.invalid/x',
      'tar -C .emberdoor -xf payload.tar',
      'tar -xf payload.tar .emberdoor/overrides.json',
      'tar xzf payload.tgz --directory=.emberdoor',
      'unzip -o payload.zip -d .emberdoor',
      'unzip payload.zip .emberdoor/config.json',
      'patch .emberdoor/config.json p.diff',
      'patch -d .emberdoor -p1 < p.diff',
      'git checkout attacker -- .emberdoor/overrides.json',
      'git -C .emberdoor checkout -- overrides.json',
      'git restore --source attacker .emberdoor/config.json',
      'git apply --directory=.emberdoor p.diff',
    ], root);
    const inside = path.join(root, '.emberdoor');
    assertDenied(['tar -xf payload.tar', 'unzip -o payload.zip', 'patch -p1 < p.diff', 'git apply p.diff'], inside);
    assertDenied(['git -C .emberdoor apply p.diff'], root);
    assertNotConfigWrite([
      'sort -o sorted.txt .emberdoor/memory/INDEX.md',
      'curl -o out.json http://example.invalid/x',
      'tar -tf payload.tar',
      'tar xzf node.tgz -C /tmp/node',
      'git checkout main',
      'git -C .emberdoor log --oneline',
      'base64 -i .emberdoor/config.json',
    ], root);
  });
});

/* ------------------------------------------------------------------ T1 */

describe('T1: brace expansion is bounded', () => {
  test('more than 8 groups counts as protected, and stays fast', () => {
    const groups = (n) => () => assert.equal(writesSwitchboard(`echo x > ${'{a,b}'.repeat(n)}`), true);
    // Written out, 22 groups are 4,194,304 names.
    assert.ok(cost(groups(22)) < Math.max(cost(groups(9)), 1) * MOST, 'the groups are written out');
    const DOT = 'echo x > .emberdoor/';
    for (const [head, unit, tail, protects] of [['echo x > .{', 'a,', '', false], ['echo x > .', '{', '', true], ['echo x > .', '*', 'b', false],
      ['echo x > ', '${', '', false], [`${DOT}${'{a,b}'.repeat(8)}`, 'c', '', true], [DOT, 'a*', '', false]]) {
      const grows = growth((text) => assert.equal(writesSwitchboard(text, '/tmp/x'), protects), unit, 99_000, { head, tail });
      assert.ok(grows < MOST, `${head}${unit}: ${TIMES} times the text takes ${grows.toFixed(1)} times the work`);
    }
  });

  test('a few groups are expanded and judged', () => {
    assert.equal(writesSwitchboard('echo x > .{emberdoor,git}/{config,x}.json'), true);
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
    assert.equal(decisionOf(write('../.emberdoor/overrides.json', sub)), 'ask');
  });

  test('a file named like a protected path below the cwd is judged where it really is', () => {
    const root = project({ enforcement: 'gate', protectedPaths: ['.github/workflows/**'] });
    const sub = path.join(root, 'docs', 'example');
    fs.mkdirSync(sub, { recursive: true });
    // docs/example/.github/workflows/ci.yml is not the project's workflow directory.
    assert.equal(decisionOf(write('.github/workflows/ci.yml', sub)), null);
  });
});
