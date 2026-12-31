// Status markers (ROADMAP §2.5, M11): every plugin declares metadata.emberdoor.status, stable or
// incubating; an incubating plugin's marketplace description starts with "[incubating]" and its
// manifest keeps defaultEnabled false. Fixture trees for each rule, plus one copy of the real
// repository proving validate-assets itself exits 1.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { pluginFolders } from '../lib/plugins.mjs';
import { checkStatusMarkers, STATUSES, INCUBATING_PREFIX } from '../../../scripts/lib/status-markers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (prefix) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); temps.push(d); return d; };

const manifest = (name, status, over = {}) => JSON.stringify({
  name, defaultEnabled: false, ...(status === undefined ? {} : { metadata: { 'emberdoor.vertical': 'x', emberdoor: { status } } }), ...over,
});

function tree({ plugins = { 'emberdoor-a': 'stable', 'emberdoor-b': 'incubating' }, descriptions = {}, manifests = {}, marketplace } = {}) {
  const root = tmp('status-markers-');
  const entries = Object.keys(plugins).map((name) => ({
    name, source: `./plugins/${name}`,
    description: descriptions[name] ?? (plugins[name] === 'incubating' ? `${INCUBATING_PREFIX} New domain.` : 'A domain.'),
  }));
  const files = {
    '.claude-plugin/marketplace.json': marketplace ?? JSON.stringify({ plugins: entries }),
    ...Object.fromEntries(Object.entries(plugins).map(([n, s]) => [`plugins/${n}/.claude-plugin/plugin.json`, manifests[n] ?? manifest(n, s)])),
  };
  for (const [rel, body] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
  return root;
}
const errorsOf = (root) => checkStatusMarkers({ root }).errors.join('\n');

describe('checkStatusMarkers', () => {
  test('a sound tree is clean and counts each status', () => {
    const r = checkStatusMarkers({ root: tree() });
    assert.equal(r.status, 'clean');
    assert.deepEqual(r.counts, { stable: 1, incubating: 1 });
    assert.equal(r.pluginsChecked, 2);
    assert.deepEqual(STATUSES, ['incubating', 'stable']);
  });

  test('EXIT CRITERION: a plugin with no metadata.emberdoor.status is an error', () => {
    const root = tree({ manifests: { 'emberdoor-a': manifest('emberdoor-a', undefined) } });
    assert.match(errorsOf(root), /emberdoor-a.*missing metadata\.emberdoor\.status/);
  });

  test('a flat "emberdoor.status" key is not the nested marker', () => {
    const root = tree({ manifests: { 'emberdoor-a': JSON.stringify({ name: 'emberdoor-a', metadata: { 'emberdoor.status': 'stable' } }) } });
    assert.match(errorsOf(root), /missing metadata\.emberdoor\.status/);
  });

  test('a value outside stable|incubating is an error', () => {
    const root = tree({ plugins: { 'emberdoor-a': 'beta' } });
    assert.match(errorsOf(root), /"beta" must be one of incubating, stable/);
  });

  test('EXIT CRITERION: an incubating plugin whose marketplace description lacks [incubating] is an error', () => {
    const root = tree({ descriptions: { 'emberdoor-b': 'New domain. [incubating]' } });
    assert.match(errorsOf(root), /emberdoor-b.*must start with "\[incubating\]"/);
  });

  test('an incubating plugin with defaultEnabled true is an error', () => {
    const root = tree({ manifests: { 'emberdoor-b': manifest('emberdoor-b', 'incubating', { defaultEnabled: true }) } });
    assert.match(errorsOf(root), /emberdoor-b.*defaultEnabled: false/);
  });

  test('a stable plugin advertised as [incubating] is an error', () => {
    const root = tree({ descriptions: { 'emberdoor-a': '[incubating] A domain.' } });
    assert.match(errorsOf(root), /emberdoor-a.*stable but its marketplace description starts with/);
  });

  test('an incubating plugin missing from the marketplace is an error', () => {
    const root = tree({ marketplace: JSON.stringify({ plugins: [] }) });
    assert.match(errorsOf(root), /emberdoor-b.*not listed in marketplace\.json/);
  });

  test('an unreadable manifest or marketplace is unmeasured, never clean', () => {
    const r1 = checkStatusMarkers({ root: tree({ manifests: { 'emberdoor-a': '{ nope' } }) });
    assert.equal(r1.status, 'unmeasured');
    assert.ok(r1.unmeasured.some((u) => u.includes('emberdoor-a')));
    const r2 = checkStatusMarkers({ root: tree({ marketplace: 'nope' }) });
    assert.equal(r2.status, 'unmeasured');
    const r3 = checkStatusMarkers({ root: tmp('no-plugins-') });
    assert.equal(r3.status, 'unmeasured');
  });

  test('the real repository: all fifteen plugins carry a marker and the check is clean', () => {
    const r = checkStatusMarkers({ root: REPO });
    assert.equal(r.status, 'clean', r.errors.concat(r.unmeasured).join('\n'));
    assert.equal(r.counts.stable + r.counts.incubating, pluginFolders(path.join(REPO, 'plugins')).length);
  });
});

describe('validate-assets enforces the markers (exit criterion)', () => {
  test('removing one marker from a copy of the repository makes validate-assets exit 1, naming the plugin', () => {
    const dest = tmp('status-repo-');
    const skip = new Set(['.git', 'node_modules', 'dist', '.astro', 'worktrees']);
    fs.cpSync(REPO, dest, { recursive: true, filter: (src) => !skip.has(path.basename(src)) });
    const file = path.join(dest, 'plugins', 'emberdoor-ops', '.claude-plugin', 'plugin.json');
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    delete m.metadata.emberdoor;
    fs.writeFileSync(file, JSON.stringify(m, null, 2));
    const r = spawnSync(process.execPath, [path.join(dest, 'scripts', 'validate-assets.mjs')], { cwd: dest, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /emberdoor-ops.*missing metadata\.emberdoor\.status/);
  });
});
