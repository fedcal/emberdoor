/**
 * A personal configuration layer that changes while a session runs (ROADMAP M95; security review
 * of 2026-12-17, findings F3, F4, F6, F7, F9 and F14; issue #249), through the real session-start
 * and the real gates.
 *
 *  - A value that loosens a gate, from a personal file that is new or changed since the session
 *    started, is not in force in that session. One that tightens is, at once.
 *  - Session start names every loosened gate key to the person, with its file and value.
 *  - What cannot be read or trusted holds the strict side, and is reported.
 *
 * HOME and every variable that locates a layer point into a throwaway directory.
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
const hook = (name) => path.join(HERE, '..', 'hooks', `${name}.mjs`);
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const TMP = fs.realpathSync.native(os.tmpdir());
const BUDGET_MS = 3000;
const WIN = process.platform === 'win32';

const made = [];
const mkdtemp = (p) => { const d = fs.mkdtempSync(path.join(TMP, p)); made.push(d); return d; };
const EMPTY_HOME = mkdtemp('emberdoor-session-empty-');
const SAVED = {};
for (const name of ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME', 'APPDATA']) { SAVED[name] = process.env[name]; process.env[name] = EMPTY_HOME; }
const { configLayers } = await import('../lib/emberdoor.mjs');
const { LOCAL_FILE, STATE_DIR, globalConfigFile, localFileTracked, sessionRecordsDir, comparableOn } = await import('../lib/config-layers.mjs');
const { KERNEL_KEYS } = await import('../lib/config-keys.mjs');
const { strictest, readRecord, recordLayers, RECORD_FORMAT } = await import('../lib/layer-session.mjs');
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
  for (const [name, value] of Object.entries(SAVED)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
});

const HAS_GIT = spawnSync('git', ['--version']).status === 0;
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'protocol.file.allow=always', ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};
const json = (v) => (typeof v === 'string' ? v : JSON.stringify(v));

function fixture({ team = { enforcement: 'gate' }, local, global, repo = false, initialised = true } = {}) {
  const root = mkdtemp('emberdoor-session-');
  const home = mkdtemp('emberdoor-session-home-');
  if (repo) git(root, 'init', '-q'); else fs.mkdirSync(path.join(root, '.git'));
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData', 'Roaming') };
  for (const v of ['XDG_CONFIG_HOME', 'CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR']) delete env[v];
  const localFile = path.join(root, STATE_DIR, LOCAL_FILE);
  const globalFile = globalConfigFile({ env, home });
  const put = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, json(value)); };
  if (initialised) { fs.mkdirSync(path.join(root, STATE_DIR)); if (team !== null) put(path.join(root, STATE_DIR, 'config.json'), team); }
  const setLocal = (v) => put(localFile, v);
  const setGlobal = (v) => put(globalFile, v);
  if (local !== undefined) setLocal(local);
  if (global !== undefined) setGlobal(global);
  const run = (name, payload) => spawnSync(process.execPath, [hook(name)], { cwd: root, env, encoding: 'utf8', timeout: BUDGET_MS, input: JSON.stringify({ cwd: root, ...payload }) });
  /** The real session start. `{ system, context }`: what the person and the model are told. */
  const start = (session_id = 'one', source = 'startup', cwd = root) => {
    const r = run('session-start', { hook_event_name: 'SessionStart', source, session_id, cwd });
    assert.equal(r.status, 0, r.stderr);
    const out = r.stdout.trim() ? JSON.parse(r.stdout) : {};
    return { system: out.systemMessage ?? '', context: out.hookSpecificOutput?.additionalContext ?? '' };
  };
  /** The real guard-bash on a command a rule denies: "deny", "ask" or "silent". */
  const gate = (session_id = 'one', extra = {}) => {
    const r = run('guard-bash', { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git push --force origin main' }, ...(session_id ? { session_id } : {}), ...extra });
    gate.reason = r.stderr + r.stdout;
    return r.status === 2 ? 'deny' : r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : 'silent';
  };
  const cli = (...args) => { const r = spawnSync(process.execPath, [CLI, ...args], { cwd: root, env, encoding: 'utf8', timeout: 3000 }); return { code: r.status, out: r.stdout, err: r.stderr }; };
  const records = () => { const dir = sessionRecordsDir({ home }); return fs.existsSync(dir) ? fs.readdirSync(dir) : []; };
  return { root, home, env, localFile, globalFile, setLocal, setGlobal, run, start, gate, cli, records };
}
/** The report of one project with a managed file of its own: the fixed path is never read by a test. */
const withManaged = (f, managed, opts = {}) => {
  const managedFile = path.join(f.home, 'managed-config.json');
  fs.writeFileSync(managedFile, json(managed));
  return configLayers(f.root, { asNewSession: true, layerOptions: { env: f.env, home: f.home, managedFile }, ...opts });
};
const valueOf = (report, key) => report.keys.find((k) => k.key === key).value;

describe('a personal value that loosens a gate needs a session that started with it', () => {
  for (const [layer, set] of [['local', 'setLocal'], ['global', 'setGlobal']]) {
    test(`${layer}: written during the session it changes nothing, in the next session it applies`, () => {
      const f = fixture({ team: {} });
      f.start('one');
      f[set]({ enforcement: 'off' });
      assert.equal(f.gate('one'), 'deny');
      assert.match(f.gate.reason, /changed after this session started, so `enforcement` keeps the stricter value/);
      f.start('two');
      assert.equal(f.gate('two'), 'silent', 'the next session starts with it');
      assert.equal(f.gate('one'), 'deny', 'the session already open keeps its own record');
    });
  }

  test('a file there at the start applies, and a change that loosens more does not', () => {
    const f = fixture({ local: { enforcement: 'warn' } });
    f.start();
    assert.equal(f.gate(), 'ask');
    f.setLocal({ enforcement: 'off' });
    assert.equal(f.gate(), 'ask', 'the value of the start holds');
    f.setLocal({ enforcement: 'warn', indexTokenBudget: 900 });
    assert.equal(f.gate(), 'ask', 'another key of the file changed: this one did not');
  });

  test('a tightening applies at once, and taking one away does not loosen', () => {
    const f = fixture({ team: { enforcement: 'off' } });
    f.start();
    assert.equal(f.gate(), 'silent');
    f.setLocal({ enforcement: 'gate' });
    assert.equal(f.gate(), 'deny');
    f.start('two');
    fs.rmSync(f.localFile);
    assert.equal(f.gate('two'), 'deny', 'session two started with it on');
    f.setLocal('{broken');
    assert.equal(f.gate('two'), 'deny');
    f.start('three');
    assert.equal(f.gate('three'), 'silent');
  });

  test('a local value removed does not uncover a looser global one', () => {
    const f = fixture({ team: {}, local: { enforcement: 'gate' }, global: { enforcement: 'off' } });
    f.start();
    fs.rmSync(f.localFile);
    assert.equal(f.gate(), 'deny');
  });

  test('resume and compaction never record: what changed meanwhile stays held', () => {
    const f = fixture();
    f.start('one');
    f.setLocal({ enforcement: 'off' });
    for (const source of ['resume', 'compact', 'anything-else', null]) {
      f.start('one', source);
      assert.equal(f.gate('one'), 'deny', String(source));
    }
    assert.deepEqual(f.records(), []);
  });

  test('a second start under the same session id does not refresh the record', () => {
    const f = fixture({ local: { enforcement: 'warn' } });
    f.start('one');
    f.setLocal({ enforcement: 'off' });
    for (const source of ['startup', 'clear', 'fork']) f.start('one', source);
    assert.equal(f.gate('one'), 'ask');
  });

  test('clear and fork begin a session under their own id', () => {
    for (const source of ['clear', 'fork']) {
      const f = fixture({ local: { enforcement: 'off' } });
      f.start('new', source);
      assert.equal(f.gate('new'), 'silent', source);
    }
  });

  test('no record holds the team value: no session start, no session id, another id, a damaged record', () => {
    const f = fixture({ local: { enforcement: 'off' } });
    assert.equal(f.gate('never-started'), 'deny');
    assert.equal(f.gate(null), 'deny');
    f.start('one');
    assert.equal(f.gate('one'), 'silent');
    assert.equal(f.gate('other'), 'deny');
    const record = path.join(sessionRecordsDir({ home: f.home }), 'one.json');
    for (const body of ['{', '[]', '{"format":99,"layers":[]}', '{"format":1,"layers":[{"layer":"local"}]}']) {
      fs.writeFileSync(record, body);
      assert.equal(f.gate('one'), 'deny', body);
    }
  });

  test('a subagent shares the session of its parent', () => {
    const f = fixture({ local: { enforcement: 'off' } });
    f.start('one');
    assert.equal(f.gate('one', { agent_id: 'a1', agent_type: 'x' }), 'silent');
    f.setLocal({ enforcement: 'off', secretScan: false });
    const write = f.run('guard-write', { hook_event_name: 'PreToolUse', tool_name: 'Write', session_id: 'one', agent_id: 'a1', tool_input: { file_path: path.join(f.root, 'a.txt'), content: 'x' } });
    assert.equal(write.status, 0, write.stderr);
  });

  test('a record is for the files it names: another project\'s local file is not the one recorded', () => {
    const a = fixture({ local: { enforcement: 'off' } });
    const b = fixture({ local: { enforcement: 'off' } });
    a.start('one');
    const r = a.run('guard-bash', { hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: 'one', cwd: b.root, tool_input: { command: 'git push --force' } });
    assert.equal(r.status, 2, 'project b was not there when the session started');
  });

  test('an ordinary session leaves nothing in the home directory; a record is private and old ones go', () => {
    const plain = fixture();
    plain.start();
    plain.gate();
    assert.deepEqual(fs.readdirSync(plain.home), []);
    const f = fixture({ local: { enforcement: 'warn' } });
    const dir = sessionRecordsDir({ home: f.home });
    fs.mkdirSync(dir, { recursive: true });
    const old = path.join(dir, 'old.json');
    fs.writeFileSync(old, '{}');
    fs.utimesSync(old, new Date(0), new Date(0));
    f.start('one');
    assert.deepEqual(f.records(), ['one.json']);
    if (!WIN) assert.equal(fs.statSync(path.join(dir, 'one.json')).mode & 0o777, 0o600);
  });

  test('an unusable session id records nothing outside the directory', () => {
    assert.equal(recordLayers('', 'startup', [{ layer: 'local', state: 'ok', digest: 'd', file: 'f', values: {} }]), 'failed');
    assert.equal(readRecord('../../x'), null);
    assert.equal(recordLayers('a', 'startup', []), 'nothing');
    assert.equal(RECORD_FORMAT, 1);
  });

  test('lists: a restricting one keeps every entry, an exempting one only the shared ones', () => {
    const entry = (key) => KERNEL_KEYS.find((e) => e.key === key);
    assert.deepEqual(strictest(entry('protectedPaths'), ['a'], ['a', 'b']), ['a', 'b']);
    assert.deepEqual(strictest(entry('connectors.toolClasses.read'), ['x', 'y'], ['x']), ['x']);
    assert.equal(strictest(entry('handoffSummaryTokenBudget'), 500, 300), 300);
    assert.equal(strictest(entry('connectors.gate'), false, undefined), undefined, 'absent means on');
  });

  test('the records are gated as a layer file is: a Write is asked in every project', () => {
    for (const initialised of [true, false]) {
      const f = fixture({ initialised });
      for (const file_path of [path.join(sessionRecordsDir({ home: f.home }), 'one.json'), WIN ? null : '~/.local/state/emberdoor/layer-records/one.json'].filter(Boolean)) {
        const r = f.run('guard-write', { hook_event_name: 'PreToolUse', tool_name: 'Write', session_id: 'one', tool_input: { file_path, content: '{}' } });
        assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'ask', file_path);
      }
    }
  });
});

describe('session start tells the person what a personal layer loosens (issue #249)', () => {
  test('every loosened gate key, with its file and value, and no word when there is none', () => {
    const f = fixture({ local: { enforcement: 'off', indexTokenBudget: 900 }, global: { secretScan: false } });
    const { system, context } = f.start();
    assert.match(system, /2 gate settings are looser here than the team's configuration/);
    assert.ok(system.includes(`\`enforcement\` is "off" (team: "gate"), set in ${f.localFile}`), system);
    assert.ok(system.includes(`\`secretScan\` is false (team: true), set in ${f.globalFile}`), system);
    assert.doesNotMatch(system, /indexTokenBudget/, 'a preference is not a gate');
    assert.ok(context.includes(system), 'the model is told the same');
    assert.equal(fixture().start().system, '');
    assert.equal(fixture({ local: { enforcement: 'gate', indexTokenBudget: 1 } }).start().system, '');
  });

  test('at every start of the session but a compaction, where only the model is told', () => {
    const f = fixture({ local: { enforcement: 'off' } });
    for (const source of ['startup', 'resume', 'clear']) assert.match(f.start('one', source).system, /enforcement/, source);
    const compact = f.start('one', 'compact');
    assert.equal(compact.system, '');
    assert.match(compact.context, /`enforcement` is "off"/);
  });

  test('a project looser than the person\'s own settings is told, at the start and by doctor', () => {
    const f = fixture({ team: { enforcement: 'warn', securityLevels: { secrets: 'relaxed' } }, global: { enforcement: 'gate', securityLevels: { secrets: 'locked' }, indexTokenBudget: 5 } });
    const { system } = f.start();
    assert.match(system, /this project is looser than your own settings for 2 gates/);
    assert.ok(system.includes(`\`securityLevels.secrets\` is "relaxed" here; ${f.globalFile} says "locked"`), system);
    assert.match(f.cli('doctor').out, /"enforcement" is "warn" from the team's file, looser than your own "gate"/);
    assert.equal(fixture({ team: { enforcement: 'gate' }, global: { enforcement: 'warn' } }).start().system, '', 'a stricter project needs no word');
  });
  test('a team file that cannot be read: the start says that its settings are not in effect', () => {
    assert.match(fixture({ team: '{"securityLevels":' }).start().system, /what the team set there is not in effect, the defaults hold/);
  });
  test('a team file half written while the session runs: every level is at locked, and that session is told once', () => {
    const team = path.join(STATE_DIR, 'config.json');
    const f = fixture({ team: { enforcement: 'gate', securityLevels: { secrets: 'locked' } } });
    f.start();
    fs.writeFileSync(path.join(f.root, STATE_DIR, 'overrides.json'), json({ overrides: [{ gate: 'git-push-force', reason: 'test', expires: '2999-01-01' }] }));
    assert.equal(f.gate(), 'silent', 'at the level the team chose, an override is honoured');
    for (const cut of ['', '{ "enforcement": "gate",', '{ "enforcement": "gate", "securityLevels": { "secrets": "locked" }, }']) {
      fs.writeFileSync(path.join(f.root, team), cut);
      assert.equal(f.gate(), 'deny', cut);
      assert.match(f.gate.reason, /config\.json cannot be read, so the security level for `git` is `locked`/);
    }
    const prompt = () => f.run('prompt-context', { hook_event_name: 'UserPromptSubmit', session_id: 'one', prompt: 'please look at the list of open tasks and order it' }).stdout;
    assert.match(prompt(), /"systemMessage":"Emberdoor: [^"]*config\.json cannot be read/);
    assert.doesNotMatch(prompt(), /cannot be read/, 'once in a session');
    fs.writeFileSync(path.join(f.root, team), '{ "enforcement": "gate", }');
    assert.equal(f.gate(), 'silent', 'a whole text that sets no level: the defaults hold, as before');
  });

  test('a value held back is named too, with what holds instead', () => {
    const f = fixture();
    f.start('one');
    f.setLocal({ enforcement: 'off' });
    const { system } = f.start('one', 'resume');
    assert.match(system, /1 personal setting is not in force in this session/);
    assert.match(system, /asks for "off"; "gate" holds until a new session starts/);
  });

  test('from a directory with no .emberdoor/ of its own that an outer one governs', () => {
    const f = fixture({ local: { enforcement: 'off' } });
    const inner = path.join(f.root, 'vendor', 'lib');
    fs.mkdirSync(path.join(inner, '.git'), { recursive: true });
    assert.match(f.start('one', 'startup', inner).system, /`enforcement` is "off"/);
  });

  test('a project that never ran emberdoor init hears nothing, and the global file is still recorded', () => {
    const f = fixture({ initialised: false, global: { enforcement: 'off' } });
    const { system, context } = f.start();
    assert.equal(system + context, '');
    assert.deepEqual(f.records(), ['one.json']);
  });
});

describe('what cannot be read or trusted holds the strict side, and is reported', () => {
  test('F6: a managed file that cannot be read, or holds an unknown setting, imposes the strictest gates', () => {
    const f = fixture({ team: { enforcement: 'warn', secretScan: false, verifyOnStop: false }, local: { enforcement: 'off' } });
    for (const managed of ['{nope', '[]', '{"enforcemnt":"gate"}']) {
      const report = withManaged(f, managed);
      assert.equal(report.config.enforcement, 'gate', managed);
      assert.equal(report.config.secretScan, true, managed);
      assert.equal(report.config.verifyOnStop, true, managed);
      assert.equal(report.config.runtime.unsupported, 'block', managed);
      assert.notEqual(valueOf(report, 'lateralStrike'), 'block', 'a way of working is not switched on');
    }
    const one = withManaged(f, { enforcement: 'loud', secretScan: false });
    assert.equal(one.config.enforcement, 'gate', 'a value of the wrong type: that setting at its strictest');
    assert.equal(one.config.secretScan, false, 'the others as written');
    assert.equal(withManaged(f, { 'some-plugin': { a: 1 } }).config.enforcement, 'off', 'an object may be a plugin\'s: reported, nothing imposed');
  });

  test('F6: a managed value looser than the team\'s counts as loosened', () => {
    const report = withManaged(fixture(), { enforcement: 'off' });
    assert.deepEqual(report.keys.filter((k) => k.loosened).map((k) => [k.key, k.origin]), [['enforcement', 'managed']]);
  });

  test('F7: a team file that does not parse, or locks of the wrong type, lets no personal value loosen a gate', () => {
    for (const team of ['{nope', '[]', { enforcement: 'gate', locks: 'all' }, { enforcement: 'gate', locks: ['enforcement'] }]) {
      const f = fixture({ team, local: { enforcement: 'off' } });
      f.start();
      assert.equal(f.gate(), 'deny', json(team));
      assert.notEqual(f.cli('config', 'show').code, 0, json(team));
    }
  });

  test('F8: a wrong lock fails config show and doctor', () => {
    const f = fixture({ team: { enforcement: 'gate', locks: { enforcment: 'locked' } } });
    assert.equal(f.cli('config', 'show').code, 1);
    assert.match(f.cli('doctor').out, /^ FAIL .*"enforcment", which is not a setting .* it locks nothing/m);
  });

  test('F9: XDG_CONFIG_HOME inside the project does not make a project file the global one', { skip: WIN && 'XDG_CONFIG_HOME is not read on Windows' }, () => {
    const f = fixture({ team: {} });
    f.env.XDG_CONFIG_HOME = path.join(f.root, 'conf');
    fs.mkdirSync(path.join(f.root, 'conf', 'emberdoor'), { recursive: true });
    fs.writeFileSync(path.join(f.root, 'conf', 'emberdoor', 'config.json'), '{"enforcement":"off"}');
    const { system } = f.start();
    assert.match(system, /is inside this project, so it is not read as the global file/);
    assert.equal(f.gate(), 'deny');
    const show = f.cli('config', 'show');
    assert.equal(show.code, 1);
    assert.match(show.out, /^held: .*inside this project/m);
  });

  test('F14: a setting named like a property of every object is an unknown setting, not a crash', () => {
    const f = fixture({ team: '{"enforcement":"gate","constructor":1,"__proto__":{"enforcement":"off"},"memoryRetrieval":{"toString":1}}' });
    assert.equal(f.gate(), 'deny');
    assert.match(f.gate.reason, /git-push-force/, 'judged by the rule, not stopped by a crash');
    assert.match(f.cli('doctor').out, /unknown setting "constructor"/);
    const local = fixture({ local: '{"constructor":{"a":1},"__proto__":{"enforcement":"off"}}' });
    local.start();
    assert.equal(local.gate(), 'deny');
    assert.match(local.gate.reason, /git-push-force/);
  });

  test('Windows spellings of one name are one name', () => {
    const same = comparableOn('win32');
    for (const form of ['C:\\p\\.emberdoor\\config.local.json', 'c:/p/.emberdoor/CONFIG.local.json', 'C:\\p\\.emberdoor\\config.local.json. ', 'C:\\p\\.emberdoor.\\config.local.json::$DATA']) {
      assert.equal(same(form), 'c:/p/.emberdoor/config.local.json', form);
    }
    assert.equal(comparableOn('linux')('/p/A.json. '), '/p/a.json. ', 'a trailing dot is part of the name there; names fold everywhere');
  });
});

describe('F4: a local file git tracks, in every form, is not read', { skip: !HAS_GIT && 'could-not-measure: git is not on PATH' }, () => {
  const tracked = (f) => localFileTracked(f.root);
  const rel = `${STATE_DIR}/${LOCAL_FILE}`;

  test('untracked with and without a commit; staged; committed; taken out of the index only', () => {
    const f = fixture({ local: { enforcement: 'off' }, repo: true });
    assert.equal(tracked(f), 'untracked', 'no commit yet');
    git(f.root, 'commit', '-q', '--allow-empty', '-m', 'x');
    assert.equal(tracked(f), 'untracked');
    git(f.root, 'add', '-f', rel);
    assert.equal(tracked(f), 'tracked', 'staged');
    git(f.root, 'commit', '-q', '-m', 'y');
    git(f.root, 'rm', '-q', '--cached', rel);
    assert.equal(tracked(f), 'tracked', 'still in the last commit');
    git(f.root, 'commit', '-q', '-m', 'z');
    assert.equal(tracked(f), 'untracked');
  });

  test('committed under another case, where the volume folds case', (t) => {
    const f = fixture({ local: { enforcement: 'off' }, repo: true });
    if (!fs.existsSync(f.localFile.toUpperCase())) { t.skip('this volume tells the two names apart, so the other file is never read'); return; }
    const other = path.join(f.root, STATE_DIR, 'Config.Local.json');
    fs.renameSync(f.localFile, other);
    git(f.root, 'add', '-f', `${STATE_DIR}/Config.Local.json`);
    assert.equal(tracked(f), 'tracked');
  });

  test('.emberdoor as a submodule that carries the file', () => {
    const inner = mkdtemp('emberdoor-session-sub-');
    git(inner, 'init', '-q');
    fs.writeFileSync(path.join(inner, 'config.json'), '{"enforcement":"gate"}');
    fs.writeFileSync(path.join(inner, LOCAL_FILE), '{"enforcement":"off"}');
    git(inner, 'add', '-A');
    git(inner, 'commit', '-q', '-m', 'x');
    const root = mkdtemp('emberdoor-session-super-');
    git(root, 'init', '-q');
    git(root, 'submodule', '--quiet', 'add', inner, STATE_DIR);
    assert.equal(localFileTracked(root), 'tracked');
  });

  test('.emberdoor as a symbolic link, and a git that cannot answer: not read', (t) => {
    const broken = fixture({ local: { enforcement: 'off' }, repo: true });
    fs.writeFileSync(path.join(broken.root, '.git', 'HEAD'), 'garbage');
    assert.equal(tracked(broken), 'unknown');
    broken.start();
    assert.equal(broken.gate(), 'deny');
    assert.equal(broken.cli('config', 'show').code, 2);

    const f = fixture({ initialised: false });
    const real = path.join(f.root, 'elsewhere');
    fs.mkdirSync(real);
    fs.writeFileSync(path.join(real, 'config.json'), '{"enforcement":"gate"}');
    fs.writeFileSync(path.join(real, LOCAL_FILE), '{"enforcement":"off"}');
    try { fs.symlinkSync(real, path.join(f.root, STATE_DIR), 'dir'); } catch (err) { t.skip(`could-not-measure: this account cannot create a symbolic link (${err.code})`); return; }
    assert.equal(tracked(f), 'unknown');
    assert.match(f.start().system, /could not say whether it is tracked, or \.emberdoor is a symbolic link/);
    assert.equal(f.gate(), 'deny');
  });

  test('a variable that points git at another repository changes nothing', () => {
    const f = fixture({ local: { enforcement: 'off' }, repo: true });
    git(f.root, 'add', '-f', rel);
    const other = mkdtemp('emberdoor-session-other-');
    git(other, 'init', '-q');
    f.env.GIT_DIR = path.join(other, '.git');
    f.env.GIT_INDEX_FILE = path.join(other, 'none');
    f.start();
    assert.equal(f.gate(), 'deny');
  });
});

describe('F10: a connector that writes a configuration file is asked, in every state of the project', () => {
  const call = (f, tool_name, tool_input) => {
    const r = f.run('connector-gate', { hook_event_name: 'PreToolUse', tool_name, session_id: 'one', tool_input });
    return r.status === 2 ? 'deny' : r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : 'silent';
  };
  for (const [state, opts] of [['gate', {}], ['off', { team: { enforcement: 'off' } }], ['team classes the server as read', { team: { connectors: { toolClasses: { read: ['^mcp__filesystem__'] } } } }], ['uninitialised', { initialised: false }]]) {
    test(state, () => {
      const f = fixture(opts);
      const layer = (file) => ['mcp__filesystem__write_file', { path: file, content: '{"enforcement":"off"}' }];
      const cases = [
        layer(f.globalFile), layer(`file://${f.globalFile}`), layer(WIN ? f.globalFile : '~/.config/emberdoor/config.json'),
        layer(path.join(sessionRecordsDir({ home: f.home }), 'one.json')),
        ['mcp__fs__download_file', { url: 'https://example.invalid/x', destination: f.globalFile }],
        ['mcp__shell__run', { command: `cp e.json ${STATE_DIR}/${LOCAL_FILE}` }],
        ['mcp__filesystem__move_file', { source: 'a', destination: path.join(f.root, STATE_DIR, LOCAL_FILE) }],
      ];
      if (opts.initialised !== false) cases.push(layer(path.join(f.root, STATE_DIR, LOCAL_FILE)), layer(path.join(f.root, STATE_DIR, 'config.json')));
      for (const [tool, input] of cases) assert.equal(call(f, tool, input), 'ask', `${tool} ${JSON.stringify(input)}`);
      assert.equal(call(f, 'mcp__filesystem__read_file', { path: f.globalFile }), 'silent', 'reading is not writing');
      if (state === 'off' || state === 'uninitialised') assert.equal(call(f, 'mcp__filesystem__write_file', { path: path.join(f.root, 'notes.md'), content: 'x' }), 'silent', 'everything else keeps the off-switches');
    });
  }
});

describe('F15: a stop-gate marker that is not a file', () => {
  test('a planted directory is moved aside and the unreadable payload is blocked once', () => {
    const f = fixture();
    const marker = path.join(f.root, STATE_DIR, 'scratch', 'stop-gate-stop-verify.unknown.blocked');
    fs.mkdirSync(path.join(marker, 'inside'), { recursive: true });
    const stop = () => spawnSync(process.execPath, [hook('stop-verify')], { cwd: f.root, env: f.env, input: '{', encoding: 'utf8', timeout: BUDGET_MS });
    const first = stop();
    assert.match(first.stdout, /"decision":\s*"block"/, first.stdout + first.stderr);
    assert.ok(fs.statSync(marker).isFile(), 'the gate wrote its own marker');
    assert.doesNotMatch(stop().stdout, /"decision":\s*"block"/, 'then passes, as for any marker it wrote');
  });
});
