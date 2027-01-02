/**
 * A repository's own configuration can name programs that git starts: a file monitor, filters,
 * hooks, a signature checker, a transport. In a project that arrives as an archive, `.git/config`
 * is the sender's. No git call of Emberdoor's may start one of them.
 *
 * The program used here only appends a line to a marker file in a temporary folder. Each case first
 * runs plain git as a control: where this git does not start the program, the case is skipped, so a
 * pass always means "git would have, Emberdoor did not".
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { readCommittedManifest } from '../lib/integrity.mjs';
import { checkoutInfo } from '../lib/worktrees.mjs';
import { gitState } from '../lib/receipt-build.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
function tempDir(label) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-git-${label}-`)));
  made.push(dir);
  return dir;
}
const HOME = tempDir('home');
function environment() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  for (const k of ['CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR', 'EMBERDOOR_PROFILES_DIR']) delete env[k];
  return { ...env, HOME, USERPROFILE: HOME, XDG_CONFIG_HOME: HOME, AI_AGENT: SUPPORTED_AI_AGENT };
}
const git = (cwd, args, opts = {}) => execFileSync('git', args, { cwd, encoding: 'utf8', env: environment(), stdio: ['pipe', 'pipe', 'ignore'], ...opts }).trim();
const plainGit = (cwd, args) => spawnSync('git', args, { cwd, env: environment(), stdio: 'ignore' });
const posix = (p) => p.replaceAll('\\', '/');

/** A committed project, and a program that says it ran. */
function project() {
  const root = tempDir('project');
  const marker = path.join(tempDir('marker'), 'ran');
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.name', 'Test']);
  git(root, ['config', 'user.email', 'test@example.invalid']);
  // After a commit git tidies `.git` up in the background, while a test may be copying it.
  git(root, ['config', 'maintenance.auto', 'false']);
  git(root, ['config', 'gc.auto', '0']);
  ensureDirs(root);
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}');
  fs.writeFileSync(path.join(root, 'a.txt'), 'text\n');
  const program = path.join(path.dirname(marker), 'program.sh');
  fs.writeFileSync(program, `#!/bin/sh\necho ran >> '${posix(marker)}'\nexit 1\n`, { mode: 0o755 });
  const commit = () => { git(root, ['add', '-A']); git(root, ['commit', '-q', '-m', 'first']); };
  const ran = () => { const yes = fs.existsSync(marker); fs.rmSync(marker, { force: true }); return yes; };
  return { root, program: posix(program), commit, ran, set: (k, v) => git(root, ['config', k, v]) };
}
/** Make git read the file again: its date differs from the one in the index. */
const touch = (file) => fs.utimesSync(file, new Date(1e12), new Date(1e12));

const SESSION_START = path.join(CORE, 'hooks', 'session-start.mjs');
function sessionStart(cwd) {
  const r = spawnSync(process.execPath, [SESSION_START], { cwd, encoding: 'utf8', env: environment(),
    input: JSON.stringify({ cwd, hook_event_name: 'SessionStart', source: 'startup', session_id: 'git-programs' }) });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
}

function filtered(p, name, key) {
  fs.writeFileSync(path.join(p.root, '.gitattributes'), `a.txt filter=${name}\n`);
  p.commit();
  p.set(`filter.${name}.${key}`, p.program);
  p.set(`filter.${name}.required`, 'true');
  touch(path.join(p.root, 'a.txt'));
}
/** A partial clone with the object `spec` missing: git asks the remote for it. */
function incomplete(p, spec, settings) {
  p.commit();
  const id = git(p.root, ['rev-parse', spec]);
  const file = path.join(p.root, '.git', 'objects', id.slice(0, 2), id.slice(2));
  fs.chmodSync(file, 0o644);
  fs.rmSync(file);
  for (const [k, v] of Object.entries({ 'core.repositoryformatversion': '1', 'extensions.partialClone': 'origin', 'remote.origin.promisor': 'true', ...settings })) p.set(k, v);
}
const localRemote = (p) => ({ 'remote.origin.url': posix(p.root), 'remote.origin.uploadpack': p.program });

const STATUS = ['status', '--porcelain'];
const LOG = ['log', '-1', '--format=%h %s'];
const CASES = [
  ['core.fsmonitor', STATUS, (p) => { p.commit(); p.set('core.fsmonitor', p.program); }],
  ['filter.<name>.clean', STATUS, (p) => filtered(p, 'x', 'clean')],
  ['filter.<name>.process', STATUS, (p) => filtered(p, 'x', 'process')],
  ['a filter with an equals sign in its name', STATUS, (p) => filtered(p, 'a=b', 'clean')],
  ['a filter in a file that .git/config includes', STATUS, (p) => {
    fs.writeFileSync(path.join(p.root, 'more.cfg'), `[FILTER "X"]\n\tCLEAN = ${p.program}\n\tprocess = ${p.program}\n`);
    fs.writeFileSync(path.join(p.root, '.gitattributes'), 'a.txt filter=X\n');
    p.commit();
    p.set('include.path', '../more.cfg');
    touch(path.join(p.root, 'a.txt'));
  }],
  ['a hook in .git/hooks', STATUS, (p) => {
    p.commit();
    fs.mkdirSync(path.join(p.root, '.git', 'hooks'), { recursive: true });
    fs.copyFileSync(p.program, path.join(p.root, '.git', 'hooks', 'post-index-change'));
    touch(path.join(p.root, 'a.txt'));
  }],
  ['core.hooksPath', STATUS, (p) => {
    fs.mkdirSync(path.join(p.root, 'tools'));
    fs.copyFileSync(p.program, path.join(p.root, 'tools', 'post-index-change'));
    p.commit();
    p.set('core.hooksPath', 'tools');
    touch(path.join(p.root, 'a.txt'));
  }],
  ['a filter in a submodule', STATUS, (p) => {
    const sub = path.join(p.root, 'sub');
    fs.mkdirSync(sub);
    git(sub, ['init', '-q']);
    fs.writeFileSync(path.join(sub, '.gitattributes'), 'b.txt filter=y\n');
    fs.writeFileSync(path.join(sub, 'b.txt'), 'text\n');
    git(sub, ['add', '-A']);
    git(sub, ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 'sub']);
    p.commit();
    git(sub, ['config', 'filter.y.clean', p.program]);
    touch(path.join(sub, 'b.txt'));
  }],
  ['gpg.program', LOG, (p) => {
    p.commit();
    const [head, ...body] = git(p.root, ['cat-file', 'commit', 'HEAD']).split('\n\n');
    const signed = `${head}\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----\n\n${body.join('\n\n')}\n`;
    git(p.root, ['update-ref', 'HEAD', git(p.root, ['hash-object', '-t', 'commit', '-w', '--stdin'], { input: signed })]);
    p.set('log.showSignature', 'true');
    p.set('gpg.program', p.program);
  }],
  ['the remote of a partial clone, for a missing commit', LOG, (p) => incomplete(p, 'HEAD', localRemote(p))],
  ['the remote of a partial clone, for a missing tree', STATUS, (p) => incomplete(p, 'HEAD^{tree}', localRemote(p))],
  ['core.sshCommand', LOG, (p) => incomplete(p, 'HEAD', { 'remote.origin.url': 'ssh://example.invalid/r', 'core.sshCommand': p.program })],
];

describe('session start starts no program that .git/config names', () => {
  for (const [name, command, prepare] of CASES) {
    test(name, (t) => {
      const [control, p] = [project(), project()];
      for (const one of [control, p]) { prepare(one); one.ran(); }
      plainGit(control.root, command);
      if (!control.ran()) return t.skip('this git does not start it');
      sessionStart(p.root);
      assert.equal(p.ran(), false, `session start ran the program named by ${name}`);
    });
  }

  test('the fixture leaves nothing running after a commit', () => {
    const p = project();
    const { status, stderr } = spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'x'], { cwd: p.root, encoding: 'utf8', env: { ...environment(), GIT_TRACE: '1' } });
    assert.equal(status, 0, stderr);
    assert.doesNotMatch(stderr, /maintenance run|gc --auto/);
  });

  test('a folder of a clone that is laid out as a repository is not taken for one', (t) => {
    const p = project();
    p.commit(); // so that git has a branch and a commit to say, and only the refusal can hide them
    const folder = path.join(p.root, 'package');
    fs.cpSync(path.join(p.root, '.git'), folder, { recursive: true });
    ensureDirs(folder);
    git(folder, ['config', '--file', path.join(folder, 'config'), 'core.bare', 'false']);
    git(folder, ['config', '--file', path.join(folder, 'config'), 'core.worktree', posix(folder)]);
    git(folder, ['config', '--file', path.join(folder, 'config'), 'core.fsmonitor', p.program]);
    plainGit(folder, STATUS);
    if (!p.ran()) return t.skip('this git does not start it');
    const said = sessionStart(folder);
    assert.equal(p.ran(), false);
    assert.doesNotMatch(said, /## Repository/);
  });
});

describe('session start still says where the repository is', () => {
  test('branch and last commit, in a plain checkout and in a linked worktree', () => {
    const p = project();
    p.commit();
    assert.match(sessionStart(p.root), /branch `main` · last commit [0-9a-f]+ first/);
    const other = path.join(tempDir('worktree'), 'other');
    git(p.root, ['worktree', 'add', '-q', '-b', 'side', other]);
    ensureDirs(other);
    assert.match(sessionStart(other), /branch `side` · last commit [0-9a-f]+ first/);
  });
});

describe('the other git calls', () => {
  test('models audit --diff, for a missing commit', (t) => {
    const [control, p] = [project(), project()];
    for (const one of [control, p]) {
      fs.mkdirSync(path.join(one.root, 'agents'));
      fs.writeFileSync(path.join(one.root, 'agents', 'one.md'), '---\nname: one\ndescription: x\nmodel: sonnet\n---\ntext\n');
      incomplete(one, 'HEAD', localRemote(one));
      one.ran();
    }
    plainGit(control.root, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']);
    if (!control.ran()) return t.skip('this git does not start it');
    const r = spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'models', 'audit', '--agents', path.join(p.root, 'agents'), '--diff', 'HEAD'],
      { cwd: p.root, encoding: 'utf8', env: environment() });
    assert.equal(p.ran(), false);
    assert.equal(r.status, 2, 'could not measure, not a pass');
  });

  test('the committed hook manifest, for a missing commit', (t) => {
    const p = project();
    fs.mkdirSync(path.join(p.root, 'hooks'));
    fs.writeFileSync(path.join(p.root, 'hooks', 'integrity.json'), '{}');
    p.commit();
    assert.deepEqual(readCommittedManifest(p.root), { text: '{}' }, 'read when nothing is missing');
    fs.writeFileSync(path.join(p.root, 'a.txt'), 'second\n');
    incomplete(p, 'HEAD', localRemote(p));
    plainGit(p.root, ['cat-file', '-e', 'HEAD:./hooks/integrity.json']);
    if (!p.ran()) return t.skip('this git does not start it');
    assert.ok(readCommittedManifest(p.root).absent);
    assert.equal(p.ran(), false);
  });

  test('the list of checkouts names the branch and starts nothing', () => {
    const p = project();
    filtered(p, 'x', 'clean');
    for (const [k, v] of Object.entries({ 'core.fsmonitor': p.program, 'core.pager': p.program, 'pager.worktree': p.program, 'core.sshCommand': p.program })) p.set(k, v);
    p.ran();
    assert.equal(checkoutInfo(p.root).branch, 'main');
    assert.equal(p.ran(), false);
  });
});

describe('the review scripts of emberdoor-workflow', () => {
  const script = (p, name, args) => spawnSync(process.execPath, [path.join(CORE, '..', 'emberdoor-workflow', 'scripts', name), ...args], { cwd: p.root, encoding: 'utf8', env: environment() });

  for (const [name, command, prepare] of CASES) {
    test(`review-package: ${name}`, (t) => {
      const [control, p] = [project(), project()];
      const bases = [control, p].map((one) => {
        git(one.root, ['commit', '-q', '--allow-empty', '-m', 'base']);
        const base = git(one.root, ['rev-parse', 'HEAD']);
        prepare(one);
        one.ran();
        return base;
      });
      plainGit(control.root, command);
      if (!control.ran()) return t.skip('this git does not start it');
      const r = script(p, 'review-package.mjs', [bases[1], 'HEAD']);
      assert.equal(p.ran(), false, `ran the program named by ${name}`);
      if (/^(filter|a filter with|a filter in a file)/.test(name)) {
        assert.equal(r.status, 0, r.stderr);
        assert.match(fs.readFileSync(r.stdout.split('\n')[0], 'utf8'), /NOT REVIEWED: uncommitted changes, if any\. They were not counted/);
      }
    });
  }

  test('review-package still counts when only the account of the person names a filter', () => {
    const p = project();
    git(p.root, ['commit', '-q', '--allow-empty', '-m', 'base']);
    p.commit();
    git(p.root, ['config', '--global', 'filter.mine.clean', 'cat']);
    fs.writeFileSync(path.join(p.root, 'a.txt'), 'changed\n');
    const r = script(p, 'review-package.mjs', ['HEAD^', 'HEAD']);
    fs.rmSync(path.join(HOME, '.gitconfig'), { force: true });
    fs.rmSync(path.join(HOME, 'git'), { recursive: true, force: true });
    assert.match(fs.readFileSync(r.stdout.split('\n')[0], 'utf8'), /NOT REVIEWED: 1 uncommitted path/);
  });

  test('review-package writes nothing through a linked state folder', (t) => {
    const p = project();
    git(p.root, ['commit', '-q', '--allow-empty', '-m', 'base']);
    p.commit();
    const other = tempDir('other');
    const at = path.join(p.root, '.emberdoor', 'scratch');
    fs.rmSync(at, { recursive: true, force: true });
    try { fs.symlinkSync(other, at, process.platform === 'win32' ? 'junction' : 'dir'); } catch { return t.skip('no links here'); }
    const r = script(p, 'review-package.mjs', ['HEAD^', 'HEAD']);
    assert.equal(r.status, 2, r.stdout);
    assert.deepEqual(fs.readdirSync(other), []);
  });

  for (const [name, attributes, key] of [['of one kind of file', 'a.txt merge=x\n', 'merge.x.driver'], ['for every file', null, 'merge.all.driver']]) {
    test(`review-status: a merge program ${name}`, (t) => {
      const p = project();
      const text = (first, last) => `${[first, '2', '3', '4', '5', '6', '7', '8', last].join('\n')}\n`;
      const save = (body) => { fs.writeFileSync(path.join(p.root, 'a.txt'), body); p.commit(); return git(p.root, ['rev-parse', 'HEAD']); };
      if (attributes) fs.writeFileSync(path.join(p.root, '.gitattributes'), attributes);
      const base = save(text('1', '9'));
      git(p.root, ['checkout', '-q', '-b', 'feat']);
      const feat = save(text('feat', '9'));
      git(p.root, ['checkout', '-q', 'main']);
      const main = save(text('1', 'main'));
      git(p.root, ['checkout', '-q', 'feat']);
      git(p.root, ['merge', '-q', '--no-edit', 'main']);
      const merged = git(p.root, ['rev-parse', 'HEAD']);
      const round = path.join(tempDir('round'), `feat-${feat.slice(0, 7)}`);
      fs.mkdirSync(round);
      const review = path.join(round, 'code-reviewer.json');
      fs.writeFileSync(review, JSON.stringify({ schema: 'review.v2', author: { kind: 'reviewer', name: 'r' }, base, head: feat, mergeVerdict: 'ready', findings: [], declinedToJudge: [] }));
      const args = ['--head', merged, '--base', 'main', review];
      const before = script(p, 'review-status.mjs', args);
      assert.equal(before.status, 0, before.stdout + before.stderr);

      p.set(key, p.program);
      if (!attributes) p.set('merge.default', 'all');
      plainGit(p.root, ['merge-tree', '--write-tree', feat, main]);
      if (!p.ran()) return t.skip('this git does not start it');
      const r = script(p, 'review-status.mjs', args);
      assert.equal(p.ran(), false);
      assert.equal(r.status, 2, 'could not tell, not a pass');
      assert.match(r.stderr, /name a merge program, which is not started/);
    });
  }
});

describe('the verification receipt reads git without starting a program the project names', () => {
  for (const [what, key, attributes] of [['a file monitor', 'core.fsmonitor', null], ['a filter', 'filter.x.clean', 'a.txt filter=x\n']]) {
    test(what, (t) => {
      const p = project();
      if (attributes) fs.writeFileSync(path.join(p.root, '.gitattributes'), attributes);
      p.commit();
      const head = git(p.root, ['rev-parse', 'HEAD']);
      p.set(key, p.program);
      const edited = () => fs.writeFileSync(path.join(p.root, 'a.txt'), 'next\n');
      edited();
      plainGit(p.root, ['status']);
      if (!p.ran()) return t.skip('this git does not start it');
      edited();
      const state = gitState(p.root);
      assert.equal(p.ran(), false);
      assert.equal(state.commit, head);
      if (attributes) assert.match(state.limitations.join(' '), /name a filter program/);
      else assert.deepEqual(state.changedFiles, ['a.txt']);
    });
  }
});

/** The arguments of every `diff` and `diff-tree` in a source, with the lists that they take from a constant of the file put in. */
function diffCallsIn(text) {
  const lists = Object.fromEntries([...text.matchAll(/^const (\w+) = \[([^\]]*)\];/gm)].map((m) => [m[1], m[2]]));
  return [...text.matchAll(/\bgit\(\[\s*('diff(?:-tree)?'[^\]]*)\]/g)].map((m) => m[1].replace(/\.\.\.(\w+)/g, (all, name) => lists[name] ?? all));
}

test('every git call of the plugins goes through lib/safe-git.mjs, and none reads the working tree', () => {
  const plugins = path.join(CORE, '..');
  const sources = fs.readdirSync(plugins, { recursive: true }).map(String)
    .filter((f) => f.endsWith('.mjs') && !/(^|[\\/])(test|evals|node_modules)[\\/]/.test(f) && path.basename(f) !== 'safe-git.mjs');
  assert.ok(sources.length > 50);
  for (const f of sources) {
    const text = fs.readFileSync(path.join(plugins, f), 'utf8');
    assert.doesNotMatch(text, /(?:spawn|spawnSync|execFile|execFileSync|exec|execSync|findProgram)\(\s*['"`]git\b/, `${f} starts git itself`);
    const risky = [...text.matchAll(/\b(?:runGit\(\w+, \[|git\(\[?)\s*'(status|diff|diff-tree|diff-index|diff-files|add|checkout|stash|fetch|pull|ls-remote|merge|merge-tree)'/g)].map((m) => m[1]);
    const allowed = { 'receipt-build.mjs': ['status'], 'review-package.mjs': ['status'], 'review-status.mjs': ['merge-tree'], 'diff.mjs': ['diff-tree', 'diff', 'diff-tree'], 'record-git.mjs': ['diff-tree'] }[path.basename(f)] ?? [];
    // git reaches nothing outside the disk (GIT_ALLOW_PROTOCOL=none) except through the one file that asks about the settings and the address.
    if (path.basename(f) !== 'reach-remote.mjs') assert.doesNotMatch(text, /GIT_ALLOW_PROTOCOL/, `${f} opens a way to a remote`);
    assert.deepEqual(risky, allowed, `${f} runs a git command that can start a program`);
    // `diff` starts a diff program or a converter on its own, `diff-tree` only when it is told to. Nobody tells it, nor `cat-file`.
    assert.doesNotMatch(text, /'--(?:ext-diff|textconv|filters)'/, `${f} asks git to start a program`);
    if (/^(diff|record-git)\.mjs$/.test(path.basename(f))) {
      const calls = diffCallsIn(text);
      assert.equal(calls.length, allowed.length, `${f}: every diff call was found`);
      for (const call of calls) for (const flag of ["'--no-ext-diff'", "'--no-textconv'"]) assert.ok(call.includes(flag), `${f}: ${flag} is missing in ${call}`);
    }
    // Two objects compared by id read no file, so there is no filter to ask about; the plugin's git-settings.test.mjs proves it.
    if (allowed.includes('diff')) {
      assert.match(text, /^const OBJECT = \/\^\[0-9a-f\]\{40,64\}\$\/;$/m, `${f}: what an id is`);
      assert.match(text, /^const isObject = \(id\) => OBJECT\.test\(id\) &&/m, `${f} knows an id from a path`);
      assert.match(text, /if \(!\[from, to\]\.every\(isObject\)\) return null;\n\s*const r = git\(\['diff', [^\]]*, from, to\]/, `${f} compares objects only, and looks at the ids right before`);
    } else if (allowed.every((c) => c === 'diff-tree')) continue; // two commits or trees: it reads no file either
    else if (allowed.length) assert.match(text, /if \(namedByProject\(/, `${f} asks first`);
  }
});
