/**
 * A folder under plugins/ made only of stubs at old paths is not a plugin, and nothing else gets
 * that treatment: a folder that merely lost its manifest must still fail every check.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { PRODUCT_NAMES } from '../lib/names.mjs';
import { currentProduct } from '../lib/own-entries.mjs';
import { STUB_MARK, isStub, isStubFolder, pluginFolders } from '../lib/plugins.mjs';
import { fsSource, gitSource } from '../../../scripts/release-tags.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(CORE, '..', '..');
const NOW = currentProduct(CORE);
const OTHER = PRODUCT_NAMES.find((n) => n !== NOW);
const stub = (dir, file, now = NOW) => `${dir === 'bin' ? '#!/usr/bin/env node\n' : ''}${STUB_MARK} Projects set up before the rename still start this path.\nimport '../../${now}-core/${dir}/${file}';\n`;

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-folders-')); dirs.push(d); return d; };
const put = (root, rel, text) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
};

function tree() {
  const root = tmp();
  put(root, `plugins/${NOW}-core/.claude-plugin/plugin.json`, '{}');
  put(root, `plugins/${OTHER}-core/hooks/guard-bash.mjs`, stub('hooks', 'guard-bash.mjs'));
  put(root, `plugins/${OTHER}-core/bin/old.mjs`, stub('bin', 'new.mjs'));
  return root;
}

describe('a stub', () => {
  test('is the mark and one import of our own sibling, and nothing more', () => {
    assert.equal(isStub(stub('hooks', 'a.mjs')), true);
    assert.equal(isStub(stub('bin', 'a.mjs')), true);
    for (const text of [
      '', "import '../../x-core/hooks/a.mjs';\n",
      `${stub('hooks', 'a.mjs')}process.exit(0);\n`,
      stub('hooks', 'a.mjs', 'acme'),
      stub('hooks', 'a.mjs').replace('../../', '../../../'),
      stub('hooks', 'a.mjs').replace('a.mjs', 'a.mjs?x'),
    ]) assert.equal(isStub(text), false, text);
  });

  test('a folder counts only when every file in it is one', () => {
    const root = tree();
    const dir = path.join(root, 'plugins', `${OTHER}-core`);
    assert.equal(isStubFolder(dir), true);
    put(root, `plugins/${OTHER}-core/README.md`, 'x');
    assert.equal(isStubFolder(dir), false);
    fs.mkdirSync(path.join(root, 'plugins', 'empty'));
    assert.equal(isStubFolder(path.join(root, 'plugins', 'empty')), false);
  });

  test('a link inside the folder is not a stub', { skip: process.platform === 'win32' }, () => {
    const root = tree();
    fs.symlinkSync(path.join(root, 'plugins', `${NOW}-core`), path.join(root, 'plugins', `${OTHER}-core`, 'skills'));
    assert.equal(isStubFolder(path.join(root, 'plugins', `${OTHER}-core`)), false);
  });
});

describe('who lists plugins', () => {
  test('pluginFolders leaves the stubs out and keeps a folder without a manifest', () => {
    const root = tree();
    fs.mkdirSync(path.join(root, 'plugins', 'broken', 'agents'), { recursive: true });
    assert.deepEqual(pluginFolders(path.join(root, 'plugins')), ['broken', `${NOW}-core`].sort());
  });

  test('release-tags lists the same from the working tree and from a commit', () => {
    const root = tree();
    const git = (...a) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).trim();
    git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'x');
    const want = [`plugins/${NOW}-core`];
    assert.deepEqual(fsSource(root).listPluginDirs(), want);
    assert.deepEqual(gitSource(root, git('rev-parse', 'HEAD')).listPluginDirs(), want);
    put(root, `plugins/${OTHER}-core/hooks/more.mjs`, 'process.exit(0);\n');
    git('add', '-A'); git('commit', '-q', '-m', 'y');
    assert.equal(gitSource(root, git('rev-parse', 'HEAD')).listPluginDirs().length, 2);
  });

  test('no script lists plugins/ by itself', () => {
    const files = execFileSync('git', ['-C', REPO, 'ls-files', '--', 'scripts', 'site/scripts', 'evals/perf', ':(glob)plugins/*/bin/**', ':(glob)plugins/*/lib/**', ':(glob)plugins/*/scripts/**'], { encoding: 'utf8' })
      .split('\n').filter((f) => f.endsWith('.mjs'));
    assert.ok(files.length > 20);
    const raw = /readdirSync\((?:PLUGINS\b|pluginsDir\b|plugins\b|(?:path\.)?join\((?:root|REPO|repoRoot|ROOT), 'plugins'\))/;
    const bad = files.filter((f) => fs.existsSync(path.join(REPO, f)) && raw.test(fs.readFileSync(path.join(REPO, f), 'utf8')));
    assert.deepEqual(bad, [`plugins/${NOW}-core/lib/plugins.mjs`], 'use pluginFolders() from lib/plugins.mjs');
  });

  test('the asset check and the release check pass on this repository with stubs in it', () => {
    const root = tmp();
    execFileSync('git', ['clone', '-q', '--shared', '--no-checkout', REPO, root]);
    const files = execFileSync('git', ['-C', REPO, 'ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean);
    for (const f of files) {
      if (!fs.existsSync(path.join(REPO, f)) || fs.lstatSync(path.join(REPO, f)).isSymbolicLink()) continue;
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
      fs.copyFileSync(path.join(REPO, f), path.join(root, f));
    }
    const run = (script, ...a) => spawnSync('node', [path.join(root, 'scripts', script), ...a], { cwd: root, encoding: 'utf8' });
    const before = [run('validate-assets.mjs'), run('release-tags.mjs')].map((r) => r.status);
    put(root, `plugins/${OTHER}-core/hooks/guard-bash.mjs`, stub('hooks', 'guard-bash.mjs'));
    const later = [run('validate-assets.mjs'), run('release-tags.mjs')];
    assert.deepEqual(later.map((r) => r.status), before, later.map((r) => r.stdout.slice(-600) + r.stderr.slice(-300)).join('\n'));
    assert.equal(before[0], 0);
  });
});
