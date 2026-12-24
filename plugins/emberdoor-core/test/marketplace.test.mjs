/**
 * A marketplace keeps the name it was added under, so plugin ids have to be written under the name
 * this computer really has (lib/marketplace.mjs): in `emberdoor profile`, in the installer, and in
 * the record that uninstall reads.
 */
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
  test('registered under the former name: ids and marketplace use it, and the output says so', () => {
    const dir = project();
    const r = apply(dir, envOf(homeWith({ [OLD]: github(`fedcal/${OLD}`) })));
    assert.equal(r.status, 0, r.all);
    const settings = settingsOf(dir);
    assert.ok(settings.enabledPlugins[`${CORE}@${OLD}`]);
    assert.deepEqual(ownIds(settings).filter((k) => !k.endsWith(`@${OLD}`)), []);
    assert.deepEqual(settings.extraKnownMarketplaces, { [OLD]: github(`fedcal/${OLD}`) });
    assert.match(r.stdout, new RegExp(`marketplace: +${OLD} \\(the name it is registered under`));
    assert.ok(!r.stdout.includes(`${CORE}@${NOW}`), r.stdout);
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
    assert.deepEqual(settings.extraKnownMarketplaces, mine);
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

describe('the installer', () => {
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
