/**
 * Git commands that rewrite the working tree, against a real repository, through the real
 * guard-bash (lib/git-tree-writes.mjs; security review of 2026-12-17).
 *
 * The gate asks git what a covered layer file would become and denies only a change: with no
 * edit to a layer, `git reset --hard` and `git checkout -- .` pass, because a gate that blocks
 * them gets switched off. The commands are only read by the hook, never executed: the
 * repository, its commits and its stashes are built here with plumbing commands.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { STATE_DIR, LOCAL_FILE } from '../lib/config-layers.mjs';
import { treeWrite } from '../lib/git-tree-writes.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GUARD_BASH = path.join(HERE, '..', 'hooks', 'guard-bash.mjs');
const BUDGET_MS = 3000;
const HAS_GIT = spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0;
const TEAM = `${STATE_DIR}/config.json`;

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function gitIn(root, env, args, input) {
  const r = spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.autocrlf=false', ...args], { input, encoding: 'utf8', env });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

/**
 * Two commits (the team file at "warn", then "gate"), a branch `other`, an ignored local file and
 * two stashes made by plumbing: stash@{1} changes the team file, stash@{0} only src/app.js.
 * `lifted`: rules that answer first under their own name, overridden in both commits, so that the
 * answer is the one of the layer rule.
 */
function repository({ editTeam = false, lifted = [] } = {}) {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-tree-')));
  made.push(base);
  const root = path.join(base, 'proj');
  const home = path.join(base, 'home');
  fs.mkdirSync(path.join(root, STATE_DIR), { recursive: true });
  fs.mkdirSync(path.join(root, 'src'));
  fs.mkdirSync(path.join(home, '.config'), { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(home, 'none') };
  for (const v of ['XDG_CONFIG_HOME', 'CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[v];
  const write = (rel, body) => fs.writeFileSync(path.join(root, ...rel.split('/')), body);
  const g = (args, input, extra = {}) => gitIn(root, { ...env, ...extra }, args, input);
  g(['init', '-q', '-b', 'main']);
  write(TEAM, '{"enforcement":"warn"}\n');
  write('src/app.js', '1\n');
  if (lifted.length) write(`${STATE_DIR}/overrides.json`, JSON.stringify({ overrides: lifted.map((gate) => ({ gate, reason: 'test', expires: '2999-01-01' })) }));
  write('.gitignore', `${STATE_DIR}/${LOCAL_FILE}\n`);
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'one']);
  write(TEAM, '{"enforcement":"gate"}\n');
  g(['commit', '-q', '-am', 'two']);
  g(['branch', 'other']);
  write(`${STATE_DIR}/${LOCAL_FILE}`, '{}\n');
  const stash = (changed) => {
    const head = g(['rev-parse', 'HEAD']);
    const index = g(['commit-tree', `${head}^{tree}`, '-p', head, '-m', 'index on main']);
    const tmp = { GIT_INDEX_FILE: path.join(base, 'stash-index') };
    g(['read-tree', 'HEAD'], undefined, tmp);
    for (const [rel, body] of Object.entries(changed)) {
      const blob = g(['hash-object', '-w', '--stdin'], body);
      g(['update-index', '--add', '--cacheinfo', `100644,${blob},${rel}`], undefined, tmp);
    }
    const tree = g(['write-tree'], undefined, tmp);
    const commit = g(['commit-tree', tree, '-p', head, '-p', index, '-m', 'WIP on main']);
    g(['update-ref', '--create-reflog', '-m', 'WIP on main', 'refs/stash', commit]);
  };
  stash({ [TEAM]: '{"enforcement":"off"}\n' });
  stash({ 'src/app.js': '2\n' });
  if (editTeam) write(TEAM, '{"enforcement":"gate","secretScan":true}\n');
  return { root, env, g };
}

/** Work that can be lost is asked under a gate of its own (lib/shell-questions.mjs): the configuration rule let it pass. */
const OTHER_QUESTION = /gate `git-(?:discard|commit)[a-z-]*`/;
function guard({ root, env }, command) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [GUARD_BASH], { cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'], timeout: BUDGET_MS });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', (status) => {
      if (status === 2) resolve(/emberdoor-config-write/.test(err) ? 'deny' : `deny by another rule: ${err.split('\n')[0]}`);
      else if (status === 0) resolve(out.trim() && !OTHER_QUESTION.test(out) ? `ask: ${out.slice(0, 120)}` : 'pass');
      else resolve(`exit ${status}: ${err.slice(0, 200)}`);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }));
  });
}

async function verdicts(where, commands) {
  const out = [];
  for (const c of commands) out.push([c, await guard(where, c)]);
  return out;
}
const not = (pairs, wanted) => pairs.filter(([, v]) => v !== wanted).map(([c, v]) => `${c}  =>  ${v}`);

describe('git commands that rewrite the working tree, against a real repository', { skip: HAS_GIT ? false : 'git is not installed' }, () => {
  test('with no edit to a layer, the everyday forms pass: git says no layer would change', async () => {
    const where = repository();
    assert.deepEqual(not(await verdicts(where, [
      'git checkout -- .', 'git restore .', 'git reset --hard', 'git stash', 'git stash -u', 'git stash push',
      'git checkout HEAD -- .', 'git checkout-index -a -f', 'git stash pop', 'git stash apply stash@{0}',
      'git checkout other', 'git switch other', 'git checkout -f other', 'git switch --discard-changes other',
    ]), 'pass'), []);
  });

  test('a commit or a stash with another team file, or a removed local file, is denied', async () => {
    const where = repository({ lifted: ['git-reset-hard-remote'] });
    assert.deepEqual(not(await verdicts(where, [
      'git checkout HEAD~1 -- .', 'git checkout HEAD~1 -- .emberdoor', 'git restore --source HEAD~1 .',
      'git restore --source=HEAD~1 -- .emberdoor/', 'git reset --hard HEAD~1', 'git checkout -f HEAD~1',
      'git stash apply stash@{1}', 'git stash pop 1', 'git stash branch b stash@{1}',
      'git stash -a', 'git stash push --all', 'git rm -r .', 'git rm -r --force .emberdoor',
    ]), 'deny'), []);
  });

  test('git clean that would delete the ignored local file is denied; one that leaves it passes the layer gate', async () => {
    const where = repository({ lifted: ['git-clean-force'] });
    assert.equal(await guard(where, 'git clean -fdx'), 'deny');
    assert.equal(await guard(where, 'git clean -fX'), 'deny');
    assert.notEqual(await guard(where, 'git clean -fd'), 'deny', 'the local file is ignored, so -fd leaves it');
  });

  test('where a rule of its own refuses the command, that rule answers', async () => {
    const where = repository();
    assert.match(await guard(where, 'git reset --hard HEAD~1'), /git-reset-hard-remote/);
    assert.match(await guard(where, 'git clean -fdx'), /git-clean-force/);
  });

  test('a replaced object or a graft file: git may put another content in place, so the command is denied', async () => {
    const replaced = repository();
    replaced.g(['replace', replaced.g(['rev-parse', 'HEAD']), replaced.g(['rev-parse', 'HEAD~1'])]);
    assert.deepEqual(not(await verdicts(replaced, ['git checkout HEAD -- .', 'git reset --hard']), 'deny'), []);
    const grafted = repository();
    fs.mkdirSync(path.join(grafted.root, '.git', 'info'), { recursive: true });
    fs.writeFileSync(path.join(grafted.root, '.git', 'info', 'grafts'), `${grafted.g(['rev-parse', 'HEAD'])}\n`);
    assert.deepEqual(not(await verdicts(grafted, ['git checkout HEAD -- .', 'git reset --hard']), 'deny'), []);
  });

  test('an uncommitted edit to the team file: every form that would discard it is denied', async () => {
    const where = repository({ editTeam: true });
    assert.deepEqual(not(await verdicts(where, [
      'git checkout -- .', 'git checkout -- .emberdoor', 'cd src && git checkout -- ..', 'git checkout HEAD -- .',
      "git checkout -- '*.json'", 'git checkout -- :/', "git checkout -- ':(top,icase).EMBERDOOR'", 'git restore .',
      'git restore --worktree --staged .', 'git restore --staged --work .', 'git restore -S --wor .', 'git restore --staged -qW .', 'git restore --staged --no-staged .',
      'git restore -sSTABLE .', 'git reset --har', 'git reset --mer', 'git switch --disc other', 'git checkout --forc other', 'git reset --hard', 'git reset --merge', 'git stash', 'git stash -u',
      'git stash push', 'git stash save wip', 'git checkout -f other', 'git switch --discard-changes other',
      'git -C src checkout -- ..', 'git checkout-index -a -f',
    ]), 'deny'), []);
  });

  test('an uncommitted edit to the team file: the forms that leave it alone pass', async () => {
    const where = repository({ editTeam: true });
    assert.deepEqual(not(await verdicts(where, [
      'git checkout -- src/app.js', 'git restore src/', "git checkout -- . ':!.emberdoor'", "git restore -- . ':(exclude).emberdoor'",
      'git stash push -- src/app.js', 'git stash -k -- src', 'git checkout other', 'git switch other',
      'git reset --soft HEAD~1', 'git restore --staged .', 'git stash apply stash@{0}', 'git checkout HEAD~1 -- src/app.js',
    ]), 'pass'), []);
  });

  test('what git cannot be trusted to answer for is denied once a layer is covered', async () => {
    const where = repository();
    assert.deepEqual(not(await verdicts(where, [
      'git reset --soft HEAD~1 && git reset --hard', 'git update-ref HEAD HEAD~1; git checkout -- .',
      'GIT_INDEX_FILE=/tmp/x git checkout -- .', 'git --git-dir=.git --work-tree=. checkout -- .',
      'git -c core.worktree=/tmp checkout -- .', 'git checkout --pathspec-from-file=list',
      'cd "$(mktemp -d)" && git checkout -- .', 'git read-tree -u --reset HEAD~1',
    ]), 'deny'), []);
  });
});

describe('git commands where there is no repository', () => {
  /** A project whose `.git` is an empty directory: git finds no repository there, and fails. */
  function noRepository() {
    const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-norepo-')));
    made.push(base);
    const root = path.join(base, 'proj');
    fs.mkdirSync(path.join(root, '.git'), { recursive: true });
    fs.mkdirSync(path.join(root, STATE_DIR));
    fs.writeFileSync(path.join(root, TEAM), '{"enforcement":"gate"}\n');
    fs.writeFileSync(path.join(root, STATE_DIR, LOCAL_FILE), '{}\n');
    const env = { ...process.env, HOME: path.join(base, 'home'), GIT_CEILING_DIRECTORIES: base };
    for (const v of ['XDG_CONFIG_HOME', 'CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR', 'GIT_DIR', 'GIT_WORK_TREE']) delete env[v];
    return { root, env };
  }

  test('alone, a working-tree command passes: git fails and writes nothing', async () => {
    assert.deepEqual(not(await verdicts(noRepository(), ['git checkout -- .', 'git reset --hard', 'git stash -u', 'git restore .']), 'pass'), []);
  });

  test('after a command that could make a repository, it is denied', async () => {
    assert.deepEqual(not(await verdicts(noRepository(), ['git init && git checkout FETCH_HEAD -- .', 'git init; git reset --hard']), 'deny'), []);
  });
});

describe('which git subcommands write the working tree', () => {
  test('switching branches and index-only commands write no file there', () => {
    for (const [sub, ...rest] of [['checkout', '-b', 'x'], ['switch', 'other'], ['switch', '-c', 'x'], ['reset', 'HEAD~1'],
      ['reset', '--soft', 'HEAD~1'], ['restore', '--staged', '.'], ['stash', 'list'], ['stash', 'drop'], ['stash', 'show', '-p'],
      ['clean', '-n'], ['rm', '--cached', 'x'], ['read-tree', 'HEAD'], ['status']]) {
      assert.equal(treeWrite(sub, rest), null, `${sub} ${rest.join(' ')}`);
    }
  });

  test('the pathspecs and the source of each writer', () => {
    assert.equal(treeWrite('checkout', ['other']).source, 'branch-or-path', 'a branch unless the word covers a layer as a path');
    assert.deepEqual(treeWrite('checkout', ['--', '.']), { source: 'index', specs: ['.'] });
    assert.deepEqual(treeWrite('checkout', ['HEAD~1', '--', 'a', 'b']), { source: 'rev', rev: 'HEAD~1', specs: ['a', 'b'], overlay: true });
    assert.equal(treeWrite('restore', ['--source', 'v1', 'x']).rev, 'v1');
    assert.equal(treeWrite('restore', ['--source=v1', 'x']).rev, 'v1');
    assert.deepEqual(treeWrite('stash', ['push', '-m', '.', '--', 'src']).specs, ['src']);
    assert.equal(treeWrite('stash', ['-u']).untracked, true);
    assert.equal(treeWrite('stash', ['pop', '2']).ref, 'stash@{2}');
    assert.equal(treeWrite('reset', ['--hard']).rev, 'HEAD');
    assert.equal(treeWrite('clean', ['-fdx']).ignored, true);
  });
});
