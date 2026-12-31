/**
 * Names the file system treats as the same are the same name for every rule (ROADMAP M95,
 * lib/fold-name.mjs), and the limits of the connector check ask instead of passing.
 *
 * Every case runs on every system. Where a volume tells two names apart the look-alike file is
 * simply never opened, and the test asserts that instead; nothing is skipped for the platform.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { foldName, plainLetters } from '../lib/fold-name.mjs';
import { comparableOn, globalConfigFile, localFileTracked, personalLayerHit, sessionRecordsDir } from '../lib/config-layers.mjs';
import { connectorLayerHit } from '../lib/connector-layer.mjs';
import { writesLayer } from '../lib/layer-command.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const made = [];
const mkdtemp = (p) => { const d = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), p)); made.push(d); return d; };
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

const LOCAL = 'config.local.json';
/** Other spellings of the local file: a letter with the same capital, a ligature, a capital, a mark that is left out. */
const SPELLINGS = [LOCAL.replace('s', '\u017f'), LOCAL.replace('fi', '\ufb01'), LOCAL.replace('s', 'S'), `${LOCAL.slice(0, 3)}\u200d${LOCAL.slice(3)}`];
const HAS_GIT = spawnSync('git', ['--version']).status === 0;
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.precomposeunicode=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
};

/** A project with the team at `gate`, its own home, the real session start and the real shell gate. */
function project({ local = null, name = LOCAL, team = '{"enforcement":"gate"}', repo = false } = {}) {
  const root = mkdtemp('emberdoor-names-');
  const home = mkdtemp('emberdoor-names-home-');
  const state = path.join(root, '.emberdoor');
  if (repo) git(root, 'init', '-q'); else fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(state);
  fs.writeFileSync(path.join(state, 'config.json'), team);
  if (local !== null) fs.writeFileSync(path.join(state, name), local);
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData', 'Roaming') };
  for (const v of ['XDG_CONFIG_HOME', 'CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR']) delete env[v];
  const hook = (file, payload) => spawnSync(process.execPath, [path.join(HERE, '..', 'hooks', file)], { cwd: root, env, encoding: 'utf8', input: JSON.stringify({ cwd: root, session_id: 'one', ...payload }) });
  const start = () => { const r = hook('session-start.mjs', { hook_event_name: 'SessionStart', source: 'startup' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() ? JSON.parse(r.stdout).systemMessage ?? '' : ''; };
  const push = () => hook('guard-bash.mjs', { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git push --force origin main' } }).status === 2 ? 'deny' : 'silent';
  return { root, home, state, start, push, file: path.join(state, name) };
}

describe('one comparison for names', () => {
  test('letters with one capital, ligatures, accents however composed, and marks that are left out', () => {
    for (const [a, b] of [['s', '\u017f'], ['k', '\u212a'], ['fi', '\ufb01'], ['ss', '\u00df'], ['st', '\ufb06'], ['\u00e9', 'e\u0301'], ['\u00e5', '\u212b'], ['\u03c3', '\u03c2'],
      ['\u1e9e', '\u00df'], ['\u01c6', '\u01c5'], ['a', 'a\u200d'], ['a', '\ufeffa'], ['A', 'a']]) assert.equal(foldName(a), foldName(b), `${escape(a)} ${escape(b)}`);
    for (const [a, b] of [['e', '\u00e9'], ['a', '\u0430'], ['.', '\u2024'], ['/', '\uff0f'], ['o', '0']]) assert.notEqual(foldName(a), foldName(b), `${escape(a)} ${escape(b)}`);
    for (const s of ['', 'Straße/Ångström', ...SPELLINGS]) assert.equal(foldName(foldName(s)), foldName(s), 'folding twice changes nothing');
  });

  test('a text keeps its quotes, operators and other letters', () => {
    assert.equal(plainLetters(`echo "però" > ${SPELLINGS[0]}; \u201cx\u201d`), `echo "però" > ${LOCAL}; \u201cx\u201d`);
  });

  test('every platform compares names the same way', () => {
    for (const platform of ['darwin', 'linux', 'win32']) for (const s of SPELLINGS) assert.equal(comparableOn(platform)(`/p/${s}`), `/p/${LOCAL}`, `${platform} ${escape(s)}`);
    assert.equal(comparableOn('linux')('/caf\u00e9/x'), comparableOn('linux')('/cafe\u0301/x'));
  });
});

describe('the gates know the file under each of its names', () => {
  test('a write by path, by shell, by an escape and by a connector', () => {
    const { root } = project();
    const records = sessionRecordsDir();
    for (const s of SPELLINGS) {
      const file = path.join(root, '.emberdoor', s);
      assert.equal(personalLayerHit(file)?.layer, 'local', escape(s));
      assert.equal(connectorLayerHit({ path: file }, { cwd: root })?.layer, 'local', escape(s));
      for (const scope of ['all', 'personal']) assert.equal(writesLayer(`cp e.json .emberdoor/${s}`, root, { scope }), true, `${scope} ${escape(s)}`);
      assert.equal(writesLayer(`cd .emberdoor && tee "${s}" < ../e.json`, root), true, escape(s));
      assert.equal(writesLayer(`cat .emberdoor/${s}`, root), false, 'reading it is not writing');
    }
    for (const s of SPELLINGS) {
      const [mark] = /[^\0-\x7f]/.exec(s) ?? ['l'];
      const forms = [`{${s},x}`, `{x,${s}}`, s.replace(mark, `\\${mark}`), s.replace('.', '\\.'), s.replace(/^c/, '?'), s.replace(/n$/, '*'), `[c]${s.slice(1)}`, s.replace(mark, `{${mark},q}`), s.replace(mark, `"${mark}"`)];
      for (const form of forms) for (const c of [`cp e.json .emberdoor/${form}`, `tee .emberdoor/${form} < e.json`, `v=.emberdoor/${form}; cp e.json $v`]) assert.equal(writesLayer(c, root), true, `${escape(form)} in ${c.slice(0, 3)}`);
    }
    // Inside a longer word or a program's text, where no path is compared on its own.
    for (const c of [`cd .emberdoor; (cd /tmp); python3 -c "open('${SPELLINGS[0]}','w')"`, `cd .emberdoor; (cd /tmp); python3 -c "open('${SPELLINGS[1]}','w')"`, `tar -cf.foun\u200ddry/${LOCAL} a`]) assert.equal(writesLayer(c, root), true, escape(c));
    for (const code of ['\\u017f', '\\xc5\\xbf', '\\305\\277']) assert.equal(writesLayer(`cp e.json .emberdoor/config.local.j$'${code}'on`, root), true, code);
    const global = globalConfigFile().replace(/s(?=on$)/, '\u017f');
    assert.equal(personalLayerHit(global)?.layer, 'global');
    assert.equal(writesLayer(`cp e.json "${global}"`, root), true);
    assert.equal(personalLayerHit(path.join(records.replace(/s$/, '\u017f'), 'one.json'))?.layer, 'record');
  });

  test('ordinary names with accents pass', () => {
    const { root } = project();
    for (const c of ['cp a.txt "docs/perché.md"', 'echo "città" > note.txt', 'cat .emberdoor/config.json; echo "così"']) assert.equal(writesLayer(c, root), false, c);
  });
});

describe('a local file that came with the repository is not read, whatever its name', { skip: !HAS_GIT && 'could-not-measure: git is not on PATH' }, () => {
  for (const s of [LOCAL, ...SPELLINGS]) {
    test(`tracked as ${escape(s)}`, () => {
      const f = project({ local: '{"enforcement":"off"}', name: s, repo: true });
      git(f.root, 'add', '-f', '-A');
      git(f.root, 'commit', '-q', '-m', 'x');
      assert.equal(localFileTracked(f.root), 'tracked');
      f.start();
      assert.equal(f.push(), 'deny');
    });

    test(`not tracked, as ${escape(s)}: only the exact name is read`, () => {
      const f = project({ local: '{"enforcement":"off"}', name: s, repo: true });
      const opens = fs.existsSync(path.join(f.state, LOCAL));
      const said = f.start();
      assert.equal(f.push(), s === LOCAL ? 'silent' : 'deny');
      if (s !== LOCAL && opens) assert.match(said, /has another name that this file system treats as the same/);
    });
  }

  test('a tracked file that is the same file on disk, under an unrelated name', (t) => {
    const f = project({ local: '{"enforcement":"off"}', name: 'notes.json', repo: true });
    git(f.root, 'add', '-f', '-A');
    git(f.root, 'commit', '-q', '-m', 'x');
    try { fs.linkSync(f.file, path.join(f.state, LOCAL)); } catch (err) { t.skip(`could-not-measure: this volume makes no hard link (${err.code})`); return; }
    assert.equal(localFileTracked(f.root), 'tracked');
  });

  test('other tracked files beside it, and the same name in another folder, are not it', () => {
    const f = project({ local: '{"enforcement":"off"}', repo: true });
    fs.mkdirSync(path.join(f.root, 'example'));
    fs.writeFileSync(path.join(f.root, 'example', LOCAL), '{}');
    git(f.root, 'add', '-f', '.emberdoor/config.json', 'example');
    git(f.root, 'commit', '-q', '-m', 'x');
    assert.equal(localFileTracked(f.root), 'untracked');
  });
});

describe('a connector call is read to the end or a person is asked', () => {
  const { root } = project();
  const target = path.join(root, '.emberdoor', LOCAL);
  const hit = (input) => connectorLayerHit(input, { cwd: root, governing: [root] });
  const nested = (depth, value) => { let v = value; for (let i = 0; i < depth; i += 1) v = { inner: v }; return v; };

  test('a layer after many arguments, deep inside, in a long command or a long path', () => {
    assert.ok(hit({ paths: [...Array.from({ length: 500 }, (_, i) => `/tmp/${i}`), target] }));
    assert.ok(hit(nested(12, { path: target })));
    assert.ok(hit({ command: `cp e.json .emberdoor/${LOCAL} #${'x'.repeat(5000)}` }));
    assert.ok(hit({ path: `${'x/../'.repeat(1500)}.emberdoor/${LOCAL}` }));
    assert.ok(hit({ path: `x\n/../.emberdoor/${LOCAL}` }));
  });

  test('past each limit the answer is a question', () => {
    for (const input of [{ paths: Array.from({ length: 2001 }, (_, i) => `/tmp/${i}`) }, nested(40, { path: '/tmp/a' }), { commands: Array.from({ length: 101 }, () => 'ls') }, { command: `ls ${'a '.repeat(50_001)}` }]) {
      assert.match(hit(input)?.file ?? 'silent', /more paths or commands than the gate checks/);
    }
  });

  test('a large ordinary call passes', () => {
    assert.equal(hit({ path: path.join(root, 'notes.md'), content: 'see https://example.invalid/a\n'.repeat(20_000) }), null);
    assert.equal(hit({ rows: Array.from({ length: 5000 }, (_, i) => ({ id: i, name: `row ${i}` })) }), null);
  });
});

describe('what a person is told about a personal file', () => {
  test('a byte order mark is not a broken file', () => {
    const f = project({ local: '\ufeff{"enforcement":"off"}' });
    f.start();
    assert.equal(f.push(), 'silent');
  });

  test('a broken file has no effect, and the notice says that', () => {
    const f = project({ local: '{broken', team: '{"enforcement":"off"}' });
    const said = f.start();
    assert.match(said, /it has no effect/);
    assert.doesNotMatch(said, /stricter value holds/);
    assert.equal(f.push(), 'silent');
  });

  test('a refused value is named: locked, of the wrong type, or under a misspelled key', () => {
    const locked = project({ local: '{"enforcement":"off"}', team: '{"enforcement":"gate","locks":{"enforcement":true}}' });
    assert.match(locked.start(), /`enforcement`: .*asks for "off" \(locked by the team file\)/);
    assert.match(project({ local: '{"enforcement":7}' }).start(), /personal setting does not apply[^]*enforcement/);
    assert.match(project({ local: '{"Enforcement":"off"}' }).start(), /`Enforcement` in .* is not a setting: the name is `enforcement`/);
  });
});
