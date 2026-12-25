/**
 * The configuration layers end to end (ROADMAP M95 exit boxes; ADR-0006 with the maintainer's
 * decisions of 2026-12-08): the real CLI, the real gate hook and the real files.
 *
 *   defaults < global < team < local, the managed layer on top; a team lock beats a personal
 *   layer; a key the team does not lock is free, `enforcement: "off"` included; a local file git
 *   tracks is ignored and `emberdoor doctor` fails naming it.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const GUARD_BASH = path.join(HERE, '..', 'hooks', 'guard-bash.mjs');
const SESSION_START = path.join(HERE, '..', 'hooks', 'session-start.mjs');
const TMP = fs.realpathSync.native(os.tmpdir());
const BUDGET_MS = 3000;

// In-process calls must not see the layers of the machine that runs the test.
const EMPTY_HOME = fs.mkdtempSync(path.join(TMP, 'emberdoor-layers-empty-'));
const SAVED = {};
for (const name of ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME', 'APPDATA']) { SAVED[name] = process.env[name]; process.env[name] = EMPTY_HOME; }
const { config, teamConfig, gatePolicy, configLayers } = await import('../lib/emberdoor.mjs');
const { LOCAL_FILE, STATE_DIR, globalConfigFile, managedConfigFile, loadPersonalLayers } = await import('../lib/config-layers.mjs');
const { KERNEL_KEYS } = await import('../lib/config-keys.mjs');

const made = [EMPTY_HOME];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
  for (const [name, value] of Object.entries(SAVED)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
});

const HAS_GIT = spawnSync('git', ['--version'], { encoding: 'utf8' }).status === 0;
const git = (cwd, args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });

/** A project with a team file, and a home directory with (or without) a global file. */
function fixture({ team = {}, local, global, repo = false } = {}) {
  const root = fs.mkdtempSync(path.join(TMP, 'emberdoor-layers-'));
  const home = fs.mkdtempSync(path.join(TMP, 'emberdoor-layers-home-'));
  made.push(root, home);
  if (repo) git(root, ['init', '-q']); else fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, STATE_DIR));
  if (team !== null) fs.writeFileSync(path.join(root, STATE_DIR, 'config.json'), typeof team === 'string' ? team : JSON.stringify(team));
  const localFile = path.join(root, STATE_DIR, LOCAL_FILE);
  if (local !== undefined) fs.writeFileSync(localFile, typeof local === 'string' ? local : JSON.stringify(local));
  // The environment a session of this person has: no XDG override, the platform's own variables.
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData', 'Roaming'), EMBERDOOR_PROJECT_DIR: root, CLAUDE_PROJECT_DIR: root };
  delete env.XDG_CONFIG_HOME;
  const globalFile = globalConfigFile({ env, home });
  if (global !== undefined) {
    fs.mkdirSync(path.dirname(globalFile), { recursive: true });
    fs.writeFileSync(globalFile, typeof global === 'string' ? global : JSON.stringify(global));
  }
  const cli = (...args) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: root, env, encoding: 'utf8', timeout: BUDGET_MS });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const show = (...args) => { const r = cli('config', 'show', '--json', ...args); return { ...r, json: r.out.trim().startsWith('{') ? JSON.parse(r.out) : null }; };
  /** Start a session with the real hook: a personal value that loosens a gate needs one (lib/layer-session.mjs). */
  let session = 0;
  const start = () => {
    session += 1;
    const r = spawnSync(process.execPath, [SESSION_START], { cwd: root, env, encoding: 'utf8', timeout: BUDGET_MS, input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', session_id: `s${session}`, cwd: root }) });
    assert.equal(r.status, 0, r.stderr);
  };
  /** Run the real guard-bash on a command a Bash rule denies. "deny" or "silent". */
  const gate = (command = 'git push --force origin main') => {
    const r = spawnSync(process.execPath, [GUARD_BASH], { cwd: root, env, encoding: 'utf8', timeout: BUDGET_MS, input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: root, session_id: `s${session}` }) });
    return r.status === 2 ? 'deny' : r.status === 0 && !r.stdout.trim() ? 'silent' : `unexpected exit ${r.status}: ${r.stdout}${r.stderr}`;
  };
  const row = (json, key) => json.keys.find((k) => k.key === key);
  return { root, home, env, globalFile, localFile, cli, show, gate, row, start };
}

describe('emberdoor config show --origin: where every value comes from', () => {
  test('all four layers: every registry key has a row with its origin, and the command exits 0', () => {
    const f = fixture({ team: { enforcement: 'gate', secretScan: true, indexTokenBudget: 4000 }, local: { enforcement: 'warn', readBeforeWrite: false }, global: { indexTokenBudget: 9000, verifyOnStop: false, handoffSummaryTokenBudget: 200 } });
    const r = f.show('--origin');
    assert.equal(r.code, 0, r.out + r.err);
    assert.equal(r.json.format, 1);
    for (const e of KERNEL_KEYS) assert.ok(f.row(r.json, e.key), `no row for ${e.key}`);
    assert.ok(r.json.keys.every((k) => ['default', 'global', 'team', 'local', 'managed'].includes(k.origin)));
    assert.deepEqual([f.row(r.json, 'enforcement').value, f.row(r.json, 'enforcement').origin, f.row(r.json, 'enforcement').loosened], ['warn', 'local', true], 'a local value overrides the team value of an unlocked gate key');
    assert.deepEqual([f.row(r.json, 'secretScan').value, f.row(r.json, 'secretScan').origin], [true, 'team']);
    assert.deepEqual([f.row(r.json, 'verifyOnStop').value, f.row(r.json, 'verifyOnStop').origin], [false, 'global']);
    assert.deepEqual([f.row(r.json, 'indexTokenBudget').value, f.row(r.json, 'indexTokenBudget').origin], [4000, 'team']);
    assert.deepEqual(f.row(r.json, 'indexTokenBudget').shadowed, [{ layer: 'global', value: 9000 }]);
    assert.deepEqual([f.row(r.json, 'lateralStrike').value, f.row(r.json, 'lateralStrike').origin], ['off', 'default']);
    assert.deepEqual(r.json.layers.map((l) => [l.layer, l.state]), [['managed', fs.existsSync(managedConfigFile()) ? 'ok' : 'absent'], ['global', 'ok'], ['local', 'ok'], ['team', 'ok']]);

    const text = f.cli('config', 'show', '--origin');
    assert.equal(text.code, 0);
    assert.match(text.out, /^key\s+value\s+origin\s+lock\s+note$/m);
    assert.match(text.out, /^enforcement\s+"warn"\s+local\s+free\s+loosened: team "gate"$/m);
    assert.match(text.out, /^loosened: 3 {3}refused: 0 {3}shadowed: 1 {3}unreadable layers: 0/m);
    assert.equal(f.cli('config', 'show', '--origin', '--strict').code, 1, '--strict fails on a loosened key');
  });

  test('exit 1 when a local or a global value loosens a key the team locks', () => {
    const team = { enforcement: 'gate', locks: { enforcement: 'locked', secretScan: 'locked' } };
    const local = fixture({ team, local: { enforcement: 'off' } }).show('--origin');
    assert.equal(local.code, 1);
    assert.equal(local.json.keys.find((k) => k.key === 'enforcement').value, 'gate');
    const global = fixture({ team, global: { secretScan: false } }).show('--origin');
    assert.equal(global.code, 1);
    assert.equal(global.json.keys.find((k) => k.key === 'secretScan').value, true);
    assert.deepEqual(global.json.refused.map((r) => [r.key, r.layer]), [['secretScan', 'global']]);
    assert.equal(fixture({ team, local: { enforcement: 'gate' } }).show().code, 0, 'a value at the floor is not refused');
  });

  test('exit 1 for a personal value of the wrong type, an unknown personal key and locks in a personal layer', () => {
    assert.equal(fixture({ local: { enforcement: 'loud' } }).show().code, 1);
    assert.equal(fixture({ local: { enforcemnt: 'off' } }).show().code, 1);
    assert.equal(fixture({ global: { locks: { enforcement: 'locked' } } }).show().code, 1);
  });

  test('exit 2 when a layer file exists and cannot be read; 2 wins over 1', () => {
    const broken = fixture({ team: { enforcement: 'gate', locks: { secretScan: 'locked' } }, local: '{nope', global: { secretScan: false } });
    const r = broken.show('--origin');
    assert.equal(r.code, 2, r.out + r.err);
    assert.equal(r.json.layers.find((l) => l.layer === 'local').state, 'unreadable');
    assert.equal(r.json.summary.refused, 1, 'the refused global value is still reported');
    assert.equal(fixture({ global: '[1]' }).show().code, 2);
    assert.equal(fixture({ team: '{nope' }).show().code, 2, 'an unreadable team file');
  });

  test('a local file that is a symbolic link is not read: exit 2', (t) => {
    const f = fixture({ team: { enforcement: 'gate' } });
    const target = path.join(f.root, 'elsewhere.json');
    fs.writeFileSync(target, '{"enforcement":"off"}');
    try { fs.symlinkSync(target, f.localFile); } catch (err) { t.skip(`could-not-measure: this account cannot create a symbolic link (${err.code})`); return; }
    assert.equal(f.show().code, 2);
    assert.equal(f.gate(), 'deny', 'the linked file switched nothing off');
  });

  test('an unknown sub-command or option is refused with the usage', () => {
    const f = fixture({});
    assert.equal(f.cli('config').code, 1);
    assert.equal(f.cli('config', 'show', '--global-file', 'x').code, 1);
  });
});

describe('the layers at the gate: the real guard-bash', () => {
  test('a local enforcement off takes effect when the team does not lock it', () => {
    const f = fixture({ team: { enforcement: 'gate' } });
    assert.equal(f.gate(), 'deny', 'the team file alone gates the command');
    fs.writeFileSync(f.localFile, '{"enforcement":"off"}');
    f.start();
    assert.equal(f.gate(), 'silent');
    assert.equal(f.gate(`echo x > ${STATE_DIR}/config.json`), 'deny', 'a configuration write stays denied under a personal off');
  });

  test('it is refused, with the lock named, when the team locks enforcement', () => {
    const f = fixture({ team: { enforcement: 'gate', locks: { enforcement: 'locked' } }, local: { enforcement: 'off' } });
    assert.equal(f.gate(), 'deny');
    const r = f.cli('config', 'show', '--origin');
    assert.equal(r.code, 1);
    assert.match(r.out, /^enforcement\s+"gate"\s+team\s+locked\s+refused: local "off" \(locked by the team file\)$/m);
    const min = fixture({ team: { enforcement: 'gate', locks: { enforcement: { min: 'warn' } } }, local: { enforcement: 'off' } });
    assert.match(min.cli('config', 'show', '--origin').out, /^enforcement\s+"warn"\s+team\s+min "warn"\s+refused: local "off" \(the team file locks it at a minimum of "warn"\)$/m);
  });

  test('the global file is read from the home directory, below the team file', () => {
    const free = fixture({ team: {}, global: { enforcement: 'off' } });
    if (process.platform !== 'win32') assert.equal(free.globalFile, path.join(free.home, '.config', 'emberdoor', 'config.json'));
    else assert.equal(free.globalFile, path.join(free.home, 'AppData', 'Roaming', 'emberdoor', 'config.json'));
    free.start();
    assert.equal(free.gate(), 'silent', 'no team file sets enforcement, so the global value is in effect');
    assert.equal(free.show().json.layers.find((l) => l.layer === 'global').file, free.globalFile);
    assert.equal(fixture({ team: { enforcement: 'gate' }, global: { enforcement: 'off' } }).gate(), 'deny', 'a team value shadows the global one');
  });

  test('XDG_CONFIG_HOME moves the global file when it holds an absolute path', { skip: process.platform === 'win32' && 'XDG_CONFIG_HOME is not read on Windows' }, () => {
    const f = fixture({ team: {} });
    const xdg = path.join(f.home, 'xdg');
    fs.mkdirSync(path.join(xdg, 'emberdoor'), { recursive: true });
    fs.writeFileSync(path.join(xdg, 'emberdoor', 'config.json'), '{"enforcement":"off"}');
    assert.equal(f.gate(), 'deny');
    f.env.XDG_CONFIG_HOME = xdg;
    f.start();
    assert.equal(f.gate(), 'silent');
    f.env.XDG_CONFIG_HOME = 'relative/path';
    assert.equal(f.gate(), 'deny', 'a relative value is ignored');
  });
});

describe('a local file git tracks is ignored, and doctor fails naming it', { skip: !HAS_GIT && 'could-not-measure: git is not on PATH' }, () => {
  test('tracked: not read, config show exits 1, doctor prints a FAIL line with the file and the fix', () => {
    const f = fixture({ team: { enforcement: 'gate' }, local: { enforcement: 'off' }, repo: true });
    f.start();
    assert.equal(f.gate(), 'silent', 'untracked, it is read');
    assert.equal(git(f.root, ['add', '-f', `${STATE_DIR}/${LOCAL_FILE}`]).status, 0);
    assert.equal(f.gate(), 'deny', 'tracked, it is ignored');
    const r = f.show('--origin');
    assert.equal(r.code, 1);
    assert.equal(r.json.layers.find((l) => l.layer === 'local').state, 'ignored');
    assert.equal(r.json.summary.tracked, 1);
    const doctor = f.cli('doctor');
    assert.notEqual(doctor.code, 0);
    const line = doctor.out.split('\n').find((l) => /FAIL/.test(l) && l.includes(LOCAL_FILE));
    assert.ok(line, doctor.out);
    assert.match(line, /is tracked by git and is being ignored/);
    assert.match(doctor.out, new RegExp(`git rm --cached ${STATE_DIR}/${LOCAL_FILE.replace(/\./g, '\\.')}`));
  });

  test('emberdoor init ignores the local file and never creates it; git status never lists it', () => {
    const root = fs.mkdtempSync(path.join(TMP, 'emberdoor-layers-init-'));
    made.push(root);
    git(root, ['init', '-q']);
    const env = { ...process.env, EMBERDOOR_PROJECT_DIR: root, CLAUDE_PROJECT_DIR: root, HOME: EMPTY_HOME, USERPROFILE: EMPTY_HOME };
    const init = spawnSync(process.execPath, [CLI, 'init'], { cwd: root, env, encoding: 'utf8', timeout: BUDGET_MS });
    assert.equal(init.status, 0, init.stdout + init.stderr);
    const local = path.join(root, STATE_DIR, LOCAL_FILE);
    assert.ok(fs.existsSync(path.join(root, STATE_DIR, 'config.json')), 'the team file is written');
    assert.equal(fs.existsSync(local), false, 'init never creates the local file');
    assert.ok(fs.readFileSync(path.join(root, '.gitignore'), 'utf8').split(/\r?\n/).includes(`${STATE_DIR}/${LOCAL_FILE}`));
    fs.writeFileSync(local, '{"enforcement":"warn"}');
    const status = git(root, ['status', '--porcelain', '--untracked-files=all']);
    assert.equal(status.status, 0);
    assert.ok(!status.stdout.includes(LOCAL_FILE), status.stdout);
    assert.equal(git(root, ['add', '-A']).status, 0);
    assert.ok(!git(root, ['ls-files']).stdout.includes(LOCAL_FILE), '`git add -A` does not stage it');
    // A second init adds nothing twice.
    spawnSync(process.execPath, [CLI, 'init'], { cwd: root, env, encoding: 'utf8', timeout: BUDGET_MS });
    assert.equal(fs.readFileSync(path.join(root, '.gitignore'), 'utf8').split(/\r?\n/).filter((l) => l === `${STATE_DIR}/${LOCAL_FILE}`).length, 1);
  });
});

describe('emberdoor doctor: the layers', () => {
  test('one line per loosened key, and they do not fail the run on their own', () => {
    const f = fixture({ team: { enforcement: 'gate' }, local: { enforcement: 'warn', secretScan: false, indexTokenBudget: 9000 }, global: { verifyOnStop: false } });
    const loosened = f.show().json.keys.filter((k) => k.loosened).map((k) => k.key).sort();
    assert.deepEqual(loosened, ['enforcement', 'secretScan', 'verifyOnStop']);
    const lines = f.cli('doctor').out.split('\n').filter((l) => /looser than the team's/.test(l));
    assert.equal(lines.length, 3, lines.join('\n'));
    for (const key of loosened) assert.equal(lines.filter((l) => l.includes(`"${key}"`)).length, 1, key);
    assert.ok(lines.every((l) => /^ note /.test(l)), 'a loosened key is a note, not a failure');
    assert.match(lines.find((l) => l.includes('"enforcement"')), /from the local layer/);
    assert.match(lines.find((l) => l.includes('"verifyOnStop"')), /from the global layer/);
  });

  test('a refused value is a FAIL line; an unreadable layer is could-not-measure', () => {
    const refused = fixture({ team: { enforcement: 'gate', locks: { enforcement: 'locked' } }, local: { enforcement: 'off' } }).cli('doctor');
    assert.match(refused.out, /^ FAIL .*the local layer sets "enforcement" to "off", which is not applied: locked by the team file/m);
    assert.equal(refused.code, 1);
    const unreadable = fixture({ team: { enforcement: 'gate' }, local: '{nope' }).cli('doctor');
    assert.match(unreadable.out, /^ CNM .*configuration layer local: could-not-measure/m);
  });

  test('with no personal layer doctor prints no layer line at all', () => {
    const out = fixture({ team: { enforcement: 'gate' } }).cli('doctor').out;
    assert.doesNotMatch(out, /configuration layer|looser than the team/);
  });
});

describe('the layer reader, in process', () => {
  test('the managed layer is above the local layer and a team lock', () => {
    const f = fixture({ team: { enforcement: 'warn', secretScan: false, locks: { secretScan: 'locked' } }, local: { enforcement: 'off' } });
    const managedFile = path.join(f.home, 'managed-config.json');
    fs.writeFileSync(managedFile, '{"enforcement":"gate","secretScan":true}');
    const report = configLayers(f.root, { layerOptions: { env: f.env, home: f.home, managedFile } });
    assert.equal(report.config.enforcement, 'gate');
    assert.equal(report.config.secretScan, true);
    assert.equal(report.keys.find((k) => k.key === 'enforcement').origin, 'managed');
    assert.deepEqual(report.keys.find((k) => k.key === 'enforcement').refused.map((r) => r.reason), ['set by the managed file']);
  });

  test('the managed path is fixed per operating system and no option of a hook moves it', () => {
    assert.equal(managedConfigFile('darwin'), '/Library/Application Support/Emberdoor/managed-config.json');
    assert.equal(managedConfigFile('linux'), '/etc/emberdoor/managed-config.json');
    assert.equal(managedConfigFile('win32'), 'C:\\Program Files\\Emberdoor\\managed-config.json');
    assert.equal(loadPersonalLayers({})[0].file, managedConfigFile(), 'the default is the fixed path');
  });

  test('only the outermost governing directory\'s local file is read', () => {
    const f = fixture({ team: { enforcement: 'gate' } });
    const inner = path.join(f.root, 'vendor', 'cloned');
    fs.mkdirSync(path.join(inner, STATE_DIR), { recursive: true });
    fs.writeFileSync(path.join(inner, STATE_DIR, 'config.json'), '{}');
    fs.writeFileSync(path.join(inner, STATE_DIR, LOCAL_FILE), '{"enforcement":"off","secretScan":false}');
    assert.equal(gatePolicy(inner).cfg.enforcement, 'gate', 'a planted local file switches nothing off');
    assert.equal(gatePolicy(inner).cfg.secretScan, true);
    assert.equal(config(inner).enforcement, 'gate');
    fs.writeFileSync(f.localFile, '{"secretScan":false}');
    assert.equal(gatePolicy(inner).cfg.secretScan, true, 'no session has started with it');
    assert.equal(gatePolicy(inner, { asNewSession: true }).cfg.secretScan, false, 'the outermost one is the person\'s own');
  });

  test('writers read the team layer alone: a personal value never reaches what is written back', () => {
    const f = fixture({ team: { enforcement: 'gate', indexTokenBudget: 4000, locks: { indexTokenBudget: 'locked' } }, local: { enforcement: 'off', readBeforeWrite: false } });
    assert.equal(config(f.root, { asNewSession: true }).enforcement, 'off');
    const team = teamConfig(f.root);
    assert.equal(team.enforcement, 'gate');
    assert.equal(team.readBeforeWrite, true);
    assert.deepEqual(team.locks, { indexTokenBudget: 'locked' }, 'a lock survives a rewrite of the team file');
  });
});
