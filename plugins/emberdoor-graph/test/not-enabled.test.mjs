/** REQ-GRAPH-032: a project that has not enabled this plugin pays nothing for it, and the plugin is off by default. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'not-enabled-'))); made.push(d); return d; };

/** What `emberdoor tokens` prints in a project with these plugins on, from a tree that holds the graph plugin or not. */
function printed(names, enabled, args) {
  const tree = tmp();
  for (const name of names) fs.cpSync(path.join(PLUGINS, name), path.join(tree, 'plugins', name), { recursive: true, filter: (f) => path.basename(f) !== 'test' });
  const root = tmp();
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor'));
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}');
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: Object.fromEntries(enabled.map((n) => [`${n}@emberdoor`, true])) }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR|GIT)_/i.test(k)));
  const r = spawnSync(process.execPath, [path.join(tree, 'plugins', 'emberdoor-core', 'bin', 'emberdoor.mjs'), 'tokens', ...args], { cwd: root, encoding: 'utf8', env: { ...env, HOME: root, USERPROFILE: root, EMBERDOOR_PROJECT_DIR: root } });
  return { code: r.status, text: (r.stdout + r.stderr).replaceAll(root, 'ROOT').replaceAll(tree, 'TREE') };
}

const BASE = ['emberdoor-core', 'emberdoor-dev'];

test('a project that has not enabled it sees no change in `emberdoor tokens`', () => {
  for (const args of [[], ['--budget', '--enabled']]) {
    const without = printed(BASE, BASE, args);
    assert.match(without.text, /tokens/);
    assert.deepEqual(printed([...BASE, 'emberdoor-graph'], BASE, args), without, args.join(' '));
  }
});

test('control: with the plugin enabled the same command counts more', () => {
  const all = [...BASE, 'emberdoor-graph'];
  assert.notEqual(printed(all, all, []).text, printed(all, BASE, []).text);
});

test('it is off by default and marked incubating where it is offered', { skip: !fs.existsSync(path.join(PLUGINS, '..', '.claude-plugin', 'marketplace.json')) && 'not a source checkout' }, () => {
  assert.equal(JSON.parse(fs.readFileSync(path.join(PLUGINS, 'emberdoor-graph', '.claude-plugin', 'plugin.json'), 'utf8')).defaultEnabled, false);
  const offered = JSON.parse(fs.readFileSync(path.join(PLUGINS, '..', '.claude-plugin', 'marketplace.json'), 'utf8')).plugins.find((p) => p.name === 'emberdoor-graph');
  assert.match(offered.description, /^\[incubating\]/);
});
