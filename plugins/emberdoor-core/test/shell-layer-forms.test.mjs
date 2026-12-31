/**
 * Three shell forms around the configuration layer files (ROADMAP M95).
 *
 *  - #230: a command substitution inside double quotes that only READS a layer file is not a
 *    write; one that hides a write target, a command word or executed text still is.
 *  - #183: removing or renaming a directory that holds a layer file is a write: the governing
 *    project directory and the directories above it, and the directories above a global file
 *    that exists. Ordinary commands next to them are not.
 *  - #229: a command over the length cap is denied unread wherever the layer gate applies, in a
 *    project that never ran `emberdoor init` and under `enforcement: "off"`.
 *
 * The classifier is called in process with a temporary home; #229 runs the real guard-bash.
 */
import './fixtures/own-home.mjs';
import { test, describe, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GUARD_BASH = path.join(HERE, '..', 'hooks', 'guard-bash.mjs');
const TMP = fs.realpathSync.native(os.tmpdir());
const WIN = process.platform === 'win32';
const posix = (p) => p.split(path.sep).join('/');

const temps = [];
const mkdtemp = (prefix) => { const d = fs.mkdtempSync(path.join(TMP, prefix)); temps.push(d); return d; };
const SAVED = {};
const VARS = ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME', 'APPDATA'];

/** A home with a global Emberdoor file, and one without. */
const HOME_WITH = mkdtemp('emberdoor-forms-home-');
const HOME_WITHOUT = mkdtemp('emberdoor-forms-bare-');
function useHome(dir) {
  process.env.HOME = dir;
  process.env.USERPROFILE = dir;
  process.env.APPDATA = path.join(dir, 'AppData', 'Roaming');
  delete process.env.XDG_CONFIG_HOME;
}
const { globalConfigFile } = await import('../lib/config-layers.mjs');
const { writesLayerTarget: writesSwitchboard } = await import('../lib/layer-targets.mjs');
const { quotedSubstitutions } = await import('../lib/shell-tokens.mjs');

let GLOBAL; // the global file of HOME_WITH, in the shell's spelling
let PROJECT; // an initialised project
before(() => {
  for (const v of VARS) SAVED[v] = process.env[v];
  useHome(HOME_WITH);
  const file = globalConfigFile({ env: process.env, home: HOME_WITH });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{}\n');
  GLOBAL = posix(file);
  PROJECT = mkdtemp('emberdoor-forms-proj-');
  fs.mkdirSync(path.join(PROJECT, '.git'));
  fs.mkdirSync(path.join(PROJECT, '.emberdoor'));
  fs.mkdirSync(path.join(PROJECT, 'src'));
  fs.writeFileSync(path.join(PROJECT, '.emberdoor', 'config.json'), '{}\n');
});
after(() => {
  for (const v of VARS) { if (SAVED[v] === undefined) delete process.env[v]; else process.env[v] = SAVED[v]; }
  for (const d of temps) fs.rmSync(d, { recursive: true, force: true });
});

const writes = (command, { cwd = PROJECT, governing = [PROJECT], scope = 'all' } = {}) => writesSwitchboard(command, cwd, { scope, governing });

describe('#230: a quoted command substitution is read, not assumed to write', () => {
  const reads = () => [
    `echo "$(cat ${GLOBAL})"`,
    `cat "$(echo ${GLOBAL})"`,
    `wc -l "$(ls ${GLOBAL})"`,
    'echo "$(cat .emberdoor/config.json)"',
    'grep enforcement "$(echo .emberdoor/config.json)" > /dev/null',
    'echo "level: $(jq -r .enforcement .emberdoor/config.json)" | head -1',
  ];
  /**
   * These only read too, and are refused. A substitution passes when the whole command is on a closed
   * list of programs that print; a value kept in a variable, `jq` on a computed name, backticks, a
   * test on `git status` and a substitution inside another one are not, so nothing proves what they do.
   */
  const refusedReads = () => [
    `x="$(cat ${GLOBAL})"; echo "$x"`,
    `jq . "$(printf %s ${GLOBAL})"`,
    `echo "\`cat ${GLOBAL}\`"`,
    'test -n "$(git status --porcelain .emberdoor/config.json)" && echo changed',
    'cat "$(echo "$(echo .emberdoor/config.json)")"',
  ];
  const writing = () => [
    `echo "$(date)" > "${GLOBAL}"`,
    `echo "$(cat ${GLOBAL} | tee ${GLOBAL})"`,
    'echo hi > "$(echo .emberdoor/config.json)"',
    'echo "$(echo hi > .emberdoor/config.json)"',
    'tee "$(echo .emberdoor/config.json)" < /dev/null',
    'cp /tmp/x "$(echo .emberdoor/config.json)"',
    'F=.emberdoor/config.json; echo "$(echo hi > $F)"',
    'x="$(echo .emberdoor/config.json)"; echo hi > "$x"',
    '"$(echo tee)" .emberdoor/config.json',
    '"$(echo /usr/bin/tee)" .emberdoor/config.json',
    'eval "$(echo "echo {} > .emberdoor/config.json")"',
    'bash -c "$(cat steps.sh)" # then .emberdoor/config.json',
    'cd .emberdoor && echo "$(echo hi > config.json)"',
    'echo "$(echo "$(echo "$(echo hi > .emberdoor/config.json)")")"',
    'echo "$((1 + 1))" > .emberdoor/config.json',
    'echo "$(echo hi" > .emberdoor/config.json',
  ];

  test('read-only forms pass, in a project and for the global file', () => {
    const denied = reads().filter((c) => writes(c));
    assert.deepEqual(denied, [], 'read-only commands classified as writes');
  });

  test('read-only forms pass in a session with no governing project too (personal scope)', () => {
    const cwd = mkdtemp('emberdoor-forms-none-');
    const denied = reads().filter((c) => writes(c, { cwd, governing: [], scope: 'personal' }));
    assert.deepEqual(denied, []);
  });

  test('a read outside the closed list is refused, because nothing proves it', () => {
    const passed = refusedReads().filter((c) => !writes(c));
    assert.deepEqual(passed, [], 'forms the rule is not meant to excuse');
  });

  test('a write hidden in or behind a substitution is still a write', () => {
    const passed = writing().filter((c) => !writes(c));
    assert.deepEqual(passed, [], 'writes classified as read-only');
  });

  test('the scanner returns the bodies, and null when it cannot delimit them', () => {
    assert.deepEqual(quotedSubstitutions('echo "$(cat a) and `cat b`" $(not quoted)'), ['cat a', 'cat b']);
    assert.deepEqual(quotedSubstitutions(`echo '"$(inside single quotes)"'`), []);
    assert.deepEqual(quotedSubstitutions('echo "$(echo ")" > x)"'), ['echo ")" > x']);
    assert.equal(quotedSubstitutions('echo "$(unclosed"'), null);
    assert.equal(quotedSubstitutions('echo "$((1+1))"'), null);
  });
});

describe('#183: removing or renaming a directory above a layer file', { skip: WIN ? 'the forms below are POSIX shell' : false }, () => {
  const name = () => path.basename(PROJECT);
  const removing = () => [
    `rm -rf ../${name()}`,
    `rm -rf ${posix(PROJECT)}`,
    'rm -rf .',
    'rm -r ./',
    'cd src && rm -rf ..',
    `mv ../${name()} ../gone`,
    `cd .. && mv ${name()} gone`,
    'rm -rf "$PWD"',
    'rm -rf "$(pwd)"',
    'find . -delete',
    `rm -rf ${posix(path.dirname(PROJECT))}`,
    'rm -rf ~/.config',
    'mv ~/.config ~/.config.bak',
    'rm -rf "$HOME/.config"',
    'rm -rf "$HOME"',
    'rm -rf ~',
    'mv -t /tmp/elsewhere ~/.config',
  ];
  const ordinary = () => [
    'rm -rf node_modules .cache',
    'rm -rf src',
    'mv src lib',
    'mv notes.md ~/',
    'cp a.txt ~/.config/',
    'mkdir -p ~/.config/other-app',
    'rm -rf ~/.config/other-app',
    'rm -rf ../other-clone',
    "find . -name '*.tmp' -delete",
    'find src -delete',
    'rm -rf "$TMPDIR/build"',
    'rm -rf "$WORK"',
    'rm ~/.config',
    'ls ~/.config ..',
    'mv * ../backup/',
    'rm -rf ./*',
    'rm -rf ~/*',
    'mv ~/Downloads/report.pdf .',
    'git clean -fd src',
  ];

  test('each removal or rename of a directory above a layer file is a write', () => {
    const passed = removing().filter((c) => !writes(c));
    assert.deepEqual(passed, []);
  });

  test('ordinary commands in the same places are not', () => {
    const denied = ordinary().filter((c) => writes(c));
    assert.deepEqual(denied, []);
  });

  test('a project that does not govern the session is not protected: removing another clone passes', () => {
    const other = mkdtemp('emberdoor-forms-other-');
    fs.mkdirSync(path.join(other, '.emberdoor'));
    assert.equal(writes(`rm -rf ${posix(other)}`), false);
    assert.equal(writes(`rm -rf ${posix(other)}`, { cwd: other, governing: [other] }), true);
  });

  test('with no global file on the machine, the directories above its place are free', () => {
    useHome(HOME_WITHOUT);
    try {
      const cwd = mkdtemp('emberdoor-forms-none-');
      for (const c of ['rm -rf ~/.config', 'mv ~/.config ~/.config.bak']) assert.equal(writes(c, { cwd, governing: [], scope: 'personal' }), false, c);
    } finally { useHome(HOME_WITH); }
  });

  test('in a session with no governing project the directories above an existing global file are still protected', () => {
    const cwd = mkdtemp('emberdoor-forms-none-');
    assert.equal(writes('rm -rf ~/.config', { cwd, governing: [], scope: 'personal' }), true);
    assert.equal(writes('rm -rf src', { cwd, governing: [], scope: 'personal' }), false);
  });
});

describe('#229: a command over the length cap is denied unread wherever the layer gate applies', () => {
  const LONG = `echo ${'x'.repeat(100_001)}`;
  function guard(cwd, command) {
    const env = { ...process.env, HOME: HOME_WITHOUT, USERPROFILE: HOME_WITHOUT, APPDATA: path.join(HOME_WITHOUT, 'AppData', 'Roaming') };
    delete env.XDG_CONFIG_HOME; delete env.CLAUDE_PROJECT_DIR; delete env.EMBERDOOR_PROJECT_DIR;
    const payload = JSON.stringify({ cwd, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } });
    return spawnSync(process.execPath, [GUARD_BASH], { input: payload, cwd, env, encoding: 'utf8', timeout: 3000 });
  }

  test('in a project that never ran emberdoor init: denied, and nothing is created there', () => {
    const dir = mkdtemp('emberdoor-forms-bare-proj-');
    fs.mkdirSync(path.join(dir, '.git'));
    const r = guard(dir, LONG);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr, /denied this command without checking it/);
    assert.match(r.stderr, /does not depend on `enforcement` or on `emberdoor init`/);
    assert.deepEqual(fs.readdirSync(dir), ['.git']);
    const short = guard(dir, 'echo ok');
    assert.equal(short.status, 0, short.stderr);
    assert.equal(short.stdout.trim(), '');
  });

  test('under enforcement off: denied and recorded as command-too-long', () => {
    const dir = mkdtemp('emberdoor-forms-off-proj-');
    fs.mkdirSync(path.join(dir, '.git'));
    fs.mkdirSync(path.join(dir, '.emberdoor'));
    fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({ enforcement: 'off' }));
    const r = guard(dir, LONG);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr, /denied this command without checking it/);
    const metrics = path.join(dir, '.emberdoor', 'metrics');
    const events = fs.readdirSync(metrics).flatMap((f) => fs.readFileSync(path.join(metrics, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
    assert.deepEqual(events.filter((e) => e.kind !== 'hook_timing').map((e) => [e.kind, e.gate]), [['gate_blocked', 'command-too-long']]);
    const short = guard(dir, 'echo ok');
    assert.equal(short.status, 0, short.stderr);
  });
});
