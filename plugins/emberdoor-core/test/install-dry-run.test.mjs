/**
 * `node scripts/install.mjs --dry-run` (ROADMAP M95): it prints every file, hook and settings
 * edit a real run would make, and writes nothing.
 *
 * Two proofs per mode. The tree of the target is byte-identical before and after the dry run.
 * And the dry run is complete: a real run in an identical second target is compared with what the
 * dry run printed, so a file, a hook or a settings key the real run touches and the dry run does
 * not name fails the test. Every run is a real subprocess with a temporary HOME.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const INSTALL = path.join(REPO, 'scripts', 'install.mjs');
const TMP = fs.realpathSync.native(os.tmpdir());
const BUDGET_MS = 3000;

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tempDir = (prefix) => { const d = fs.mkdtempSync(path.join(TMP, prefix)); temps.push(d); return d; };
const HOME = tempDir('emberdoor-dry-home-');

/** A project that already has files of its own, so "append" and "merge" paths are exercised. */
function project({ own = true } = {}) {
  const dir = tempDir('emberdoor-dry-');
  fs.mkdirSync(path.join(dir, '.git'));
  if (own) {
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '# Mine\n');
    fs.writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\n');
    fs.mkdirSync(path.join(dir, '.claude'));
    fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo', args: ['mine'] }] }] } }, null, 2));
  }
  return dir;
}

/** Every file and directory under `dir`, with a hash of each file: `.git` itself is left out. */
function tree(dir) {
  const out = new Map();
  const walk = (cur) => {
    for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, e.name);
      const rel = path.relative(dir, full).split(path.sep).join('/');
      if (rel === '.git') continue;
      if (e.isDirectory()) { out.set(`${rel}/`, 'dir'); walk(full); }
      else out.set(rel, crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex'));
    }
  };
  walk(dir);
  return out;
}

function install(target, extra) {
  const env = { ...process.env, HOME, USERPROFILE: HOME, APPDATA: path.join(HOME, 'AppData', 'Roaming'), XDG_CONFIG_HOME: path.join(HOME, '.config') };
  delete env.EMBERDOOR_PROJECT_DIR; delete env.CLAUDE_PROJECT_DIR;
  const r = spawnSync(process.execPath, [INSTALL, '--target', target, ...extra], { cwd: target, env, encoding: 'utf8', timeout: BUDGET_MS });
  return { code: r.status, out: `${r.stdout}`, err: `${r.stderr}` };
}

const MODES = [
  ['marketplace mode', ['--mode', 'marketplace', '--plugins', 'emberdoor-core,emberdoor-dev']],
  ['local mode', ['--mode', 'local', '--plugins', 'emberdoor-core,emberdoor-business']],
];

for (const [name, flags] of MODES) {
  describe(`install --dry-run, ${name}`, () => {
    for (const own of [true, false]) {
      test(`${own ? 'a project with its own files' : 'an empty project'}: the tree is unchanged, and everything a real run does was printed`, () => {
        const dryTarget = project({ own });
        const before = tree(dryTarget);
        const dry = install(dryTarget, [...flags, '--dry-run']);
        assert.equal(dry.code, 0, dry.out + dry.err);
        assert.deepEqual([...tree(dryTarget)], [...before], 'the dry run wrote something');
        assert.match(dry.out, /^Dry run: every line below is something a real run would do\. Nothing is written\.$/m);
        assert.match(dry.out, /^Dry run: nothing was written\.$/m);
        assert.doesNotMatch(dry.out, /^\s*(wrote|copied|created|updated) /m, 'a dry run never says it did something');

        const realTarget = project({ own });
        const start = tree(realTarget);
        const real = install(realTarget, flags);
        assert.equal(real.code, 0, real.out + real.err);
        const end = tree(realTarget);
        const touched = [...end.keys()].filter((rel) => end.get(rel) !== start.get(rel));
        assert.ok(touched.length > 3, 'the real run is expected to write files');

        // Every file the real run created or changed is named by the dry run.
        const unnamed = touched.filter((rel) => !rel.endsWith('/')).filter((rel) => !dry.out.includes(rel));
        assert.deepEqual(unnamed, [], 'files the real run wrote and the dry run did not name');
        // Every directory the real run created is named, or holds a file that is.
        const lonely = touched.filter((rel) => rel.endsWith('/')).filter((rel) => !dry.out.includes(rel) && !touched.some((t) => t !== rel && !t.endsWith('/') && t.startsWith(rel)));
        assert.deepEqual(lonely, [], 'empty directories the real run created and the dry run did not name');

        // Every settings edit: each top-level key the real run changed, each hook it added.
        const read = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')); } catch { return {}; } };
        const was = own ? { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo', args: ['mine'] }] }] } } : {};
        const now = read(realTarget);
        for (const key of Object.keys(now).filter((k) => JSON.stringify(now[k]) !== JSON.stringify(was[k]))) {
          const word = key === 'hooks' ? 'hook on ' : key;
          assert.ok(dry.out.includes(`+ ${word}`), `the real run changed settings "${key}" and the dry run printed no line for it`);
        }
        const ownKeys = new Set(Object.values(was.hooks || {}).flat().flatMap((e) => e.hooks.map((h) => JSON.stringify([h.command, h.args || []]))));
        const added = Object.entries(now.hooks || {}).flatMap(([event, entries]) => entries.flatMap((e) => (e.hooks || []).filter((h) => !ownKeys.has(JSON.stringify([h.command, h.args || []]))).map((h) => `+ hook on ${event}: ${[h.command, ...(h.args || [])].join(' ')}`)));
        const expected = added.map((line) => line.split(realTarget).join(dryTarget));
        for (const line of expected) assert.ok(dry.out.includes(line), `a hook the real run registered is not in the dry run: ${line}`);
        if (flags.includes('local')) assert.ok(expected.length > 5, 'local mode registers the hooks');
        for (const plugin of flags[flags.length - 1].split(',')) {
          if (flags.includes('marketplace')) assert.ok(dry.out.includes(`+ enabledPlugins: ${plugin}@emberdoor`));
        }
      });
    }

    test('a second dry run after a real install still writes nothing', () => {
      const target = project({ own: true });
      assert.equal(install(target, flags).code, 0);
      const before = tree(target);
      const dry = install(target, [...flags, '--dry-run']);
      assert.equal(dry.code, 0, dry.out + dry.err);
      assert.deepEqual([...tree(target)], [...before]);
    });
  });
}

const PROFILES = fs.readdirSync(path.join(REPO, 'plugins', 'emberdoor-core', 'profiles'), { withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.json') && e.name !== 'scales.json').map((e) => e.name.replace(/\.json$/, ''));

describe('install --dry-run with a profile prints what the real run does (issue #252)', () => {
  /** The block from "Not applied" to the end of the values it offers. */
  const withheld = (out) => {
    const lines = out.split('\n');
    const from = lines.findIndex((l) => l.startsWith('  Not applied ('));
    if (from === -1) return [];
    const length = lines.slice(from).findIndex((l) => !/^ {2}(?:Not applied|To apply| )/.test(l));
    return lines.slice(from, from + length);
  };
  const configured = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.emberdoor', 'config.json'), 'utf8'));
  const printed = (out) => {
    const lines = out.split('\n');
    const from = lines.indexOf('  would write .emberdoor/config.json');
    assert.notEqual(from, -1, out);
    const rest = lines.slice(from + 1);
    return Object.fromEntries(rest.slice(0, rest.findIndex((l) => !l.startsWith('    + '))).map((l) => { const m = /^ {4}\+ (\w+): (.*)$/.exec(l); return [m[1], JSON.parse(m[2])]; }));
  };

  const initialised = project({ own: false });
  assert.equal(install(initialised, []).code, 0);
  const INITIAL = configured(initialised);

  test('the profiles are found', () => assert.ok(PROFILES.length >= 5, PROFILES.join(', ')));

  for (const id of PROFILES) {
    test(`${id}: the same configuration keys and the same list of what is not applied`, () => {
      const [target, twin] = [project({ own: false }), project({ own: false })];
      const before = tree(target);
      const dry = install(target, ['--profile', id, '--dry-run']);
      assert.equal(dry.code, 0, dry.out + dry.err);
      assert.deepEqual([...tree(target)], [...before]);
      const real = install(twin, ['--profile', id]);
      assert.equal(real.code, 0, real.out + real.err);
      assert.deepEqual(withheld(dry.out), withheld(real.out));
      if (/would write \.emberdoor\/config\.json/.test(dry.out)) assert.deepEqual({ ...INITIAL, ...printed(dry.out) }, configured(twin));
      else assert.deepEqual(configured(twin), INITIAL);
    });
  }

  test('a project that already has a configuration is judged against its own file', () => {
    const [target, twin] = [project({ own: false }), project({ own: false })];
    for (const dir of [target, twin]) {
      fs.mkdirSync(path.join(dir, '.emberdoor'));
      fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), '{ "enforcement": "warn", "indexTokenBudget": 9000 }');
    }
    const dry = install(target, ['--profile', PROFILES[0], '--dry-run']);
    const real = install(twin, ['--profile', PROFILES[0]]);
    assert.equal(real.code, 0, real.out + real.err);
    assert.deepEqual(withheld(dry.out), withheld(real.out));
    assert.deepEqual({ enforcement: 'warn', indexTokenBudget: 9000, ...printed(dry.out) }, configured(twin));
  });
});
