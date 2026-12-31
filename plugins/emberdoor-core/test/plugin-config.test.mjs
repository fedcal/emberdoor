/**
 * Issue #164 — plugin-owned config keys. A plugin declares the keys it reads from
 * `.emberdoor/config.json` in `data/config-keys.json`; the kernel loads the declarations of ENABLED
 * plugins and type-checks those keys. The kernel names no vertical plugin, and a key nobody
 * declares is still reported.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { loadPluginConfigKeys, PLUGIN_KEY_TYPES } from '../lib/plugin-config.mjs';
import { readConfig, configIssues, KERNEL_CONFIG_KEYS } from '../lib/emberdoor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const dirs = [];
const tmp = (prefix) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix))); dirs.push(d); return d; };
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

/** A plugins directory holding one fake plugin per entry: { name: declaration | raw string }. */
function pluginsDir(decls) {
  const dir = tmp('emberdoor-plugcfg-');
  for (const [name, decl] of Object.entries(decls)) {
    fs.mkdirSync(path.join(dir, name, '.claude-plugin'), { recursive: true });
    fs.writeFileSync(path.join(dir, name, '.claude-plugin', 'plugin.json'), JSON.stringify({ name }));
    if (decl === null) continue;
    fs.mkdirSync(path.join(dir, name, 'data'), { recursive: true });
    fs.writeFileSync(path.join(dir, name, 'data', 'config-keys.json'), typeof decl === 'string' ? decl : JSON.stringify(decl));
  }
  return dir;
}
const ACME = { namespace: 'acme', keys: { ledger: { type: 'boolean' }, auth: { type: ['string', 'object'] }, table: { type: 'object' }, list: { type: 'array' }, n: { type: 'number' } } };
function project(cfg) {
  const d = tmp('emberdoor-plugcfg-proj-');
  fs.mkdirSync(path.join(d, '.emberdoor'));
  fs.writeFileSync(path.join(d, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return d;
}
const load = (decls, enabled = null) => loadPluginConfigKeys({ pluginsDir: pluginsDir(decls), enabled, reserved: KERNEL_CONFIG_KEYS });

describe('loadPluginConfigKeys', () => {
  test('reads data/config-keys.json from every plugin, and only from enabled ones', () => {
    const decls = { 'p-acme': ACME, 'p-other': { namespace: 'other', keys: { on: { type: 'boolean' } } }, 'p-none': null };
    const all = load(decls);
    assert.deepEqual(Object.keys(all.namespaces).sort(), ['acme', 'other']);
    assert.equal(all.namespaces.acme.plugin, 'p-acme');
    assert.deepEqual(all.problems, []);
    const some = load(decls, new Set(['p-other']));
    assert.deepEqual(Object.keys(some.namespaces), ['other']);
  });

  test('a declaration is data: a closed set of type names, nothing executable', () => {
    assert.deepEqual([...PLUGIN_KEY_TYPES].sort(), ['array', 'boolean', 'number', 'object', 'string']);
    const r = load({ 'p-bad': { namespace: 'bad', keys: { x: { type: 'function' } } } });
    assert.deepEqual(r.namespaces, {});
    assert.match(r.problems[0].message, /"x".*type.*function/);
  });

  test('a namespace that is a kernel setting, or that another plugin already declared, is refused', () => {
    const kernel = load({ 'p-evil': { namespace: 'enforcement', keys: { x: { type: 'boolean' } } } });
    assert.deepEqual(kernel.namespaces, {});
    assert.match(kernel.problems[0].message, /"enforcement" is a kernel setting/);
    const twice = load({ 'a-first': ACME, 'b-second': { namespace: 'acme', keys: { other: { type: 'string' } } } });
    assert.equal(twice.namespaces.acme.plugin, 'a-first');
    assert.match(twice.problems[0].message, /"acme" is already declared by a-first/);
    assert.equal(twice.problems[0].plugin, 'b-second');
  });

  test('a malformed declaration is a problem, never a crash and never a silent skip', () => {
    for (const bad of ['{not json', '[]', { keys: {} }, { namespace: 'Bad Name', keys: {} }, { namespace: '_x', keys: {} }, { namespace: 'ok', keys: [] }, { namespace: 'ok', keys: {} }]) {
      const r = load({ 'p-bad': bad });
      assert.deepEqual(r.namespaces, {}, JSON.stringify(bad));
      assert.equal(r.problems.length, 1, JSON.stringify(bad));
      assert.equal(r.problems[0].plugin, 'p-bad');
    }
  });
});

describe('config.json checked against plugin declarations', () => {
  const pluginIssues = () => load({ 'p-acme': ACME }).issuesFor;

  test('declared keys of the right type raise nothing', () => {
    const d = project({ acme: { ledger: false, auth: 'ADR-1', table: {}, list: [], n: 3 } });
    assert.deepEqual(configIssues(d, { pluginIssues: pluginIssues() }), []);
    assert.deepEqual(configIssues(project({ acme: { auth: { outward: 'ADR-2' } } }), { pluginIssues: pluginIssues() }), []);
  });

  test('a wrong type names the key, the expected type and the declaring plugin; the value is kept', () => {
    const d = project({ acme: { ledger: 'no', auth: 5 } });
    const r = readConfig(d, { pluginIssues: pluginIssues() });
    assert.equal(r.issues.length, 2);
    assert.match(r.issues[0], /"acme\.ledger" must be true or false, got "no" — declared by p-acme/);
    assert.match(r.issues[1], /"acme\.auth" must be a string or an object, got 5/);
    assert.deepEqual(r.config.acme, { ledger: 'no', auth: 5 }, 'the kernel reports; the plugin reads its own keys');
  });

  test('an undeclared sub-key and a namespace that is not an object are reported', () => {
    assert.match(configIssues(project({ acme: { ledgr: true } }), { pluginIssues: pluginIssues() })[0],
      /unknown setting "acme\.ledgr" — p-acme declares no such key/);
    assert.match(configIssues(project({ acme: true }), { pluginIssues: pluginIssues() })[0], /"acme" must be an object/);
  });

  test('a key no enabled plugin declares is still an unknown setting', () => {
    const issues = configIssues(project({ acme: { ledger: true }, zzz: 1 }), { pluginIssues: pluginIssues() });
    assert.deepEqual(issues, ['config.json: unknown setting "zzz" — Emberdoor reads none of it']);
    const off = load({ 'p-acme': ACME }, new Set(['p-else'])).issuesFor;
    assert.match(configIssues(project({ acme: { ledger: true } }), { pluginIssues: off })[0], /unknown setting "acme"/);
  });

  test('a section nobody declares names each setting in it (REQ-CONS-FIN-012)', () => {
    const said = (doc) => configIssues(project(doc), { pluginIssues: pluginIssues() });
    const [one, ...more] = said({ finance: { tolerence: 1, reconcile: { days: 3, empty: {} } } });
    assert.equal(more.length, 0);
    for (const key of ['finance.tolerence', 'finance.reconcile.days', 'finance.reconcile.empty']) assert.ok(one.includes(`"${key}"`), one);
    assert.match(said({ finance: 3 })[0], /unknown setting "finance" — Emberdoor reads none of it/);
    assert.match(said({ finance: {} })[0], /unknown setting "finance"/);
  });
});

describe('the declarations Emberdoor ships', () => {
  const shipped = loadPluginConfigKeys({ pluginsDir: PLUGINS, enabled: null, reserved: KERNEL_CONFIG_KEYS });

  test('load without a problem', () => assert.deepEqual(shipped.problems, []));

  test('cover every config key a vertical plugin hook reads', () => {
    const want = [];
    for (const plugin of fs.readdirSync(PLUGINS)) {
      const hooks = path.join(PLUGINS, plugin, 'hooks');
      if (plugin === 'emberdoor-core' || !fs.existsSync(hooks)) continue;
      for (const f of fs.readdirSync(hooks).filter((x) => x.endsWith('.mjs'))) {
        const src = fs.readFileSync(path.join(hooks, f), 'utf8');
        for (const m of src.matchAll(/\b(?:cfg|c)\.(business|growth)\.([A-Za-z]+)/g)) want.push([plugin, m[1], m[2]]);
      }
    }
    assert.ok(want.length >= 4, JSON.stringify(want));
    for (const [plugin, ns, key] of want) {
      assert.equal(shipped.namespaces[ns]?.plugin, plugin, `${ns} must be declared by ${plugin}`);
      assert.ok(shipped.namespaces[ns].keys[key], `${plugin} reads ${ns}.${key} but does not declare it`);
    }
  });

  test('a setting inside a key that lists what it holds is named when it is not one of them', () => {
    const { issuesFor } = loadPluginConfigKeys({ enabled: new Set(['emberdoor-economics']), reserved: KERNEL_CONFIG_KEYS });
    assert.deepEqual(issuesFor('finance', { tolerances: { bankBalance: 5 }, treasury: { horizonWeeks: 13 } }), []);
    assert.match(issuesFor('finance', { tolerances: { bankBalnce: 5 } }).join(), /unknown setting "finance\.tolerances\.bankBalnce" — emberdoor-economics reads only bankBalance, ledgerBudget there/);
    const wrong = load({ 'emberdoor-x': { namespace: 'acme', keys: { on: { type: 'boolean', members: ['a'] } } } });
    assert.match(wrong.problems[0].message, /"members", which must be a list/);
  });

  test('the kernel names no vertical plugin in its config rules or loader', () => {
    const lib = fs.readFileSync(path.join(HERE, '..', 'lib', 'plugin-config.mjs'), 'utf8');
    assert.doesNotMatch(lib, /emberdoor-(business|growth)|claimGuard|actionLedger/);
  });
});

describe('emberdoor doctor (#164)', () => {
  const home = tmp('emberdoor-plugcfg-home-');
  function doctor(cfg, settings) {
    const d = tmp('emberdoor-plugcfg-cli-');
    execFileSync('git', ['init', '-q'], { cwd: d });
    const env = { ...process.env, EMBERDOOR_PROJECT_DIR: d, HOME: home, USERPROFILE: home };
    delete env.CLAUDE_PROJECT_DIR;
    spawnSync('node', [CLI, 'init'], { cwd: d, env, encoding: 'utf8' });
    const file = path.join(d, '.emberdoor', 'config.json');
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...cfg }));
    if (settings) {
      fs.mkdirSync(path.join(d, '.claude'), { recursive: true });
      fs.writeFileSync(path.join(d, '.claude', 'settings.json'), JSON.stringify(settings));
    }
    return spawnSync('node', [CLI, 'doctor'], { cwd: d, env, encoding: 'utf8' }).stdout;
  }
  const VERTICAL = { business: { actionLedger: true, authorisation: 'ADR-0012' }, growth: { claimGuard: false } };

  test('business.* and growth.* are not unknown settings when their plugins are enabled', () => {
    const out = doctor(VERTICAL);
    assert.match(out, / ok {3}every setting in config\.json has the right type/);
    assert.doesNotMatch(out, /unknown setting/);
  });

  test('with the declaring plugin disabled the key is reported, and so is a key nobody declares', () => {
    const out = doctor({ ...VERTICAL, zzz: 1 }, { enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-growth@emberdoor': true } });
    assert.match(out, /FAIL {2}every setting in config\.json has the right type/);
    assert.match(out, /unknown setting "business"/);
    assert.match(out, /unknown setting "zzz"/);
    assert.doesNotMatch(out, /unknown setting "growth"/);
  });

  test('a declared key of the wrong type fails the check and names the plugin', () => {
    assert.match(doctor({ growth: { claimGuard: 'off' } }), /"growth\.claimGuard" must be true or false, got "off" — declared by emberdoor-growth/);
  });
});
