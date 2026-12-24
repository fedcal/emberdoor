/**
 * A repository's own configuration can name programs that git starts: a file monitor, filters,
 * hooks, a signature checker, a transport. In a project that arrives as an archive, `.git/config`
 * is the sender's. No git call of Foundry's may start one of them.
 *
 * The program used here only appends a line to a marker file in a temporary folder. Each case first
 * runs plain git as a control: where this git does not start the program, the case is skipped, so a
 * pass always means "git would have, Foundry did not".
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/foundry.mjs';
import { readCommittedManifest } from '../lib/integrity.mjs';
import { checkoutInfo } from '../lib/worktrees.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
function tempDir(label) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `foundry-git-${label}-`)));
  made.push(dir);
  return dir;
}
const HOME = tempDir('home');
function environment() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  for (const k of ['CLAUDE_PROJECT_DIR', 'FOUNDRY_PROJECT_DIR', 'FOUNDRY_PROFILES_DIR']) delete env[k];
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
  fs.writeFileSync(path.join(root, '.foundry', 'config.json'), '{}');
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
    const r = spawnSync(process.execPath, [path.join(CORE, 'bin', 'foundry.mjs'), 'models', 'audit', '--agents', path.join(p.root, 'agents'), '--diff', 'HEAD'],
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

test('every git call of the plugins goes through lib/safe-git.mjs, and none reads the working tree', () => {
  const plugins = path.join(CORE, '..');
  const sources = fs.readdirSync(plugins, { recursive: true }).map(String)
    .filter((f) => f.endsWith('.mjs') && !/(^|[\\/])(test|evals|node_modules)[\\/]/.test(f) && path.basename(f) !== 'safe-git.mjs');
  assert.ok(sources.length > 50);
  for (const f of sources) {
    const text = fs.readFileSync(path.join(plugins, f), 'utf8');
    assert.doesNotMatch(text, /(?:spawn|spawnSync|execFile|execFileSync|exec|execSync|findProgram)\(\s*['"`]git\b/, `${f} starts git itself`);
    assert.doesNotMatch(text, /\b(?:runGit\(\w+, |git\()\[\s*'(?:status|diff|add|checkout|stash|fetch|pull|ls-remote)'/, `${f} runs a git command that can start a program`);
  }
});
