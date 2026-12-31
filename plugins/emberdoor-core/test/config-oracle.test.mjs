/**
 * The single-file oracle (ROADMAP M95, ADR-0006 K11): a project that holds only today's one
 * configuration file, on a machine with no global, local or managed file, resolves to exactly the
 * configuration and the issues it had before any layer was read. The expected values are frozen in
 * fixtures/config-oracle.json, produced by the reader of commit 4cf4dcd. One difference since is
 * deliberate and undone before the comparison: the default protected paths now name the local file.
 *
 * Also here: the key registry covers every setting the reader validates, and nothing else.
 */
import './fixtures/own-home.mjs';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORPUS, NESTED } from './fixtures/config-oracle-corpus.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FROZEN = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'config-oracle.json'), 'utf8'));
const TMP = fs.realpathSync.native(os.tmpdir());

// No personal layer may leak in from the machine that runs the test: point every variable a
// global file is found through at an empty directory before the reader is loaded.
const EMPTY_HOME = fs.mkdtempSync(path.join(TMP, 'emberdoor-oracle-home-'));
const SAVED = {};
for (const name of ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME', 'APPDATA']) {
  SAVED[name] = process.env[name];
  process.env[name] = EMPTY_HOME;
}
const { config, configIssues, gatePolicy, DEFAULT_PROTECTED_PATHS, KERNEL_CONFIG_KEYS } = await import('../lib/emberdoor.mjs');
const { loadPluginConfigKeys } = await import('../lib/plugin-config.mjs');
const { LOCAL_FILE } = await import('../lib/config-layers.mjs');
const { lockedLevels } = await import('../lib/level-setting.mjs');
const { KERNEL_KEYS, registryTopLevelKeys, getKey, hasKey, withKey, compareStrictness, looser, pluginKeyEntries } = await import('../lib/config-keys.mjs');

const made = [];
function project(content, innerContent) {
  const root = fs.mkdtempSync(path.join(TMP, 'emberdoor-oracle-'));
  made.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor'));
  if (content !== null) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), content);
  if (innerContent === undefined) return { root, at: root };
  const inner = path.join(root, 'sub');
  fs.mkdirSync(path.join(inner, '.emberdoor'), { recursive: true });
  if (innerContent !== null) fs.writeFileSync(path.join(inner, '.emberdoor', 'config.json'), innerContent);
  return { root, at: inner };
}
const LOCAL_PATTERN = `**/.emberdoor/${LOCAL_FILE}`;
// Settings that came after commit 4cf4dcd. No case of the corpus sets one, so each holds its default; it is taken out before the comparison.
const SINCE = ['verify', 'tdd', 'hookTiming', 'defaultBranchCommit', 'commitMessage', 'learning', 'overheadBudget', 'secretPaths', 'rebuildablePaths', 'disciplines'];
/** The one message of the corpus that names a sub-key added since: `connectors.map`. */
const before2026_12 = (issue) => issue.replace(', "map": { "<connector id>": "<server name>" }', '');
const plain = (v) => {
  const all = JSON.parse(JSON.stringify(v));
  for (const key of SINCE) assert.ok(key in all, `${key} is no longer a setting: take it off this list`);
  const out = Object.fromEntries(Object.entries(all).filter(([key]) => !SINCE.includes(key)));
  return Array.isArray(out.protectedPaths) ? { ...out, protectedPaths: out.protectedPaths.filter((p) => p !== LOCAL_PATTERN) } : out;
};

after(() => {
  for (const dir of [...made, EMPTY_HOME]) fs.rmSync(dir, { recursive: true, force: true });
  for (const [name, value] of Object.entries(SAVED)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
});

describe('configuration oracle: one file, no personal layer', () => {
  before(() => {
    assert.deepEqual(Object.keys(FROZEN.single), CORPUS.map(([name]) => name), 'the frozen file and the corpus name the same cases, in order');
    assert.deepEqual(Object.keys(FROZEN.nested), NESTED.map(([name]) => name));
  });

  // The one answer that changed after the freeze, on purpose (security review of M95 and M97, 2026-12-31): a file cut
  // short may have held a security level, so every category is at `locked` until it can be read.
  const CUT_SHORT = { 'invalid json': { securityLevels: lockedLevels() } };
  const since = (name, cfg) => ({ ...cfg, ...CUT_SHORT[name] });
  for (const [name, content] of CORPUS) {
    test(`single file: ${name}`, () => {
      const { root } = project(content);
      const frozen = FROZEN.single[name];
      const expected = { ...frozen, config: since(name, frozen.config), gate: since(name, frozen.gate) };
      assert.deepEqual(plain(config(root)), expected.config, 'the effective configuration');
      assert.deepEqual(configIssues(root).map(before2026_12), expected.issues, 'the issues doctor prints');
      assert.deepEqual(plain(gatePolicy(root).cfg), expected.gate, 'what the gates enforce');
    });
  }

  for (const [name, outer, inner] of NESTED) {
    test(`nested directories: ${name}`, () => {
      const { root, at } = project(outer, inner);
      const expected = FROZEN.nested[name];
      assert.deepEqual(plain(gatePolicy(at).cfg), expected.gate, 'the join of the two team files');
      assert.deepEqual(plain(config(at)), expected.inner, 'the inner directory read on its own');
      assert.deepEqual(plain(config(root)), expected.outer, 'the outer directory read on its own');
    });
  }
});

test('the local file is a protected path by default (finding F2)', () => {
  assert.ok(DEFAULT_PROTECTED_PATHS.includes(LOCAL_PATTERN));
});

describe('key registry', () => {
  test('covers exactly the settings the reader validates', () => {
    assert.deepEqual(registryTopLevelKeys().sort(), [...KERNEL_CONFIG_KEYS].sort());
  });

  test('every entry is a dotted leaf with a kind and, for a gate, an order', () => {
    const seen = new Set();
    for (const e of KERNEL_KEYS) {
      assert.match(e.key, /^[A-Za-z]+(\.[A-Za-z]+)*$/);
      assert.ok(!seen.has(e.key), `${e.key} is listed twice`);
      seen.add(e.key);
      assert.ok(['gate', 'preference'].includes(e.kind));
      if (e.kind === 'gate') assert.ok(Array.isArray(e.order) || ['true', 'smaller', 'zero-then-more', 'scale', 'more-entries', 'fewer-entries'].includes(e.order), e.key);
      else assert.equal(e.order, null);
    }
  });

  test('dotted access reads own keys only and never changes its input', () => {
    const obj = Object.freeze({ connectors: Object.freeze({ gate: false }) });
    assert.equal(getKey(obj, 'connectors.gate'), false);
    assert.equal(hasKey(obj, 'connectors.toolClasses.read'), false);
    assert.equal(getKey(obj, 'constructor'), undefined);
    assert.equal(getKey({ a: [1] }, 'a.length'), undefined);
    assert.deepEqual(withKey(obj, 'connectors.toolClasses.read', ['x']), { connectors: { gate: false, toolClasses: { read: ['x'] } } });
    assert.deepEqual(obj, { connectors: { gate: false } });
  });

  test('strictness: enums, booleans, numbers, scales and both kinds of list', () => {
    const entry = (key) => KERNEL_KEYS.find((e) => e.key === key);
    assert.equal(compareStrictness(entry('enforcement'), 'gate', 'warn'), 1);
    assert.equal(compareStrictness(entry('enforcement'), 'off', 'warn'), -1);
    assert.equal(compareStrictness(entry('enforcement'), 'bogus', 'gate'), 1, 'a value outside the order never ranks below a floor');
    assert.equal(looser(entry('secretScan'), false, true), true);
    assert.equal(looser(entry('secretScan'), true, false), false);
    assert.equal(looser(entry('connectors.gate'), undefined, true), false, 'absent means on');
    assert.equal(looser(entry('connectors.gate'), false, undefined), true);
    assert.equal(looser(entry('lateral.enabled'), false, true), true);
    assert.equal(looser(entry('handoffSummaryTokenBudget'), 500, 300), true);
    assert.equal(looser(entry('handoffSummaryTokenBudget'), 100, 300), false);
    const ctx = { scaleOrder: ['solo', 'sme', 'enterprise'] };
    assert.equal(looser(entry('scale'), 'solo', 'enterprise', ctx), true);
    assert.equal(looser(entry('scale'), 'unknown-scale', 'enterprise', ctx), false, 'an unknown scale ranks strictest');
    assert.equal(looser(entry('protectedPaths'), ['a'], ['a', 'b']), true, 'a restricting list that drops an entry');
    assert.equal(looser(entry('protectedPaths'), ['a', 'b', 'c'], ['a', 'b']), false);
    assert.equal(looser(entry('protectedPaths'), ['a', 'c'], ['a', 'b']), true, 'adding one entry does not make up for dropping another');
    assert.equal(looser(entry('connectors.toolClasses.read'), ['^r', '^x'], ['^r']), true, 'an exempting list that grows');
    assert.equal(looser(entry('connectors.toolClasses.read'), [], ['^r']), false);
    assert.equal(compareStrictness(entry('indexTokenBudget'), 1, 2), null, 'a preference has no order');
    assert.equal(looser(entry('indexTokenBudget'), 9000, 4000), false);
  });

  test('the keys the shipped plugins declare reach the registry with their kind (finding F12)', () => {
    const { namespaces } = loadPluginConfigKeys({ reserved: KERNEL_CONFIG_KEYS });
    const entries = pluginKeyEntries(Object.entries(namespaces).map(([namespace, d]) => ({ namespace, keys: d.keys })));
    for (const key of ['growth.claimGuard', 'business.actionLedger']) assert.equal(entries.find((e) => e.key === key)?.kind, 'gate', key);
  });

  test('a plugin boolean key is a gate whose strict value is true; other types are preferences', () => {
    const entries = pluginKeyEntries([{ namespace: 'business', keys: { actionLedger: { types: ['boolean'] }, authorisation: { types: ['string', 'object'] } } }]);
    assert.deepEqual(entries.map((e) => [e.key, e.kind]), [['business.actionLedger', 'gate'], ['business.authorisation', 'preference']]);
    assert.equal(looser(entries[0], false, undefined), true);
    assert.ok(entries.every((e) => e.teamOnly), 'the plugins read them from the team file only');
  });
});
