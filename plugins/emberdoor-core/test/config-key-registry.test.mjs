/**
 * The key registry against the code and against the documentation (ROADMAP M95).
 *
 *  - Code: every configuration key a plugin's code reads is in the registry. The plugin sources
 *    are searched for reads of the configuration object; a key that is neither a kernel key nor
 *    declared in the reading plugin's data/config-keys.json fails, with the file and the line.
 *  - Documentation: site/scripts/check-config-keys.mjs exits 0 on the repository, 1 when a page
 *    documents a key the registry does not hold or leaves a registry key out, 2 when a page
 *    cannot be read; the docs workflow runs it.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { KERNEL_KEYS, LOCKS_KEY, pluginKeyEntries } from '../lib/config-keys.mjs';
import { loadPluginConfigKeys } from '../lib/plugin-config.mjs';
import { KERNEL_CONFIG_KEYS } from '../lib/emberdoor.mjs';
import { configReads } from './fixtures/config-reads.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const PLUGINS = path.join(REPO, 'plugins');
const CHECK = path.join(REPO, 'site', 'scripts', 'check-config-keys.mjs');
const TMP = fs.realpathSync.native(os.tmpdir());
const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

const owned = loadPluginConfigKeys({ pluginsDir: PLUGINS, enabled: null, reserved: KERNEL_CONFIG_KEYS });
const declarations = Object.entries(owned.namespaces).map(([namespace, d]) => ({ namespace, plugin: d.plugin, keys: d.keys }));
const REGISTRY = [...KERNEL_KEYS.map((e) => e.key), LOCKS_KEY, ...pluginKeyEntries(declarations).map((e) => e.key)];
const inRegistry = (key) => REGISTRY.includes(key) || REGISTRY.some((r) => r.startsWith(`${key}.`));

/** Source files of a plugin that run in a session or in the CLI: never its tests or its data. */
function sources(plugin) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['test', 'node_modules', 'data', 'skills', 'agents', 'references'].includes(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.mjs')) out.push(full);
    }
  };
  walk(path.join(PLUGINS, plugin));
  return out;
}

// What a read of the configuration looks like in this codebase: a member chain on a variable
// that holds it (`cfg`, `gateCfg`, `policy.cfg`, …) or directly on the reader's result.
const HOLDER = String.raw`(?:\b(?:cfg|gateCfg|currentCfg|teamCfg)\b|\b(?:policy|out|report)\.(?:cfg|config)\b|\b(?:config|teamConfig)\([^()]*\))`;
const CHAIN = new RegExp(String.raw`${HOLDER}((?:\??\.[A-Za-z_][A-Za-z0-9_]*)+)`, 'g');
// Members of an object or an array, not configuration keys.
const NOT_A_KEY = new Set(['length', 'map', 'filter', 'some', 'every', 'includes', 'find', 'forEach', 'join', 'slice', 'keys', 'toString', 'hasOwnProperty', 'push', 'concat', 'flatMap', 'reduce', 'sort', 'indexOf', 'startsWith', 'endsWith', 'test', 'trim', 'split', 'match', 'replace', 'entries', 'values']);

// Four kernel files name a Claude Code settings or .mcp.json object `cfg`. Those two members are
// Claude Code's keys, not Emberdoor's; anything else read from `cfg` there is still checked.
const CLAUDE_CODE_OBJECTS = {
  // `cfg` here is what financeConfig() answers, `{ value, error }`: the keys under it are checked as the plugin's own.
  'plugins/emberdoor-economics/scripts/cash-forecast.mjs': ['error', 'value'],
  'plugins/emberdoor-economics/scripts/cash-forecast-check.mjs': ['error', 'value'],
  'plugins/emberdoor-core/lib/coexistence.mjs': ['hooks', 'mcpServers'],
  'plugins/emberdoor-core/lib/install-record.mjs': ['mcpServers'],
  'plugins/emberdoor-core/lib/integrity.mjs': ['hooks'],
  'plugins/emberdoor-core/lib/mcp-probe.mjs': ['mcpServers'],
};
const relOf = (file) => path.relative(REPO, file).split(path.sep).join('/');

function readsIn(file) {
  const text = fs.readFileSync(file, 'utf8');
  const found = [];
  text.split('\n').forEach((line, i) => {
    if (/^\s*(\*|\/\/)/.test(line)) return; // a comment line
    for (const m of line.matchAll(CHAIN)) {
      const parts = m[1].split(/\??\./).filter(Boolean);
      const cut = parts.findIndex((p) => NOT_A_KEY.has(p));
      const key = (cut === -1 ? parts : parts.slice(0, cut));
      if (key.length) found.push({ line: i + 1, parts: key });
    }
  });
  return found;
}

describe('key registry: every configuration key plugin code reads', () => {
  const plugins = fs.readdirSync(PLUGINS, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);

  test('the search finds the reads it is meant to find', () => {
    const core = sources('emberdoor-core').flatMap((f) => readsIn(f).map((r) => r.parts.join('.')));
    for (const key of ['enforcement', 'secretScan', 'protectedPaths', 'connectors.gate', 'memoryRetrieval.maxFacts', 'lateralStrike']) {
      assert.ok(core.some((k) => k === key || k.startsWith(`${key}.`)), `no read of ${key} was found in emberdoor-core: the search is blind`);
    }
    assert.ok(core.length >= 30, `only ${core.length} reads found`);
  });

  test('a key read through the configuration object is in the registry', () => {
    const missing = [];
    for (const plugin of plugins) {
      for (const file of sources(plugin)) {
        for (const read of readsIn(file)) {
          // The longest prefix of the chain that could be a key: `cfg.connectors.toolClasses.read.length` reads `connectors.toolClasses.read`.
          const top = read.parts[0];
          const dotted = [read.parts.join('.'), read.parts.slice(0, 3).join('.'), read.parts.slice(0, 2).join('.'), top];
          if (top.startsWith('_')) continue;
          if ((CLAUDE_CODE_OBJECTS[relOf(file)] || []).includes(top)) continue;
          if (!dotted.some(inRegistry)) missing.push(`${relOf(file)}:${read.line} reads "${read.parts.join('.')}"`);
          else if (read.parts.length > 1 && !inRegistry(top + '.' + read.parts[1]) && KERNEL_KEYS.some((e) => e.key.startsWith(`${top}.`)) && !KERNEL_KEYS.some((e) => e.key === top)) {
            missing.push(`${relOf(file)}:${read.line} reads "${read.parts.slice(0, 2).join('.')}", which is not a key under "${top}"`);
          }
        }
      }
    }
    assert.deepEqual(missing, [], 'configuration keys read by code and missing from the registry');
  });

  test('a plugin reads no key of its own namespace that it does not declare', () => {
    const missing = [];
    for (const decl of declarations) {
      const reads = new RegExp(String.raw`[A-Za-z_)\]]\??\.${decl.namespace}\??\.([A-Za-z_][A-Za-z0-9_]*)`, 'g');
      for (const file of sources(decl.plugin)) {
        fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
          if (/^\s*(\*|\/\/)/.test(line)) return;
          for (const m of line.matchAll(reads)) {
            if (!Object.hasOwn(decl.keys, m[1]) && !NOT_A_KEY.has(m[1])) missing.push(`${relOf(file)}:${i + 1} reads "${decl.namespace}.${m[1]}"`);
          }
        });
      }
    }
    assert.deepEqual(missing, []);
  });

  /** The reads of one plugin file that no registry entry explains, and a parse the search cannot follow. */
  const unexplained = (source, name) => {
    const { blind, reads } = configReads(source);
    if (blind) return [`${name} parses .emberdoor/config.json and the search sees no key it reads`];
    return reads.filter(({ parts }) => {
      const cut = parts.findIndex((x) => NOT_A_KEY.has(x));
      const key = cut === -1 ? parts : parts.slice(0, cut);
      return key.length && ![1, 2, 3].some((n) => n <= key.length && REGISTRY.includes(key.slice(0, n).join('.'))) && !inRegistry(key.join('.'));
    }).map(({ line, parts }) => `${name}:${line} reads "${parts.join('.')}"`);
  };

  // These read the file through a helper of their plugin that answers `{ value, error }`, with names (`read`,
  // `value`, `rows`) that the search then follows into other files' contents. Their keys are held by the test
  // above, on reads of the plugin's own namespace, and by the one below, on what each declared key says.
  const THROUGH_A_RESULT = [
    'emberdoor-dev/scripts/node-typescript/tsconfig.mjs', 'emberdoor-economics/lib/cash-files.mjs', 'emberdoor-economics/scripts/cash-forecast.mjs',
    'emberdoor-games/scripts/check-assets.mjs', 'emberdoor-marketing/lib/report.mjs', 'emberdoor-sales/lib/report.mjs',
    'emberdoor-sales/scripts/check-catalogue.mjs', 'emberdoor-sales/scripts/check-price-floor.mjs',
    'emberdoor-security/scripts/check-incident.mjs', 'emberdoor-support/scripts/experience-metrics.mjs',
    'emberdoor-dev/scripts/check-residency.mjs', 'emberdoor-ops/scripts/check-cutover.mjs',
  ].map((f) => `plugins/${f}`);

  test('a plugin that parses the configuration itself reads only registered keys, whatever it names the value (#251)', () => {
    const own = plugins.filter((p) => p !== 'emberdoor-core').flatMap(sources).filter((f) => configReads(fs.readFileSync(f, 'utf8')).parses);
    const names = own.map(relOf);
    for (const known of ['plugins/emberdoor-growth/hooks/guard-claims.mjs', 'plugins/emberdoor-business/hooks/action-ledger.mjs', 'plugins/emberdoor-business/scripts/fleet-lint.mjs']) assert.ok(names.includes(known), `${known} is not among the files that parse the configuration: the search is blind`);
    assert.deepEqual(THROUGH_A_RESULT.filter((f) => !names.includes(f)), [], 'no longer parses the file: take it off the list');
    assert.deepEqual(own.filter((f) => !THROUGH_A_RESULT.includes(relOf(f))).flatMap((f) => unexplained(fs.readFileSync(f, 'utf8'), relOf(f))), []);
    const seen = own.flatMap((f) => configReads(fs.readFileSync(f, 'utf8')).reads.map((r) => r.parts.join('.')));
    for (const key of ['enforcement', 'growth.claimGuard', 'business.actionLedger', 'business.actionClasses', 'business.authorisation', 'business.fleetLint', 'connectors']) assert.ok(seen.includes(key), `no read of ${key} was found`);
  });

  const FILE = "path.join(root, '.emberdoor', 'config.json')";
  const UNDECLARED = {
    'a variable of another name': `const settings = JSON.parse(fs.readFileSync(${FILE}, 'utf8'));\nif (settings.surprise?.on) run();`,
    'a reader function and a parameter': `function load(root) {\n  const raw = JSON.parse(fs.readFileSync(${FILE}, 'utf8'));\n  return raw;\n}\nfunction use(options) {\n  return options.surprise.on;\n}\nconst prefs = load(root);\nuse(prefs);`,
    'the result read directly': `const load = (root) => JSON.parse(fs.readFileSync(${FILE}, 'utf8'));\nif (load(root).surprise) run();`,
    destructuring: `const prefs = JSON.parse(fs.readFileSync(${FILE}, 'utf8'));\nconst { surprise } = prefs;`,
    'a key in brackets': `const prefs = JSON.parse(fs.readFileSync('.emberdoor/config.json', 'utf8'));\nif (prefs['surprise']) run();`,
    'a list of files': `function load(root) {\n  return JSON.parse(fs.readFileSync(${FILE}, 'utf8'));\n}\nconst found = roots.map(load);\nif (found.some((one) => one.surprise)) run();`,
    'a value the search loses': `send(JSON.parse(fs.readFileSync(${FILE}, 'utf8')));`,
  };
  for (const [form, source] of Object.entries(UNDECLARED)) {
    test(`an undeclared key is found: ${form}`, () => assert.equal(unexplained(source, 'x.mjs').length, 1, JSON.stringify(configReads(source))));
  }
  test('a declared key under another name is not reported', () => {
    assert.deepEqual(unexplained(`const settings = JSON.parse(fs.readFileSync(${FILE}, 'utf8'));\nif (settings.enforcement === 'off' || settings.growth.claimGuard === false) stop();`, 'x.mjs'), []);
  });

  /** A script and the modules of this repository it imports, directly or through one another. */
  const withImports = (file, seen = new Set()) => {
    if (seen.has(file) || !fs.existsSync(file)) return [...seen];
    seen.add(file);
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+\.mjs)'/g)) withImports(path.join(path.dirname(file), m[1]), seen);
    return [...seen];
  };

  test('every declared plugin key names the file that reads it, and that file mentions the key', () => {
    for (const decl of declarations) {
      for (const [name, spec] of Object.entries(decl.keys)) {
        for (const rel of spec.readBy || []) {
          const file = path.join(PLUGINS, decl.plugin, rel);
          assert.ok(fs.existsSync(file), `${decl.plugin}: ${decl.namespace}.${name} says it is read by ${rel}, which does not exist`);
          assert.ok(withImports(file).some((f) => fs.readFileSync(f, 'utf8').includes(name)), `${rel} never mentions ${name}, and neither does a module it imports`);
        }
      }
    }
    assert.ok(declarations.some((d) => d.namespace === 'business' && Object.hasOwn(d.keys, 'actionLedger')), 'business.actionLedger is declared');
  });
});

describe('emberdoor doctor on a project that sets every declared plugin key', () => {
  const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
  const sample = (types) => { const t = types[0]; return t === 'boolean' ? true : t === 'object' ? {} : t === 'number' ? 1 : t === 'array' ? [] : 'ADR-0012'; };

  test('no declared key is an unknown setting: business.actionLedger, business.fleetLint and the rest', () => {
    const home = fs.mkdtempSync(path.join(TMP, 'emberdoor-keys-home-')); temps.push(home);
    const dir = fs.mkdtempSync(path.join(TMP, 'emberdoor-keys-proj-')); temps.push(dir);
    fs.mkdirSync(path.join(dir, '.git'));
    const env = { ...process.env, EMBERDOOR_PROJECT_DIR: dir, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData', 'Roaming'), XDG_CONFIG_HOME: path.join(home, '.config') };
    delete env.CLAUDE_PROJECT_DIR;
    const init = spawnSync(process.execPath, [CLI, 'init'], { cwd: dir, env, encoding: 'utf8', timeout: 3000 });
    assert.equal(init.status, 0, init.stdout + init.stderr);
    const file = path.join(dir, '.emberdoor', 'config.json');
    const plugin = Object.fromEntries(declarations.map((d) => [d.namespace, Object.fromEntries(Object.entries(d.keys).map(([k, spec]) => [k, sample(spec.types)]))]));
    assert.equal(plugin.business.actionLedger, true);
    assert.deepEqual(plugin.business.fleetLint, {});
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...plugin }));
    const out = spawnSync(process.execPath, [CLI, 'doctor'], { cwd: dir, env, encoding: 'utf8', timeout: 3000 }).stdout;
    assert.match(out, / ok {3}every setting in config\.json has the right type/);
    assert.doesNotMatch(out, /unknown setting|declares no such key/);
  });
});

describe('documentation against the key registry: site/scripts/check-config-keys.mjs', () => {
  const run = (...args) => { const r = spawnSync(process.execPath, [CHECK, ...args], { encoding: 'utf8', timeout: 3000 }); return { code: r.status, out: r.stdout + r.stderr }; };
  const EN = path.join(REPO, 'site', 'src', 'content', 'docs', 'en', 'reference', 'configuration.md');
  const edited = (change) => {
    const dir = fs.mkdtempSync(path.join(TMP, 'emberdoor-keys-')); temps.push(dir);
    const file = path.join(dir, 'configuration.md');
    fs.writeFileSync(file, change(fs.readFileSync(EN, 'utf8')));
    return file;
  };

  test('the repository is clean: every registry key is documented in every locale', () => {
    const r = run();
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, new RegExp(`${REGISTRY.length} registry keys documented in \\d+ page\\(s\\)`));
  });

  test('a registry key no page documents is a violation, exit 1', () => {
    const r = run('--page', edited((t) => t.replaceAll('`runtime.unsupported`', '`runtime`')));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /registry key `runtime\.unsupported` is not documented/);
  });

  test('a documented key the registry does not hold is a violation, exit 1', () => {
    const dotted = run('--page', edited((t) => `${t}\nSet \`connectors.allowEverything\` to skip the gate.\n`));
    assert.equal(dotted.code, 1, dotted.out);
    assert.match(dotted.out, /`connectors\.allowEverything` is documented, but the key registry does not hold it/);
    const row = run('--page', edited((t) => t.replace('<!-- /gen:keys -->', '| `ghostSetting` | `boolean` | `true` | true or false | nothing |\n<!-- /gen:keys -->')));
    assert.equal(row.code, 1, row.out);
    assert.match(row.out, /`ghostSetting` is documented/);
    const plugin = run('--page', edited((t) => `${t}\n\`business.ledgerEverything\`\n`));
    assert.equal(plugin.code, 1, plugin.out);
  });

  test('a page that cannot be read is could-not-measure, exit 2', () => {
    const r = run('--page', path.join(TMP, 'no-such-page.md'));
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /could-not-measure/);
    assert.equal(run('--bogus').code, 2);
  });

  test('the docs workflow runs the check, next to the link check', () => {
    const workflow = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'docs.yml'), 'utf8');
    assert.match(workflow, /run: npm run check:links/);
    assert.match(workflow, /run: npm run check:keys/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(REPO, 'site', 'package.json'), 'utf8')).scripts['check:keys'], 'node scripts/check-config-keys.mjs');
  });
});
