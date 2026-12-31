/**
 * `repair`, `uninstall` and `packs list` from an installed plugin (#384, #385).
 *
 * Claude Code keeps an installed plugin in <cache>/<marketplace>/<plugin>/<version>/. The commands
 * run here from such a copy, beside what a real cache also holds: older and newer versions, and
 * another marketplace with a plugin of the same name.
 */
import './fixtures/own-home.mjs';
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PRODUCT_NAMES } from '../lib/names.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const V = read(path.join(REPO, 'plugins', 'emberdoor-core', '.claude-plugin', 'plugin.json')).version;
const OLD = '0.0.1';
const NEW = '999.0.0';
/** Variables that would point a run at this session instead of the test's own home. */
const SESSION_VARS = new RegExp(`^(${[...PRODUCT_NAMES, 'claude'].join('|').toUpperCase()})`);
let top; let home; let cache; let dir;

const copyOf = (name, { marketplace = 'emberdoor', version = V } = {}) => path.join(cache, marketplace, name, version);
/** A copy with a manifest and one more agent, which no other copy has. */
function strayCopy(name, where, agent) {
  const root = copyOf(name, where);
  write(path.join(root, '.claude-plugin', 'plugin.json'), JSON.stringify({ name, version: where.version ?? V }));
  write(path.join(root, 'agents', agent), `${agent}\n`);
}
function run(script, args) {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !SESSION_VARS.test(k))), HOME: home, USERPROFILE: home };
  const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, env, encoding: 'utf8' });
  return { status: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr };
}
const cli = (...args) => run(path.join(copyOf('emberdoor-core'), 'bin', 'emberdoor.mjs'), args);
const inProject = (rel) => path.join(dir, ...rel.split('/'));
const recordFile = () => inProject('.emberdoor/install-state.json');
const unsafe = (out) => out.split('\n').filter((l) => l.startsWith('  unsafe '));

/** Record a file as the installer would, with its true hash, and create it. */
function addRecorded(plugin, rel, text) {
  write(inProject(`.claude/${rel}`), text);
  const state = read(recordFile());
  const sha256 = crypto.createHash('sha256').update(text).digest('hex');
  write(recordFile(), JSON.stringify({ ...state, files: [...state.files, { path: `.claude/${rel}`, sha256, source: { plugin, rel } }] }));
}
function gatesOff() {
  const file = inProject('.emberdoor/config.json');
  write(file, JSON.stringify({ ...read(file), enforcement: 'off', lateralStrike: 'off' }));
}

before(() => {
  top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'installed-commands-')));
  home = path.join(top, 'home');
  cache = path.join(home, '.claude', 'plugins', 'cache');
  for (const name of ['emberdoor-core', 'emberdoor-oss', 'emberdoor-legal']) {
    fs.cpSync(path.join(REPO, 'plugins', name), copyOf(name), { recursive: true });
  }
  strayCopy('emberdoor-oss', { version: OLD }, 'only-old.md');
  strayCopy('emberdoor-oss', { version: NEW }, 'only-new.md');
  strayCopy('emberdoor-pmo', { version: OLD }, 'only-old.md');
  strayCopy('emberdoor-oss', { marketplace: 'other' }, 'theirs.md');
  strayCopy('emberdoor-core', { marketplace: 'other' }, 'theirs.md');
  strayCopy('somebody', {}, 'theirs.md');
});
after(() => fs.rmSync(top, { recursive: true, force: true }));

describe('a project set up in local mode, handled by the installed plugin', () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(top, 'project-'));
    execFileSync('git', ['init', '-q'], { cwd: dir });
    const r = run(path.join(REPO, 'scripts', 'install.mjs'), ['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core,emberdoor-oss']);
    assert.equal(r.status, 0, r.all);
  });

  test('repair finds nothing wrong, then restores a deleted file of each plugin', () => {
    const clean = cli('repair');
    assert.equal(clean.status, 0, clean.all);
    assert.match(clean.out, /Install matches its record/);

    const { files } = read(recordFile());
    const gone = ['emberdoor-core', 'emberdoor-oss'].map((p) => files.find((f) => f.source.plugin === p));
    const texts = gone.map((f) => fs.readFileSync(inProject(f.path), 'utf8'));
    for (const f of gone) fs.rmSync(inProject(f.path));
    const r = cli('repair', '--apply');
    assert.equal(r.status, 0, r.all);
    assert.deepEqual(gone.map((f) => fs.readFileSync(inProject(f.path), 'utf8')), texts);
  });

  test('uninstall removes what was installed and nothing else', () => {
    write(inProject('.claude/agents/mine.md'), 'mine\n');
    const { files } = read(recordFile());
    gatesOff();
    const r = cli('uninstall', '--apply');
    assert.equal(r.status, 0, r.all);
    assert.deepEqual(files.filter((f) => fs.existsSync(inProject(f.path))), []);
    assert.equal(fs.existsSync(recordFile()), false);
    assert.equal(fs.existsSync(inProject('.mcp.json')), false, 'our server was the only entry');
    assert.equal(fs.readFileSync(inProject('.claude/agents/mine.md'), 'utf8'), 'mine\n');
  });

  test('a file that this release of our plugins does not ship is refused', () => {
    const strays = [
      ['emberdoor-oss', 'agents/only-old.md'], // an older version of the plugin
      ['emberdoor-oss', 'agents/only-new.md'], // a newer one
      ['emberdoor-pmo', 'agents/only-old.md'], // a plugin present in another version only
      ['emberdoor-oss', 'agents/theirs.md'], // the same plugin name in another marketplace
      ['emberdoor-core', 'agents/theirs.md'],
      ['somebody', 'agents/theirs.md'], // another plugin in our marketplace's folder
      [`emberdoor-oss/${OLD}`, 'agents/only-old.md'],
      ['..', 'agents/theirs.md'],
      ['emberdoor-core', 'agents/mine.md'], // nobody's
    ];
    for (const [plugin, rel] of strays) {
      write(recordFile(), JSON.stringify({ ...read(recordFile()), files: [] }));
      const file = inProject(`.claude/${rel}`);
      addRecorded(plugin, rel, `${path.basename(rel)}\n`);
      gatesOff();
      const kept = cli('uninstall', '--apply');
      assert.equal(kept.status, 1, `${plugin} ${rel}: ${kept.all}`);
      assert.equal(unsafe(kept.out).length, 1, kept.out);
      assert.ok(fs.existsSync(file), `${plugin} ${rel} must stay`);
      fs.rmSync(file);
      const absent = cli('repair', '--apply');
      assert.equal(absent.status, 1, absent.all);
      assert.equal(fs.existsSync(file), false, `${plugin} ${rel} must not be created`);
    }
  });

  test('the refusal says when the plugin is not installed in this release', () => {
    addRecorded('emberdoor-pmo', 'agents/only-old.md', 'only-old.md\n');
    assert.match(cli('repair').out, new RegExp(`emberdoor-pmo ${V.replaceAll('.', '\\.')} is not installed`));
  });
});

describe('packs list with no pack to show', () => {
  const list = (enabled, ...more) => {
    dir = fs.mkdtempSync(path.join(top, 'project-'));
    write(inProject('.claude/settings.json'), JSON.stringify({ enabledPlugins: enabled }));
    return cli('packs', 'list', ...more);
  };
  const CORE_ONLY = { 'emberdoor-core@emberdoor': true };

  test('names the installed plugin that has packs but is not enabled', () => {
    const r = list(CORE_ONLY);
    assert.equal(r.status, 2);
    assert.match(r.err, /No enabled plugin has packs/);
    assert.match(r.err, /emberdoor-legal is installed but not enabled/);
  });
  test('names the plugin to install when none is there', (t) => {
    const legal = path.join(cache, 'emberdoor', 'emberdoor-legal');
    fs.renameSync(legal, path.join(top, 'away'));
    t.after(() => fs.renameSync(path.join(top, 'away'), legal));
    const r = list(CORE_ONLY);
    assert.equal(r.status, 2);
    assert.match(r.err, /install and enable emberdoor-legal/i);
  });
  test('--json keeps standard output as JSON', () => {
    const r = list(CORE_ONLY, '--json');
    assert.equal(r.status, 2);
    assert.deepEqual(JSON.parse(r.out), { packs: [], problems: [] });
    assert.match(r.err, /No enabled plugin has packs/);
  });
  test('says nothing more when there are packs', () => {
    const r = list({ ...CORE_ONLY, 'emberdoor-legal@emberdoor': true });
    assert.equal(r.status, 0, r.all);
    assert.equal(r.err, '');
    assert.match(r.out, /jurisdiction\/it/);
  });
});
