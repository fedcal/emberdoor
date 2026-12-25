// Hook integrity manifest (ROADMAP M07, idea 4 of §4.3).
//
// `hooks/integrity.json` pins a sha256 for every file a plugin's hooks execute and for every
// `hooks.json` entry. These tests pin three things: a single changed byte in any covered file is
// named; a Windows CRLF checkout of an unchanged tree still matches; and the validator, run on a
// copy of this repository, fails naming the edited hook script. No test edits the real tree —
// other suites spawn the real hook scripts in parallel.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import {
  hashText, buildManifest, checkIntegrity, coveredFiles, MANIFEST,
  compareToCommitted, readCommittedManifest, writeManifest,
} from '../lib/integrity.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const PLUGINS = path.join(REPO, 'plugins');
const HOOKED = fs.readdirSync(PLUGINS).filter((p) => fs.existsSync(path.join(PLUGINS, p, 'hooks', 'hooks.json')));

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (prefix) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); temps.push(d); return d; };

/** Copy a plugin, without its tests, into a throwaway directory. */
function copyPlugin(name) {
  const dest = path.join(tmp('integrity-'), name);
  fs.cpSync(path.join(PLUGINS, name), dest, {
    recursive: true,
    filter: (src) => path.basename(src) !== 'test',
  });
  return dest;
}

/** Change one byte that is not part of a line ending. */
function flipOneByte(file) {
  const buf = fs.readFileSync(file);
  let i = Math.floor(buf.length / 2);
  while (buf[i] === 0x0a || buf[i] === 0x0d) i += 1;
  buf[i] = buf[i] === 0x41 ? 0x42 : 0x41;
  fs.writeFileSync(file, buf);
}

describe('hashText is line-ending independent and byte-exact otherwise', () => {
  test('LF and CRLF versions of the same text hash identically', () => {
    assert.equal(hashText(Buffer.from('a\nb\n')), hashText(Buffer.from('a\r\nb\r\n')));
  });
  test('any other single-byte change changes the hash', () => {
    assert.notEqual(hashText(Buffer.from('a\nb\n')), hashText(Buffer.from('a\nc\n')));
  });
  test('non-UTF-8 bytes are hashed losslessly', () => {
    assert.notEqual(hashText(Buffer.from([0xff, 0x0a])), hashText(Buffer.from([0xfe, 0x0a])));
  });
});

describe('the committed manifests are current', () => {
  for (const name of HOOKED) {
    test(`${name}: hooks/${MANIFEST} matches the tree`, () => {
      const r = checkIntegrity(path.join(PLUGINS, name));
      assert.equal(r.status, 'match', r.problems.map((p) => `${p.file}: ${p.message}`).join('\n'));
    });
  }

  test('coverage includes hooks.json, every wired script and what those scripts import', () => {
    const files = coveredFiles(path.join(PLUGINS, 'emberdoor-core')).files;
    for (const f of ['hooks/hooks.json', 'hooks/guard-bash.mjs', 'hooks/guard-write.mjs', 'lib/emberdoor.mjs']) {
      assert.ok(files.includes(f), `${f} must be covered; got ${files.join(', ')}`);
    }
    assert.ok(!files.includes(`hooks/${MANIFEST}`), 'the manifest cannot hash itself');
  });

  test('regenerating is idempotent: no timestamp, sorted keys', () => {
    const root = path.join(PLUGINS, 'emberdoor-core');
    const onDisk = fs.readFileSync(path.join(root, 'hooks', MANIFEST), 'utf8');
    assert.equal(JSON.stringify(buildManifest(root, { repoRoot: REPO }), null, 2) + '\n', onDisk);
  });
});

describe('a single changed byte in any covered file is named', () => {
  for (const name of HOOKED) {
    test(`${name}: every covered file`, () => {
      const pristine = copyPlugin(name);
      const { files } = coveredFiles(pristine);
      assert.ok(files.length > 1);
      for (const rel of files) {
        const root = copyPlugin(name);
        flipOneByte(path.join(root, rel));
        const r = checkIntegrity(root);
        assert.equal(r.status, 'drift', `${rel}: expected drift`);
        assert.ok(r.problems.some((p) => p.file === rel), `${rel} must be named; got ${JSON.stringify(r.problems)}`);
      }
    });
  }
});

describe('a CRLF checkout of an unchanged tree still matches', () => {
  test('every covered file rewritten with CRLF line endings', () => {
    const root = copyPlugin('emberdoor-core');
    for (const rel of coveredFiles(root).files) {
      const file = path.join(root, rel);
      fs.writeFileSync(file, fs.readFileSync(file, 'latin1').replace(/\r?\n/g, '\r\n'), 'latin1');
    }
    assert.equal(checkIntegrity(root).status, 'match');
  });
});

describe('staleness has three shapes, each named', () => {
  test('missing manifest: could-not-measure, never match', () => {
    const root = copyPlugin('emberdoor-core');
    fs.rmSync(path.join(root, 'hooks', MANIFEST));
    const r = checkIntegrity(root);
    assert.equal(r.status, 'could-not-measure');
    assert.match(r.problems[0].message, /absent/);
  });

  test('unparseable manifest: could-not-measure', () => {
    const root = copyPlugin('emberdoor-core');
    fs.writeFileSync(path.join(root, 'hooks', MANIFEST), '{"files": ');
    assert.equal(checkIntegrity(root).status, 'could-not-measure');
  });

  test('a new script in hooks/ that the manifest does not list', () => {
    const root = copyPlugin('emberdoor-core');
    fs.writeFileSync(path.join(root, 'hooks', 'sneaky.mjs'), 'process.exit(0);\n');
    const r = checkIntegrity(root);
    assert.equal(r.status, 'drift');
    assert.ok(r.problems.some((p) => p.file === 'hooks/sneaky.mjs' && /not in/.test(p.message)));
  });

  test('a listed file that no longer exists', () => {
    const root = copyPlugin('emberdoor-core');
    fs.rmSync(path.join(root, 'hooks', 'session-end.mjs'));
    const r = checkIntegrity(root);
    assert.equal(r.status, 'drift');
    assert.ok(r.problems.some((p) => p.file === 'hooks/session-end.mjs'));
  });

  test('a hooks.json entry whose matcher changed is named by event', () => {
    const root = copyPlugin('emberdoor-core');
    const file = path.join(root, 'hooks', 'hooks.json');
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
    cfg.hooks.PreToolUse[0].matcher = 'Bash|PowerShell';
    fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
    const r = checkIntegrity(root);
    assert.equal(r.status, 'drift');
    assert.ok(r.problems.some((p) => /PreToolUse#0\.0/.test(p.file)), JSON.stringify(r.problems));
  });

  test('a plugin with no hooks.json has nothing to measure and is not an error', () => {
    const root = tmp('integrity-nohooks-');
    assert.equal(checkIntegrity(root).status, 'no-hooks');
  });
});

describe('validate-assets fails naming the edited hook script (exit criterion)', () => {
  /** A copy of the repository with everything the validator reads, and nothing heavy. */
  function copyRepo() {
    const dest = tmp('integrity-repo-');
    const skip = new Set(['.git', 'node_modules', 'dist', '.astro', 'worktrees']);
    fs.cpSync(REPO, dest, { recursive: true, filter: (src) => !skip.has(path.basename(src)) });
    return dest;
  }
  const validate = (root) => spawnSync(process.execPath, [path.join(root, 'scripts', 'validate-assets.mjs')], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });

  test('clean copy passes; one byte in guard-claims.mjs fails with the file named', () => {
    const root = copyRepo();
    const clean = validate(root);
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);
    // The copy has no .git: the HEAD comparison degrades to a distinct warning, never an error.
    assert.match(clean.stdout, /no git repository, so the manifest could not be compared with HEAD/);

    flipOneByte(path.join(root, 'plugins', 'emberdoor-growth', 'hooks', 'guard-claims.mjs'));
    const r = validate(root);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /plugins[\\/]emberdoor-growth[\\/]hooks[\\/]guard-claims\.mjs: hook integrity drift/);
    assert.match(r.stdout, /node scripts\/hook-integrity\.mjs --write/);
  });

  test('a regenerated manifest passes but is reported as changed in the working tree', (t) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
    const git = (cwd, ...args) => spawnSync('git', [
      '-c', 'user.email=test@example.invalid', '-c', 'user.name=test', '-c', 'commit.gpgsign=false',
      '-c', 'core.hooksPath=/dev/null', ...args,
    ], { cwd, env, encoding: 'utf8' });
    const root = copyRepo();
    if (git(root, 'init', '-q').status !== 0) { t.skip('git is not available'); return; }
    assert.equal(git(root, 'add', '-A').status, 0);
    assert.equal(git(root, 'commit', '-q', '-m', 'base').status, 0);
    flipOneByte(path.join(root, 'plugins', 'emberdoor-core', 'hooks', 'session-end.mjs'));
    const write = spawnSync(process.execPath, [path.join(root, 'scripts', 'hook-integrity.mjs'), '--write'], { cwd: root, encoding: 'utf8' });
    assert.equal(write.status, 0, write.stdout + write.stderr);
    const r = validate(root);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /emberdoor-core[\\/]hooks[\\/]integrity\.json: hook integrity: manifest changed in working tree — 1 pin\(s\) differ from HEAD \(files:hooks\/session-end\.mjs\)/);
  });

  test('the regeneration script brings a drifted copy back to clean', () => {
    const root = copyRepo();
    flipOneByte(path.join(root, 'plugins', 'emberdoor-core', 'hooks', 'session-end.mjs'));
    const check = spawnSync(process.execPath, [path.join(root, 'scripts', 'hook-integrity.mjs')], { cwd: root, encoding: 'utf8' });
    assert.equal(check.status, 1, check.stdout);
    assert.match(check.stdout, /emberdoor-core\/hooks\/session-end\.mjs: drift/);
    const write = spawnSync(process.execPath, [path.join(root, 'scripts', 'hook-integrity.mjs'), '--write'], { cwd: root, encoding: 'utf8' });
    assert.equal(write.status, 0, write.stdout + write.stderr);
    assert.equal(validate(root).status, 0);
  });
});

describe('the checker is pinned, and a match is only as good as its anchor (M07 review)', () => {
  const core = () => path.join(PLUGINS, 'emberdoor-core');

  test('coverage includes the checker library and the doctor check, with what they import', () => {
    const files = coveredFiles(core()).files;
    for (const f of ['lib/integrity.mjs', 'lib/doctor-checks.mjs']) assert.ok(files.includes(f), `${f} must be covered`);
  });

  test('the repository checker script is pinned under checkers, repository-relative', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(core(), 'hooks', MANIFEST), 'utf8'));
    assert.ok(manifest.checkers?.['scripts/hook-integrity.mjs'], JSON.stringify(manifest.checkers));
    assert.equal(manifest.checkers['scripts/hook-integrity.mjs'],
      hashText(fs.readFileSync(path.join(REPO, 'scripts', 'hook-integrity.mjs'))));
  });

  test('an edited checker script is drift when the repository is known, unmeasured when it is not', () => {
    const repo = tmp('integrity-checker-');
    const root = path.join(repo, 'plugins', 'emberdoor-core');
    fs.cpSync(core(), root, { recursive: true, filter: (src) => path.basename(src) !== 'test' });
    fs.mkdirSync(path.join(repo, 'scripts'));
    fs.copyFileSync(path.join(REPO, 'scripts', 'hook-integrity.mjs'), path.join(repo, 'scripts', 'hook-integrity.mjs'));
    assert.equal(checkIntegrity(root, { repoRoot: repo }).status, 'match');

    flipOneByte(path.join(repo, 'scripts', 'hook-integrity.mjs'));
    const r = checkIntegrity(root, { repoRoot: repo });
    assert.equal(r.status, 'drift');
    assert.ok(r.problems.some((p) => p.file === '../../scripts/hook-integrity.mjs' && /checker/.test(p.message)), JSON.stringify(r.problems));

    const installed = checkIntegrity(root);
    assert.equal(installed.status, 'match');
    assert.deepEqual(installed.unmeasured, ['scripts/hook-integrity.mjs']);
  });

  test('compareToCommitted names every re-pinned key and each absence distinctly', () => {
    const base = { algorithm: 'sha256', files: { 'hooks/a.mjs': '1', 'hooks/b.mjs': '2' }, entries: { 'X#0.0': '9' } };
    const text = (o) => JSON.stringify(o);
    assert.deepEqual(compareToCommitted(text(base), { text: text(base) }), { status: 'same', changed: [] });
    const now = { ...base, files: { 'hooks/a.mjs': '1', 'hooks/b.mjs': '3', 'hooks/c.mjs': '4' } };
    assert.deepEqual(compareToCommitted(text(now), { text: text(base) }),
      { status: 'changed', changed: ['files:hooks/b.mjs', 'files:hooks/c.mjs (new)'] });
    assert.equal(compareToCommitted(text(base), { absent: 'not-in-head' }).status, 'not-committed');
    assert.equal(compareToCommitted(text(base), { absent: 'no-head' }).status, 'not-committed');
    assert.equal(compareToCommitted(text(base), { absent: 'no-git' }).status, 'no-git');
    assert.equal(compareToCommitted('{', { text: text(base) }).status, 'unreadable');
  });

  test('regenerating after a hook edit yields match, and the HEAD comparison still names the file', (t) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
    const git = (cwd, ...args) => spawnSync('git', [
      '-c', 'user.email=test@example.invalid', '-c', 'user.name=test', '-c', 'commit.gpgsign=false',
      '-c', 'core.hooksPath=/dev/null', ...args,
    ], { cwd, env, encoding: 'utf8' });
    const repo = tmp('integrity-head-');
    if (git(repo, 'init', '-q').status !== 0) { t.skip('git is not available'); return; }
    const root = path.join(repo, 'plugins', 'emberdoor-core');
    fs.cpSync(core(), root, { recursive: true, filter: (src) => path.basename(src) !== 'test' });

    assert.deepEqual(readCommittedManifest(root), { absent: 'no-head' });
    assert.equal(git(repo, 'add', '-A').status, 0);
    assert.equal(git(repo, 'commit', '-q', '-m', 'release').status, 0);
    const manifestFile = path.join(root, 'hooks', MANIFEST);
    assert.equal(compareToCommitted(fs.readFileSync(manifestFile, 'utf8'), readCommittedManifest(root)).status, 'same');

    flipOneByte(path.join(root, 'hooks', 'session-end.mjs'));
    writeManifest(root);
    assert.equal(checkIntegrity(root).status, 'match', 'the self-attesting manifest cannot see the edit');
    const cmp = compareToCommitted(fs.readFileSync(manifestFile, 'utf8'), readCommittedManifest(root));
    assert.equal(cmp.status, 'changed');
    assert.ok(cmp.changed.includes('files:hooks/session-end.mjs'), JSON.stringify(cmp.changed));

    const outside = tmp('integrity-nogit-');
    fs.mkdirSync(path.join(outside, 'hooks'));
    assert.deepEqual(readCommittedManifest(outside), { absent: 'no-git' });
  });
});
