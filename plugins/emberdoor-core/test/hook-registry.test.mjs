/**
 * The hook registry and `emberdoor hooks list` (ROADMAP M95).
 *
 * Every entry of every plugin's `hooks/hooks.json` must have a declaration in that plugin's
 * `data/hook-registry.json`. These tests fail when one is missing, when the command does not list
 * one, when a state is reported wrong, and when the table in the documentation differs from what
 * the registry generates. The CLI is spawned as a process, as a user runs it.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import {
  loadHookRegistry, registrationsOf, effectiveState, HOOK_CLASSES, FAILURE_POLICIES, HOOKS_LIST_FORMAT,
} from '../lib/hook-registry.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const PLUGINS = path.join(REPO, 'plugins');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');

const tmp = [];
after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });
const mkdtemp = (prefix) => {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  tmp.push(dir);
  return dir;
};
// A home with no settings file: no plugin is named, so every plugin counts as enabled.
const EMPTY_HOME = mkdtemp('emberdoor-hookreg-home-');

function project({ init = true, cfg } = {}) {
  const dir = mkdtemp('emberdoor-hookreg-');
  fs.mkdirSync(path.join(dir, '.git'));
  if (init) ensureDirs(dir);
  if (cfg) fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return dir;
}

function cli(args, { cwd, home = EMPTY_HOME } = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, AI_AGENT: SUPPORTED_AI_AGENT, EMBERDOOR_PROJECT_DIR: cwd };
  delete env.CLAUDE_PROJECT_DIR;
  return spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8' });
}

/** Every `{ plugin, event, matcher, script }` read straight from the hooks.json files on disk. */
function registrationsOnDisk() {
  const out = [];
  for (const plugin of fs.readdirSync(PLUGINS).sort()) {
    const file = path.join(PLUGINS, plugin, 'hooks', 'hooks.json');
    if (!fs.existsSync(file)) continue;
    for (const reg of registrationsOf(JSON.parse(fs.readFileSync(file, 'utf8')))) out.push({ plugin, ...reg });
  }
  return out;
}
const key = (r) => `${r.plugin} ${r.event} [${r.matcher}] ${r.script}`;

/** A throwaway plugins directory holding one plugin with the given hooks.json and registry. */
function fixturePlugins({ registry, hooks }) {
  const dir = mkdtemp('emberdoor-hookreg-plugins-');
  const root = path.join(dir, 'acme');
  fs.mkdirSync(path.join(root, '.claude-plugin'), { recursive: true });
  fs.mkdirSync(path.join(root, 'hooks'));
  fs.mkdirSync(path.join(root, 'data'));
  fs.writeFileSync(path.join(root, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'acme' }));
  fs.writeFileSync(path.join(root, 'hooks', 'hooks.json'), JSON.stringify(hooks));
  if (registry !== undefined) fs.writeFileSync(path.join(root, 'data', 'hook-registry.json'), typeof registry === 'string' ? registry : JSON.stringify(registry));
  return dir;
}
const HOOKS_ONE = { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/hooks/watch.mjs'], timeout: 5 }] }] } };
const DECL = { id: 'watch', class: 'record', summary: 'Watches.', keys: [], switches: [], failure: { crash: 'no-opinion', unreadableInput: 'no-opinion' } };

describe('hook registry: every registration is declared', () => {
  const onDisk = registrationsOnDisk();
  const loaded = loadHookRegistry({ pluginsDir: PLUGINS });

  test('four plugins register hooks, and no registration is missing from the registry', () => {
    assert.deepEqual([...new Set(onDisk.map((r) => r.plugin))], ['emberdoor-business', 'emberdoor-core', 'emberdoor-growth', 'emberdoor-office']);
    assert.deepEqual(loaded.unregistered.map(key), [], 'declare these in the plugin\'s data/hook-registry.json');
    assert.deepEqual(onDisk.map(key).sort(), loaded.registrations.map(key).sort());
  });

  test('no declaration is stale, malformed or unreadable', () => {
    assert.deepEqual({ stale: loaded.stale, invalid: loaded.invalid, unreadable: loaded.unreadable }, { stale: [], invalid: [], unreadable: [] });
  });

  test('every declaration carries an id, a class, a summary, its keys and a failure policy', () => {
    for (const r of loaded.registrations) {
      assert.match(r.id, /^[a-z][a-z0-9-]+$/);
      assert.ok(HOOK_CLASSES.includes(r.class), `${r.id}: class ${r.class}`);
      assert.ok(r.summary.length > 20, `${r.id}: summary`);
      assert.ok(FAILURE_POLICIES.includes(r.failure.crash) && FAILURE_POLICIES.includes(r.failure.unreadableInput), `${r.id}: failure`);
      for (const s of r.switches) assert.ok(r.keys.includes(s.key), `${r.id}: switch key ${s.key} is not in keys`);
    }
  });

  test('every key a declaration names is read by the script it describes', () => {
    for (const r of loaded.registrations) {
      const src = fs.readFileSync(path.join(PLUGINS, r.plugin, 'hooks', r.script), 'utf8')
        + (r.plugin === 'emberdoor-core' ? fs.readFileSync(path.join(PLUGINS, 'emberdoor-core', 'lib', 'emberdoor.mjs'), 'utf8') : '');
      for (const k of r.keys) {
        const leaf = k.split('.').pop();
        assert.ok(src.includes(leaf), `${r.plugin}/${r.script} declares "${k}" and never mentions "${leaf}"`);
      }
    }
  });
});

describe('hook registry: effective state', () => {
  const decl = { requiresInit: true, switches: [{ key: 'enforcement', off: ['off'] }, { key: 'connectors.gate', off: [false] }] };
  test('on, off with the key and value, and inactive before init', () => {
    assert.deepEqual(effectiveState(decl, { cfg: { enforcement: 'gate' }, initialised: true }), { state: 'on', reason: '' });
    assert.deepEqual(effectiveState(decl, { cfg: { enforcement: 'off' }, initialised: true }), { state: 'off', reason: 'enforcement is "off"' });
    assert.deepEqual(effectiveState(decl, { cfg: { enforcement: 'warn', connectors: { gate: false } }, initialised: true }), { state: 'off', reason: 'connectors.gate is false' });
    assert.equal(effectiveState(decl, { cfg: { enforcement: 'off' }, initialised: false }).state, 'inactive');
  });
});

describe('emberdoor hooks list', () => {
  const onDisk = registrationsOnDisk();

  test('--json lists every registration of every enabled hooks.json, with its state, and exits 0', () => {
    const r = cli(['hooks', 'list', '--json'], { cwd: project() });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.format, HOOKS_LIST_FORMAT);
    assert.deepEqual(out.registrations.map(key).sort(), onDisk.map(key).sort());
    assert.deepEqual([out.unregistered, out.stale, out.invalid, out.unreadable], [[], [], [], []]);
    for (const reg of out.registrations) {
      assert.ok(['on', 'off', 'inactive'].includes(reg.state), `${reg.id}: state ${reg.state}`);
      for (const field of ['id', 'class', 'event', 'failure', 'keys', 'switches', 'plugin', 'script']) assert.ok(field in reg, `${reg.id}: ${field}`);
    }
    const state = (id) => out.registrations.find((x) => x.id === id).state;
    assert.equal(state('guard-bash'), 'on');
    assert.equal(state('strike-check'), 'off', 'the strike check ships switched off');
  });

  test('the state follows the configuration: enforcement off, a gate flag, and a project that never ran init', () => {
    const off = JSON.parse(cli(['hooks', 'list', '--json'], { cwd: project({ cfg: { enforcement: 'off', business: { actionLedger: false } } }) }).stdout);
    const row = (out, id) => out.registrations.find((x) => x.id === id);
    assert.deepEqual([row(off, 'guard-write').state, row(off, 'guard-write').reason], ['off', 'enforcement is "off"']);
    assert.equal(row(off, 'session-start').state, 'on', 'a hook with no switch stays on');
    const flag = JSON.parse(cli(['hooks', 'list', '--json'], { cwd: project({ cfg: { connectors: { gate: false }, growth: { claimGuard: false } } }) }).stdout);
    assert.deepEqual([row(flag, 'connector-gate').reason, row(flag, 'guard-claims').reason], ['connectors.gate is false', 'growth.claimGuard is false']);
    assert.equal(row(flag, 'guard-bash').state, 'on');
    const fresh = JSON.parse(cli(['hooks', 'list', '--json'], { cwd: project({ init: false }) }).stdout);
    assert.equal(row(fresh, 'guard-bash').state, 'inactive');
    assert.equal(row(fresh, 'validate-contract').state, 'on', 'a hook that does not wait for init says so');
  });

  test('the text output names each hook that is not running and why', () => {
    const r = cli(['hooks', 'list'], { cwd: project({ cfg: { enforcement: 'off' } }) });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^\d+ hook registration\(s\), \d+ script\(s\)/);
    assert.match(r.stdout, /guard-bash: off, enforcement is "off"/);
  });

  test('a plugin that is not enabled is not listed', () => {
    const home = mkdtemp('emberdoor-hookreg-home-');
    fs.mkdirSync(path.join(home, '.claude'));
    fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-growth@emberdoor': false } }));
    const out = JSON.parse(cli(['hooks', 'list', '--json'], { cwd: project(), home }).stdout);
    assert.deepEqual([...new Set(out.registrations.map((x) => x.plugin))], ['emberdoor-core']);
  });

  test('a registration missing from the registry exits 1 and is named', () => {
    for (const registry of [undefined, { hooks: {} }]) {
      const dir = fixturePlugins({ hooks: HOOKS_ONE, registry });
      const r = cli(['hooks', 'list', '--plugins-dir', dir], { cwd: project() });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stdout, /NOT IN THE REGISTRY: acme registers watch\.mjs on PreToolUse \(Bash\)/);
      const json = JSON.parse(cli(['hooks', 'list', '--json', '--plugins-dir', dir], { cwd: project() }).stdout);
      assert.deepEqual(json.unregistered.map((u) => u.script), ['watch.mjs']);
    }
  });

  test('a stale or malformed declaration exits 1; a declared hook exits 0', () => {
    const ok = cli(['hooks', 'list', '--plugins-dir', fixturePlugins({ hooks: HOOKS_ONE, registry: { hooks: { 'watch.mjs': DECL } } })], { cwd: project() });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    const stale = cli(['hooks', 'list', '--plugins-dir', fixturePlugins({ hooks: HOOKS_ONE, registry: { hooks: { 'watch.mjs': DECL, 'gone.mjs': { ...DECL, id: 'gone' } } } })], { cwd: project() });
    assert.equal(stale.status, 1);
    assert.match(stale.stdout, /STALE: acme declares gone\.mjs/);
    const bad = cli(['hooks', 'list', '--plugins-dir', fixturePlugins({ hooks: HOOKS_ONE, registry: { hooks: { 'watch.mjs': { ...DECL, failure: { crash: 'maybe', unreadableInput: 'deny' } } } } })], { cwd: project() });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /INVALID: acme data\/hook-registry\.json, watch\.mjs: "failure" must be/);
  });

  test('a registry or hooks.json that cannot be parsed exits 2: could not look is not "nothing missing"', () => {
    const r = cli(['hooks', 'list', '--plugins-dir', fixturePlugins({ hooks: HOOKS_ONE, registry: '{ not json' })], { cwd: project() });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /could-not-measure: acme: hook-registry\.json is not valid JSON/);
  });

  test('anything but `list` is a usage error', () => {
    const r = cli(['hooks'], { cwd: project() });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /usage: emberdoor hooks list/);
  });
});

describe('hook registry: the documentation table is the generated one', () => {
  const GEN = path.join(REPO, 'site', 'scripts', 'gen-hook-registry.mjs');
  const loaded = loadHookRegistry({ pluginsDir: PLUGINS });

  test('gen-hook-registry --check finds concepts/gates.md up to date in both locales', () => {
    const r = spawnSync(process.execPath, [GEN, '--check'], { encoding: 'utf8', cwd: REPO });
    assert.equal(r.status, 0, `concepts/gates.md differs from the generated text; run node site/scripts/gen-hook-registry.mjs\n${r.stderr}`);
  });

  for (const lang of ['en', 'it']) {
    test(`concepts/gates.md (${lang}) has one generated row per registration`, () => {
      const page = fs.readFileSync(path.join(REPO, 'site', 'src', 'content', 'docs', lang, 'concepts', 'gates.md'), 'utf8');
      const block = /<!-- gen:hook-registry -->\n([\s\S]*?)\n<!-- \/gen:hook-registry -->/.exec(page);
      assert.ok(block, 'the gen:hook-registry block is missing');
      const rows = block[1].split('\n').slice(2);
      assert.equal(rows.length, loaded.registrations.length);
      loaded.registrations.forEach((reg, i) => {
        assert.ok(rows[i].startsWith(`| \`${reg.id}\` | \`${reg.plugin}\` | \`${reg.class}\` | \`${reg.event}\``), `row ${i + 1}: ${rows[i]}`);
        assert.ok(rows[i].endsWith(`| \`${reg.failure.crash}\` | \`${reg.failure.unreadableInput}\` |`), `row ${i + 1}: ${rows[i]}`);
      });
    });
  }
});
