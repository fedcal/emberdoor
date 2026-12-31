/**
 * Which plugins are enabled is read from the settings of Claude Code. A settings file that is not JSON
 * says nothing, so a command that needs the answer measured nothing: exit 2, with the name of the file.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { unreadSettings } from '../lib/plugins.mjs';
import { loadDescriptions } from '../lib/registers.mjs';

const CLI = fileURLToPath(new URL('../bin/emberdoor.mjs', import.meta.url));
const bases = [];
after(() => { for (const b of bases) fs.rmSync(b, { recursive: true, force: true }); });

const GOOD = JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-graph@emberdoor': true } });
const BROKEN = '{ "enabledPlugins": { "emberdoor-graph@emberdoor": false, }';
/** A project and a home; `files` are texts by name: `user`, `project` and `local` settings. */
function computer(files) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ember-settings-')));
  bases.push(base);
  const [home, root] = [path.join(base, 'home'), path.join(base, 'project')];
  for (const d of [path.join(home, '.claude'), path.join(root, '.claude'), path.join(root, '.git'), path.join(root, '.emberdoor', 'memory', 'facts')]) fs.mkdirSync(d, { recursive: true });
  const places = { user: path.join(home, '.claude', 'settings.json'), project: path.join(root, '.claude', 'settings.json'), local: path.join(root, '.claude', 'settings.local.json') };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(places[name], text);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR)_/.test(k)));
  const run = (...args) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', input: '', timeout: 60_000, env: { ...env, HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: root } });
    return { code: r.status, out: r.stdout + r.stderr, stdout: r.stdout };
  };
  return { home, root, run };
}

test('unreadSettings names each file that is there and is not JSON', () => {
  const names = (files) => unreadSettings(computer(files)).map((f) => f.name);
  assert.deepEqual(names({}), []);
  assert.deepEqual(names({ user: GOOD, project: '', local: `\uFEFF${GOOD}` }), [], 'an empty file names nothing, and a byte order mark is read');
  assert.deepEqual(names({ user: BROKEN, project: GOOD, local: '[' }), ['~/.claude/settings.json', '.claude/settings.local.json']);
});

for (const [text, said] of [['[]', 'is not an object'], ['null', 'is not an object'], ['"x"', 'is not an object'], ['{"enabledPlugins":"x"}', 'has an "enabledPlugins" that is no list of plugins'],
  ['{"enabledPlugins":null}', 'has an "enabledPlugins" that is no list of plugins'], ['{"enabledPlugins":[1]}', 'has an "enabledPlugins" that is no list of plugins']]) {
  test(`JSON of another shape says nothing about plugins either: ${text}`, () => {
    const c = computer({ project: text });
    assert.deepEqual(unreadSettings(c).map((f) => f.reason), [`.claude/settings.json ${said}`]);
    const r = c.run('departments');
    assert.equal(r.code, 2, r.out);
    assert.ok(r.out.includes(`.claude/settings.json ${said}`), r.out);
  });
}
test('both forms of the list are read, and an object without it', () => {
  for (const text of ['{}', '{"enabledPlugins":{}}', '{"enabledPlugins":["emberdoor-core@emberdoor"]}', GOOD]) assert.deepEqual(unreadSettings(computer({ project: text })), [], text);
});

const NEED_IT = [['models', 'audit'], ['models', 'audit', '--json'], ['tokens'], ['tokens', '--budget', '--enabled'], ['packs', 'list'], ['stacks', 'list'], ['departments'], ['register', 'list'], ['graph', 'status']];

describe('a command that needs the enabled plugins', () => {
  for (const [name, shown] of [['user', '~/.claude/settings.json'], ['project', '.claude/settings.json'], ['local', '.claude/settings.local.json']]) {
    const broken = computer({ user: GOOD, [name]: BROKEN });
    for (const args of NEED_IT) {
      test(`${args.join(' ')}: exit 2 with ${shown} when that file is broken`, () => {
        const r = broken.run(...args);
        assert.equal(r.code, 2, r.out);
        assert.ok(r.out.includes(`${shown} is not valid JSON`), r.out);
        if (args.includes('--json')) assert.doesNotThrow(() => JSON.parse(r.stdout));
      });
    }
    test(`doctor says it cannot tell, and names ${shown}`, () => {
      const r = broken.run('doctor');
      assert.match(r.out, / CNM .*enabled plugins: could-not-measure/);
      assert.ok(r.out.includes(`${shown} is not valid JSON`), r.out);
      assert.notEqual(r.code, 0);
    });
  }
  test('profile without a name lists the profiles, names the file and exits 2', () => {
    const r = computer({ project: BROKEN }).run('profile');
    assert.match(r.stdout, /Available profiles:/);
    assert.match(r.out, /\.claude\/settings\.json is not valid JSON/);
    assert.equal(r.code, 2, r.out);
    assert.equal(computer({ user: GOOD }).run('profile').code, 0);
  });
  test('decisions names the file when a register may be known to a plugin that is on', () => {
    for (const [text, named] of [[BROKEN, true], [GOOD, false]]) {
      const c = computer({ project: text });
      fs.mkdirSync(path.join(c.root, '.emberdoor', 'registers'), { recursive: true });
      const before = c.run('decisions');
      assert.doesNotMatch(before.out, /is not valid JSON/, 'with no such register the enabled plugins are not asked');
      fs.writeFileSync(path.join(c.root, '.emberdoor', 'registers', 'old-sign-offs.json'), '{}');
      const r = c.run('decisions');
      assert.equal(r.code, 2, r.out);
      assert.equal(r.out.includes('.claude/settings.json is not valid JSON'), named, r.out);
    }
  });
  test('the scripts of the plugins do not depend on what is enabled, so they have nothing to say', () => {
    const [broken, good] = [BROKEN, GOOD].map((text) => loadDescriptions({ root: computer({ project: text }).root }).agents);
    assert.ok(good.size > 0);
    assert.deepEqual(broken, good, 'the names of the agents are those of every plugin, on or off');
    const plugins = path.join(path.dirname(CLI), '..', '..');
    const files = fs.readdirSync(plugins).filter((p) => p !== 'emberdoor-core').flatMap((p) => ['lib', 'scripts', 'hooks']
      .map((d) => path.join(plugins, p, d)).filter((d) => fs.existsSync(d)).flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.mjs')).map((f) => path.join(d, f))));
    const calls = files.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.includes('loadDescriptions(')).map((l) => ({ f, l })));
    assert.ok(calls.length > 5);
    assert.deepEqual(calls.filter(({ l }) => !/enabled: null|\)\.agents|const \{ agents \} =/.test(l)), [], 'a call that uses more must name the settings file');
  });
  test('tokens does not say that no settings file names a plugin', () => {
    const { out } = computer({ project: BROKEN }).run('tokens');
    assert.doesNotMatch(out, /no settings file names an enabled plugin|upper bound|would add at most/);
    assert.match(out, /plugin surface \(always loaded\) {2}could not measure/);
  });
  test('with files that can be read, none of them says so', () => {
    const fine = computer({ user: GOOD });
    for (const args of NEED_IT) assert.doesNotMatch(fine.run(...args).out, /is not valid JSON/, args.join(' '));
  });
  test('--plugins-dir and --agents do not ask the user settings', () => {
    const c = computer({ user: BROKEN });
    const plugins = path.join(path.dirname(CLI), '..', '..');
    assert.doesNotMatch(c.run('packs', 'list', '--plugins-dir', plugins).out, /is not valid JSON/);
    assert.doesNotMatch(c.run('models', 'audit', '--agents', path.join(plugins, 'emberdoor-core', 'agents')).out, /is not valid JSON/);
  });
});
