/**
 * A marketplace keeps the name it was added under, so plugin ids have to be written under the name
 * this computer really has (lib/marketplace.mjs): in `emberdoor profile`, in the installer, and in
 * the record that uninstall reads.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MARKETPLACE_ID as NOW, PRODUCT_NAMES } from '../lib/names.mjs';
import { marketplaceInUse, MarketplaceUnknown } from '../lib/marketplace.mjs';

const OLD = PRODUCT_NAMES.find((n) => n !== NOW);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const CORE = `${NOW}-core`;
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'marketplace-'))); dirs.push(d); return d; };
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const put = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : `${JSON.stringify(data, null, 2)}\n`);
};
const github = (repo) => ({ source: { source: 'github', repo } });
/** A copy of a marketplace on disk that lists `plugins`. */
const copy = (...plugins) => { const d = tmp(); put(path.join(d, '.claude-plugin', 'marketplace.json'), { plugins: plugins.map((name) => ({ name })) }); return d; };
const folder = (...plugins) => { const d = copy(...plugins); return { source: { source: 'directory', path: d }, installLocation: d }; };
/** A home whose registry is `known`: an object, a text, or nothing at all. */
function homeWith(known, installed) {
  const home = tmp();
  if (known !== undefined) put(path.join(home, '.claude', 'plugins', 'known_marketplaces.json'), known);
  if (installed !== undefined) put(path.join(home, '.claude', 'plugins', 'installed_plugins.json'), installed);
  return home;
}
const envOf = (home, more = {}) => {
  const { CLAUDECODE, CLAUDE_CONFIG_DIR, CLAUDE_CODE_PLUGIN_CACHE_DIR, CLAUDE_PROJECT_DIR, EMBERDOOR_PROJECT_DIR, ...rest } = process.env;
  return { ...rest, HOME: home, USERPROFILE: home, ...more };
};
function project(settings) {
  const dir = tmp();
  execFileSync('git', ['init', '-q'], { cwd: dir });
  if (settings) put(path.join(dir, '.claude', 'settings.json'), settings);
  return dir;
}
const settingsOf = (dir) => read(path.join(dir, '.claude', 'settings.json'));
const start = (args, cwd, env) => { const r = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' }); return { ...r, all: r.stdout + r.stderr }; };
const COMMANDS = [
  ['emberdoor profile', (dir, env) => start([path.join(HERE, '..', 'bin', 'emberdoor.mjs'), 'profile', 'startup-mvp'], dir, env)],
  ['the installer', (dir, env) => start([path.join(REPO, 'scripts', 'install.mjs'), '--target', dir, '--profile', 'startup-mvp'], dir, env)],
];
const ownIds = (settings) => Object.keys(settings.enabledPlugins).filter((k) => PRODUCT_NAMES.some((n) => k.startsWith(`${n}-`)));

for (const [name, apply] of COMMANDS) describe(`${name} and the name of the marketplace`, () => {
  test('registered under the former name: ids and marketplaces under both names, and the output gives the price', () => {
    const dir = project();
    const env = envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) }));
    const r = apply(dir, env);
    assert.equal(r.status, 0, r.all);
    const settings = settingsOf(dir);
    const under = (id) => ownIds(settings).filter((k) => k.endsWith(`@${id}`)).map((k) => k.split('@')[0]).sort();
    assert.ok(under(OLD).includes(CORE));
    assert.deepEqual(under(NOW), under(OLD));
    assert.equal(ownIds(settings).length, 2 * under(OLD).length);
    assert.deepEqual(settings.extraKnownMarketplaces, { [OLD]: github(`fedcal/${OLD}`), [NOW]: github(`fedcal/${NOW}`) });
    assert.match(r.stdout, new RegExp(`marketplace: +${OLD} \\(the name it is registered under`));
    assert.match(r.stdout, new RegExp(`written under both names, ${OLD} and ${NOW}`));
    assert.match(r.stdout, /the price: .*second marketplace.*failed install/);
    const before = settings;
    assert.equal(apply(dir, env).status, 0);
    assert.deepEqual(settingsOf(dir), before, 'a second run adds nothing');
  });
  test('the ids other people of the project use stay, and what is switched off stays off under every name', () => {
    const [ops, legal] = [`${NOW}-ops`, `${NOW}-legal`];
    // startup-mvp wants economics: switched off under one name, it is added under none.
    const economics = `${NOW}-economics`;
    for (const off of [`${economics}@${NOW}`, `${economics}@${OLD}`, `${OLD}-economics@${OLD}`]) {
      const dir = project({ enabledPlugins: { [`${CORE}@${NOW}`]: true, [`${legal}@${NOW}`]: true, [`${ops}@${NOW}`]: false, [off]: false } });
      const r = apply(dir, envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) })));
      assert.equal(r.status, 0, r.all);
      const { enabledPlugins } = settingsOf(dir);
      assert.deepEqual([`${CORE}@${NOW}`, `${CORE}@${OLD}`, `${legal}@${NOW}`, `${ops}@${NOW}`].map((k) => enabledPlugins[k]), [true, true, true, false]);
      const values = Object.entries(enabledPlugins).filter(([k]) => k.includes('-economics@')).map(([, on]) => on);
      assert.deepEqual(values, [false], off);
      assert.match(r.stdout, /left off, because this project.*economics/);
    }
  });
  test('switched off for this person only: the project still gets it, and the personal file is left as it is', () => {
    for (const plugin of [CORE, `${NOW}-economics`]) {
      const dir = project();
      const local = path.join(dir, '.claude', 'settings.local.json');
      put(local, { enabledPlugins: { [`${plugin}@${NOW}`]: false } });
      const before = fs.readFileSync(local, 'utf8');
      const r = apply(dir, envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) })));
      assert.equal(r.status, 0, r.all);
      const { enabledPlugins } = settingsOf(dir);
      assert.deepEqual([enabledPlugins[`${plugin}@${OLD}`], enabledPlugins[`${plugin}@${NOW}`]], [true, true]);
      assert.equal(fs.readFileSync(local, 'utf8'), before);
      assert.match(r.stdout, new RegExp(`switched off in your \\.claude/settings\\.local\\.json, but not under every id.*${plugin}`));
      assert.ok(r.stdout.includes(`"${plugin}@${OLD}": false`), 'the line that keeps it off under the other name');
      assert.ok(!r.stdout.includes(`"${plugin}@${NOW}": false`), 'that one is there already');
      assert.ok(!r.stdout.includes(`/plugin install ${plugin}@`), r.stdout);
      assert.equal(/where emberdoor-core is off, no gate runs/.test(r.stdout), plugin === CORE);
    }
  });
  test('switched off for this person under every name: nothing to add', () => {
    const dir = project();
    put(path.join(dir, '.claude', 'settings.local.json'), { enabledPlugins: { [`${NOW}-economics@${OLD}`]: false, [`${NOW}-economics@${NOW}`]: false } });
    const r = apply(dir, envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) })));
    assert.equal(r.status, 0, r.all);
    assert.match(r.stdout, /left off for you only.*economics/);
    assert.doesNotMatch(r.stdout, /": false/);
  });
  test('switched off for this person under the former name of the plugin: that id keeps nothing off, so the present one is named', () => {
    const dir = project();
    put(path.join(dir, '.claude', 'settings.local.json'), { enabledPlugins: { [`${OLD}-core@${OLD}`]: false } });
    const r = apply(dir, envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) })));
    assert.equal(r.status, 0, r.all);
    assert.doesNotMatch(r.stdout, /left off for you only/);
    for (const id of [`${CORE}@${OLD}`, `${CORE}@${NOW}`]) assert.ok(r.stdout.includes(`"${id}": false`), r.stdout);
  });
  test('off in the user settings: the project gets it, the output says so, and no personal file is written', () => {
    const [economics, dev, research] = ['economics', 'dev', 'research'].map((n) => `${NOW}-${n}`);
    const home = homeWith({ [NOW]: github(`fedcal/${NOW}`) });
    const user = path.join(home, '.claude', 'settings.json');
    put(user, { enabledPlugins: { [`${economics}@${NOW}`]: false, [`${dev}@${NOW}`]: false, [`${research}@${NOW}`]: true, 'x@y': false } });
    const before = fs.readFileSync(user, 'utf8');
    const dir = project();
    const local = path.join(dir, '.claude', 'settings.local.json');
    const r = apply(dir, envOf(home));
    assert.equal(r.status, 0, r.all);
    assert.equal(settingsOf(dir).enabledPlugins[`${economics}@${NOW}`], true);
    const [line] = r.stdout.split('\n').filter((l) => l.includes('off in your user settings'));
    assert.match(line, /on in this project/);
    assert.ok(line.includes(economics) && line.includes(dev) && !line.includes(research), line);
    assert.ok(r.stdout.includes(`"${economics}@${NOW}": false`));
    assert.equal(fs.readFileSync(user, 'utf8'), before);
    assert.equal(fs.existsSync(local), false);
    // Once the person has added a line, that plugin is off here and is no longer in the list.
    put(local, { enabledPlugins: { [`${economics}@${NOW}`]: false, [`${dev}@${NOW}`]: true } });
    const again = apply(dir, envOf(home));
    assert.match(again.stdout, /left off for you only.*economics/);
    assert.doesNotMatch(again.stdout, /off in your user settings/);
  });
  test('user settings that cannot be read: said, left alone, and the project is still set up', () => {
    const home = homeWith({ [NOW]: github(`fedcal/${NOW}`) });
    const user = path.join(home, '.claude', 'settings.json');
    put(user, '{ "enabledPlugins": {,} }');
    const dir = project();
    const r = apply(dir, envOf(home));
    assert.equal(r.status, 0, r.all);
    assert.match(r.stdout, /not known which plugins you have off.*settings\.json is not valid JSON/);
    assert.equal(fs.readFileSync(user, 'utf8'), '{ "enabledPlugins": {,} }');
    assert.equal(settingsOf(dir).enabledPlugins[`${CORE}@${NOW}`], true);
  });
  test('the present name taken by somebody else here: no id points at theirs', () => {
    const dir = project();
    const r = apply(dir, envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`), [NOW]: folder('forge') })));
    assert.equal(r.status, 0, r.all);
    assert.deepEqual(ownIds(settingsOf(dir)).filter((k) => !k.endsWith(`@${OLD}`)), []);
    assert.deepEqual(Object.keys(settingsOf(dir).extraKnownMarketplaces), [OLD]);
  });
  test('registered under the present name, or not at all: the present name', () => {
    for (const known of [{ [NOW]: github(`fedcal/${NOW}`) }, { other: github('a/b') }, undefined]) {
      const dir = project();
      const r = apply(dir, envOf(homeWith(known)));
      assert.equal(r.status, 0, r.all);
      assert.ok(settingsOf(dir).enabledPlugins[`${CORE}@${NOW}`]);
      assert.deepEqual(Object.keys(settingsOf(dir).extraKnownMarketplaces), [NOW]);
    }
  });
  test('a registry that cannot be read: exit 2, the file is named and nothing is written', () => {
    for (const known of ['{ nope', '[]']) {
      const dir = project();
      const r = apply(dir, envOf(homeWith(known)));
      assert.equal(r.status, 2, r.all);
      assert.match(r.stderr, /known_marketplaces\.json/);
      assert.match(r.stderr, /[Nn]othing was written/);
      assert.deepEqual(fs.readdirSync(dir), ['.git']);
    }
  });
  test('what the person has stays: marketplaces, plugins, permissions', () => {
    const mine = { [OLD]: { source: { source: 'github', repo: `fedcal/${OLD}`, ref: 'v0.3.4' } }, theirs: github('a/b') };
    const dir = project({ extraKnownMarketplaces: mine, enabledPlugins: { 'x@theirs': true, 'y@theirs': false }, permissions: { deny: ['Bash(rm:*)'] } });
    const r = apply(dir, envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) })));
    assert.equal(r.status, 0, r.all);
    const settings = settingsOf(dir);
    assert.deepEqual(settings.extraKnownMarketplaces, { ...mine, [NOW]: github(`fedcal/${NOW}`) });
    assert.deepEqual([settings.enabledPlugins['x@theirs'], settings.enabledPlugins['y@theirs']], [true, false]);
    assert.ok(settings.permissions.deny.includes('Bash(rm:*)'));
    assert.deepEqual(settings.permissions.allow ?? [], []);
  });
});

describe('emberdoor profile keeps entries of ours it did not write', () => {
  test('ids under the other marketplace name are not removed', () => {
    const dir = project({ enabledPlugins: { [`${CORE}@${NOW}`]: true, [`${OLD}-ops@${OLD}`]: false } });
    const r = COMMANDS[0][1](dir, envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) })));
    assert.equal(r.status, 0, r.all);
    const { enabledPlugins } = settingsOf(dir);
    assert.equal(enabledPlugins[`${CORE}@${NOW}`], true);
    assert.equal(enabledPlugins[`${OLD}-ops@${OLD}`], false);
  });
});

describe('a file of the project that is not a readable JSON object', () => {
  const INSTALL = path.join(REPO, 'scripts', 'install.mjs');
  const tree = (dir) => fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => !f.startsWith('.git')).sort();
  const STATE = `.${NOW}`;
  const LOCAL = path.join('.claude', 'settings.local.json');
  const files = [path.join('.claude', 'settings.json'), LOCAL, path.join(STATE, 'config.json'), '.mcp.json'];
  // Local mode writes no plugin id: for an unreadable settings.local.json see own-entries.test.mjs.
  for (const file of files) for (const mode of file === LOCAL ? ['marketplace'] : ['marketplace', 'local']) {
    test(`the installer in ${mode} mode stops before the first write: ${file}`, () => {
      for (const text of ['{ "permissions": { "deny": ["Bash(rm:*)"] }, "hooks": {}, }', '[]', 'null', '']) {
        const dir = project();
        put(path.join(dir, file), text);
        const before = tree(dir);
        const r = start([INSTALL, '--target', dir, '--mode', mode, '--profile', 'startup-mvp'], dir, envOf(homeWith()));
        assert.equal(r.status, 2, r.all);
        assert.ok(r.stderr.includes(path.join(dir, file)), r.stderr);
        assert.match(r.stderr, /Nothing was written/);
        assert.equal(fs.readFileSync(path.join(dir, file), 'utf8'), text);
        assert.deepEqual(tree(dir), before);
      }
    });
  }
  test('a folder where the file belongs stops the installer the same way', () => {
    for (const file of files) {
      const dir = project();
      fs.mkdirSync(path.join(dir, file), { recursive: true });
      const before = tree(dir);
      const r = start([INSTALL, '--target', dir], dir, envOf(homeWith()));
      assert.equal(r.status, 2, r.all);
      assert.ok(r.stderr.includes(path.join(dir, file)), r.stderr);
      assert.deepEqual(tree(dir), before);
    }
  });
  test('a file it may not read stops it too', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
    const dir = project({ mine: 1 });
    const file = path.join(dir, '.claude', 'settings.json');
    fs.chmodSync(file, 0o000);
    const r = start([INSTALL, '--target', dir], dir, envOf(homeWith()));
    fs.chmodSync(file, 0o644);
    assert.equal(r.status, 2, r.all);
    assert.deepEqual(read(file), { mine: 1 });
  });
  test('a byte order mark is not a mistake: the file is merged', () => {
    const dir = project('\uFEFF{ "mine": 1 }');
    assert.equal(start([INSTALL, '--target', dir], dir, envOf(homeWith())).status, 0);
    assert.equal(settingsOf(dir).mine, 1);
  });
  test('emberdoor profile stops for each file it would write or has to ask', () => {
    for (const file of files.slice(0, 3)) {
      const dir = project();
      put(path.join(dir, file), '{ "mine": 1, }');
      const before = tree(dir);
      const r = COMMANDS[0][1](dir, envOf(homeWith()));
      assert.equal(r.status, 1, r.all);
      assert.ok(r.stderr.includes(path.join(dir, file)), r.stderr);
      assert.equal(fs.readFileSync(path.join(dir, file), 'utf8'), '{ "mine": 1, }');
      assert.deepEqual(tree(dir), before);
    }
  });
});

describe('the installer', () => {
  const INSTALL = path.join(REPO, 'scripts', 'install.mjs');
  const uninstall = (dir, env) => {
    put(path.join(dir, `.${NOW}`, 'config.json'), { enforcement: 'off' });
    const r = start([path.join(HERE, '..', 'bin', 'emberdoor.mjs'), 'uninstall', '--apply'], dir, env);
    assert.equal(r.status, 0, r.all);
  };
  test('ids of a former plugin name are brought up to date and keep their marketplace; uninstall leaves what was there', () => {
    const theirs = { [`${CORE}@${NOW}`]: true, [`${NOW}-legal@${NOW}`]: true, [`${NOW}-ops@${NOW}`]: false };
    const dir = project({ enabledPlugins: { ...theirs, [`${OLD}-dev@${OLD}`]: true, [`${OLD}-pmo@${OLD}`]: false, [`${NOW}-pmo@${OLD}`]: true } });
    const env = envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) }));
    for (const _ of [1, 2]) assert.equal(start([INSTALL, '--target', dir, '--plugins', CORE], dir, env).status, 0);
    const kept = { ...theirs, [`${NOW}-dev@${OLD}`]: true, [`${NOW}-pmo@${OLD}`]: false };
    assert.deepEqual(settingsOf(dir).enabledPlugins, { ...kept, [`${CORE}@${OLD}`]: true });
    uninstall(dir, env);
    assert.deepEqual(settingsOf(dir).enabledPlugins, kept);
  });
  test('a plugin that is switched off is not printed as one to install, and uninstall keeps the switch', () => {
    const off = { [`${NOW}-dev@${NOW}`]: false };
    const dir = project({ enabledPlugins: off });
    const env = envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) }));
    const r = start([INSTALL, '--target', dir, '--plugins', `${CORE},${NOW}-dev`], dir, env);
    assert.equal(r.status, 0, r.all);
    assert.ok(!r.stdout.includes(`/plugin install ${NOW}-dev`), r.stdout);
    uninstall(dir, env);
    assert.deepEqual(settingsOf(dir).enabledPlugins, off);
  });
  test('uninstall follows an id that Claude Code renamed after the install, in the same marketplace only', () => {
    const dir = project();
    const env = envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) }));
    assert.equal(start([INSTALL, '--target', dir, '--plugins', CORE], dir, env).status, 0);
    const record = path.join(dir, `.${NOW}`, 'install-state.json');
    const state = read(record);
    state.merged.settings.enabledPlugins = [`${OLD}-core@${OLD}`];
    put(record, state);
    put(path.join(dir, '.claude', 'settings.json'), { enabledPlugins: { [`${CORE}@${OLD}`]: true, [`${CORE}@${NOW}`]: true, 'x@y': true } });
    uninstall(dir, env);
    assert.deepEqual(settingsOf(dir).enabledPlugins, { [`${CORE}@${NOW}`]: true, 'x@y': true });
  });
  test('prints commands that work: an update for a registered marketplace, an add for none', () => {
    const run = (known) => COMMANDS[1][1](project(), envOf(homeWith(known))).stdout;
    const old = run({ [OLD]: github(`fedcal/${OLD}`) });
    assert.ok(old.includes(`/plugin marketplace update ${OLD}\n`) && old.includes(`/plugin install ${CORE}@${OLD}\n`), old);
    assert.ok(!old.includes('/plugin marketplace add'), old);
    const none = run(undefined);
    assert.ok(none.includes(`/plugin marketplace add fedcal/${NOW}\n`) && none.includes(`/plugin install ${CORE}@${NOW}\n`), none);
  });
  test('local mode writes no plugin id, so an unreadable registry does not stop it', () => {
    const dir = project();
    const r = start([path.join(REPO, 'scripts', 'install.mjs'), '--target', dir, '--mode', 'local', '--plugins', CORE], dir, envOf(homeWith('{ nope')));
    assert.equal(r.status, 0, r.all);
  });
  test('uninstall removes what it added under the former name, and not a marketplace the person had', () => {
    const cli = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
    const theirs = { [NOW]: { source: { source: 'github', repo: `fedcal/${NOW}`, ref: 'main' } }, z: github('a/b') };
    const dir = project({ extraKnownMarketplaces: theirs, enabledPlugins: { 'x@z': true } });
    const env = envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) }));
    for (const _ of [1, 2]) assert.equal(start([path.join(REPO, 'scripts', 'install.mjs'), '--target', dir, '--plugins', CORE], dir, env).status, 0);
    assert.ok(settingsOf(dir).extraKnownMarketplaces[OLD]);
    put(path.join(dir, `.${NOW}`, 'config.json'), { enforcement: 'off' });
    const r = start([cli, 'uninstall', '--apply'], dir, env);
    assert.equal(r.status, 0, r.all);
    assert.deepEqual(settingsOf(dir).extraKnownMarketplaces, theirs);
    assert.deepEqual(settingsOf(dir).enabledPlugins, { 'x@z': true });
  });
});

describe('marketplaceInUse', () => {
  const at = (known, installed, more = {}) => { const home = homeWith(known, installed); return marketplaceInUse({ env: more, home, plugin: CORE }); };
  test('a folder or a fork is ours when its copy lists our core plugin, under any name', () => {
    assert.equal(at({ [OLD]: folder(CORE) }).id, OLD);
    const aged = at({ [OLD]: folder(`${OLD}-core`) });
    assert.deepEqual([aged.id, aged.stale], [OLD, true]);
    assert.deepEqual(aged.source, github(`fedcal/${NOW}`).source, 'a path of this computer is not shared');
  });
  test('somebody else\'s marketplace of the former name is not ours', () => {
    assert.deepEqual([at({ [OLD]: folder('forge') }).id, at({ [OLD]: folder('forge') }).registered], [NOW, false]);
  });
  test('it is not guessed: a copy that cannot be read, or the present name taken by another', () => {
    assert.throws(() => at({ [OLD]: { source: { source: 'directory', path: '/gone' }, installLocation: '/gone' } }), MarketplaceUnknown);
    assert.throws(() => at({ [OLD]: github('someone/fork') }), MarketplaceUnknown);
    assert.throws(() => at({ [NOW]: folder('forge') }), MarketplaceUnknown);
  });
  test('only what a project may share is copied from the registered source', () => {
    const extra = { headers: { Authorization: 'x' }, path: '/mine', autoUpdate: true };
    const source = (s) => at({ [OLD]: { source: { ...s, ...extra } } }).source;
    const repo = `fedcal/${OLD}`;
    assert.deepEqual(source({ source: 'github', repo, ref: 'v1' }), { source: 'github', repo, ref: 'v1' });
    assert.deepEqual(source({ source: 'github', repo, url: 'https://x:y@example.test/' }), { source: 'github', repo });
    const url = `https://github.com/${repo}.git`;
    assert.deepEqual(source({ source: 'git', url, ref: { a: 1 } }), { source: 'git', url });
  });
  test('a repository whose name only starts like ours is not ours by its address', () => {
    for (const repo of [`fedcal/${NOW}-x`, `evil/fedcal/${NOW}`]) assert.throws(() => at({ [NOW]: github(repo) }), MarketplaceUnknown, repo);
  });
  test('registered under both names: the one the installed plugins use', () => {
    const both = { [OLD]: github(`fedcal/${OLD}`), [NOW]: github(`fedcal/${NOW}`) };
    const using = (...keys) => ({ version: 2, plugins: Object.fromEntries(keys.map((k) => [k, []])) });
    assert.equal(at(both, using(`${CORE}@${OLD}`)).id, OLD);
    assert.equal(at(both, using(`${CORE}@${NOW}`)).id, NOW);
    assert.equal(at(both, using(`${CORE}@${NOW}`, `${CORE}@${OLD}`)).id, NOW);
    assert.equal(at(both).id, NOW);
    assert.throws(() => at(both, '{'), MarketplaceUnknown);
  });
  test('the folders Claude Code is told to use are the ones read', () => {
    const home = homeWith({ [OLD]: github(`fedcal/${OLD}`) });
    const claude = path.join(home, '.claude');
    assert.equal(marketplaceInUse({ env: { CLAUDE_CONFIG_DIR: claude }, home: tmp() }).id, OLD);
    assert.equal(marketplaceInUse({ env: { CLAUDE_CODE_PLUGIN_CACHE_DIR: path.join(claude, 'plugins') }, home: tmp() }).id, OLD);
  });
});

test('the setup skill writes no plugin id by hand', () => {
  const text = fs.readFileSync(path.join(HERE, '..', 'skills', `${NOW}-init`, 'SKILL.md'), 'utf8');
  assert.doesNotMatch(text, new RegExp(`@(?:${PRODUCT_NAMES.join('|')})\\b|"extraKnownMarketplaces"|"enabledPlugins"`));
  assert.match(text, /profile <name>/);
});
