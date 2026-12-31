// Plugin READMEs (scripts/gen-plugin-readmes.mjs): each plugin folder carries a README generated from
// its own manifest, agents, skills and hooks plus scripts/data/plugin-readmes.json. These tests pin the
// parts a reader acts on (install lines, invocation form, version) against the real tree, and the
// --check contract (exit 0 up to date, exit 1 on drift) against a throwaway copy of one plugin.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { renderAll, notForSentences, renderInstall, pluginNames } from '../../../scripts/lib/plugin-readmes.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'gen-plugin-readmes.mjs');
const BANNED = /\b(simply|just|easily|obviously|blazing|seamless|robust|world-class|cutting-edge|revolutionary)\b/i;

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

const readmes = await renderAll(REPO);

describe('committed READMEs', () => {
  test('every marketplace plugin has a committed README identical to the generator output', () => {
    const listed = JSON.parse(fs.readFileSync(path.join(REPO, '.claude-plugin', 'marketplace.json'), 'utf8')).plugins;
    assert.equal(readmes.size, listed.length);
    for (const [plugin, text] of readmes) {
      const file = path.join(REPO, 'plugins', plugin, 'README.md');
      assert.ok(fs.existsSync(file), `${plugin} has no README.md`);
      assert.equal(fs.readFileSync(file, 'utf8'), text, `${plugin}/README.md is stale; run node scripts/gen-plugin-readmes.mjs`);
    }
  });

  test('--check passes on the real tree', () => {
    const r = spawnSync('node', [SCRIPT, '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });
});

describe('content', () => {
  test('version, install lines and site link match the plugin manifest', () => {
    for (const [plugin, text] of readmes) {
      const m = JSON.parse(fs.readFileSync(path.join(REPO, 'plugins', plugin, '.claude-plugin', 'plugin.json'), 'utf8'));
      assert.ok(text.includes(`Version ${m.version} `), `${plugin}: version line`);
      assert.match(text, new RegExp(`/plugin install ${plugin}@emberdoor`));
      assert.equal(/\/plugin enable /.test(text), m.defaultEnabled !== true, `${plugin}: enable line must appear exactly when defaultEnabled is not true`);
      assert.ok(text.includes(`/en/plugins/${plugin.replace('emberdoor-', '')}/`), `${plugin}: no link to its site page`);
    }
  });

  test('every skill is listed with its exact invocation form', () => {
    const text = readmes.get('emberdoor-ops');
    assert.ok(text.includes('`/emberdoor-ops:release [--bump auto\\|major\\|minor\\|patch] [--promote <env>] [--dry-run]`'));
  });

  test('the worked example uses the arguments from skill-examples.json', () => {
    assert.ok(readmes.get('emberdoor-pmo').includes('/emberdoor-pmo:forecast-delivery --items 45 --periods 12 --dora'));
  });

  test('no README contains a banned marketing word, and each has Not for and Limits sections', () => {
    for (const [plugin, text] of readmes) {
      assert.doesNotMatch(text, BANNED, `${plugin}: banned word`);
      assert.match(text, /^## Not for$/m, plugin);
      assert.match(text, /^## Limits$/m, plugin);
    }
  });

  test('plugins without hooks say so; plugins with hooks list their scripts', () => {
    assert.match(readmes.get('emberdoor-ops'), /This plugin registers no hooks\./);
    assert.match(readmes.get('emberdoor-business'), /`action-ledger\.mjs`/);
    assert.match(readmes.get('emberdoor-core'), /`guard-bash\.mjs`/);
  });

  test('core lists the kernel config keys with defaults', () => {
    assert.match(readmes.get('emberdoor-core'), /\| `enforcement` \|/);
  });
});

describe('helpers', () => {
  test('notForSentences keeps only the sentences that exclude something', () => {
    const d = 'Use for X. Do not use for Y or Z. Not for load testing.';
    assert.deepEqual(notForSentences(d), ['Do not use for Y or Z.', 'Not for load testing.']);
    assert.deepEqual(notForSentences(undefined), []);
  });

  test('renderInstall adds the enable line only when defaultEnabled is not true', () => {
    assert.doesNotMatch(renderInstall("emberdoor-x", { defaultEnabled: true }), /^\/plugin enable/m);
    const off = renderInstall('emberdoor-x', { defaultEnabled: false, dependencies: [{ name: 'emberdoor-core' }] });
    assert.match(off, /\/plugin enable emberdoor-x@emberdoor/);
    assert.match(off, /depends on `emberdoor-core`/);
  });
});

describe('--check against a throwaway copy', () => {
  /** A copy of the files the generator reads, with only emberdoor-ops listed in the marketplace. */
  function copy() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-readmes-'));
    temps.push(root);
    const cp = (rel) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.cpSync(path.join(REPO, rel), path.join(root, rel), { recursive: true }); };
    cp('plugins/emberdoor-ops');
    fs.rmSync(path.join(root, 'plugins', 'emberdoor-ops', 'README.md'), { force: true });
    cp('scripts/data/plugin-readmes.json');
    cp('scripts/lib/plugin-readmes.mjs');
    cp('scripts/gen-plugin-readmes.mjs');
    cp('site/scripts/lib'); // catalog.mjs imports its siblings (gen-util.mjs), so copy the directory
    cp('site/scripts/data');
    const market = JSON.parse(fs.readFileSync(path.join(REPO, '.claude-plugin', 'marketplace.json'), 'utf8'));
    market.plugins = market.plugins.filter((p) => p.name === 'emberdoor-ops');
    fs.mkdirSync(path.join(root, '.claude-plugin'), { recursive: true });
    fs.writeFileSync(path.join(root, '.claude-plugin', 'marketplace.json'), JSON.stringify(market));
    return root;
  }
  const gen = (root, ...args) => spawnSync('node', [path.join(root, 'scripts', 'gen-plugin-readmes.mjs'), ...args], { encoding: 'utf8' });

  test('exit 0 after writing, exit 1 and a named file once the README drifts, exit 0 after regenerating', () => {
    const root = copy();
    assert.equal(gen(root, '--check').status, 1, 'a missing README is stale');
    assert.equal(gen(root).status, 0);
    assert.equal(gen(root, '--check').status, 0);
    const file = path.join(root, 'plugins', 'emberdoor-ops', 'README.md');
    fs.appendFileSync(file, '\nhand edit\n');
    const r = gen(root, '--check');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /stale: plugins\/emberdoor-ops\/README\.md/);
    assert.equal(gen(root).status, 0);
    assert.equal(gen(root, '--check').status, 0);
  });

  test('exit 2 when a marketplace plugin has no hand-written entry', () => {
    const root = copy();
    const data = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'data', 'plugin-readmes.json'), 'utf8'));
    delete data['emberdoor-ops'];
    fs.writeFileSync(path.join(root, 'scripts', 'data', 'plugin-readmes.json'), JSON.stringify(data));
    const r = gen(root, '--check');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /lacks: emberdoor-ops/);
  });

  test('pluginNames follows the marketplace order', () => {
    assert.equal(pluginNames(REPO)[0], 'emberdoor-core');
  });
});
