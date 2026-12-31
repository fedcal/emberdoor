/** `git worktree remove` on a worktree that holds files never committed (ROADMAP M93, REQ-CMP-003), on real worktrees. */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { makeRoot, overrideFor, runShell, outcome } from './shell-corpus.mjs';

const made = [];
after(() => { for (const r of made) fs.rmSync(r, { recursive: true, force: true }); });
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
const put = (dir, file, text = 'x') => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
/** A project with a linked worktree in `wt`, which ignores `.env` and `notes/`. */
function project(config, more = {}) {
  const root = makeRoot({ config, ...more });
  made.push(root);
  fs.rmSync(path.join(root, '.git'), { recursive: true, force: true });
  git(root, 'init', '-q', '-b', 'main');
  put(root, '.gitignore', '.env\nnotes/\nwt/\nnode_modules/\ndist/\n');
  git(root, 'add', '.gitignore');
  git(root, 'commit', '-qm', 'first');
  git(root, 'worktree', 'add', '-q', '-b', 'side', 'wt');
  return { root, wt: path.join(root, 'wt') };
}
const remove = async (root, command = 'git worktree remove wt') => outcome(await runShell(root, command));

describe('it holds a file never committed', () => {
  test('an ignored file: denied with and without --force, and the reason lists it', async () => {
    const { root, wt } = project();
    put(wt, '.env');
    put(wt, 'notes/plan.md');
    for (const command of ['git worktree remove wt', 'git worktree remove --force wt', 'git worktree remove wt -f', `git -C ${root} worktree remove ${wt}`, 'cd wt/.. && git worktree remove ./wt']) {
      const r = await remove(root, command);
      assert.equal(r.decision, 'deny', command);
      assert.match(r.reason, /worktree-files[\s\S]*2 files never committed[\s\S]*`\.env`, `notes\/plan\.md`/, command);
    }
  });
  test('a new file that is not ignored, and a build folder', async () => {
    const { root, wt } = project();
    put(wt, 'src/new.js');
    assert.match((await remove(root)).reason, /1 file never committed[\s\S]*`src\/new\.js`/);
    fs.rmSync(path.join(wt, 'src'), { recursive: true });
    put(wt, 'dist/report.html');
    assert.equal((await remove(root)).decision, 'deny');
  });
  test('ten names at most, and how many more', async () => {
    const { root, wt } = project();
    for (let i = 0; i < 13; i += 1) put(wt, `notes/n${i}.md`);
    assert.match((await remove(root)).reason, /13 files never committed[\s\S]* and 3 more\./);
  });
});

describe('it holds none', () => {
  test('a clean worktree goes, and so does one with folders that a tool fills again', async () => {
    const { root, wt } = project();
    assert.equal((await remove(root)).decision, 'none');
    put(wt, 'node_modules/a/index.js');
    put(wt, 'pkg/__pycache__/a.pyc');
    put(wt, '.emberdoor/metrics/events.jsonl');
    assert.equal((await remove(root)).decision, 'none');
  });
  test('committed files stay on their branch; other commands and folders are left alone', async () => {
    const { root, wt } = project();
    put(wt, 'a.txt');
    git(wt, 'add', 'a.txt');
    git(wt, 'commit', '-qm', 'a');
    assert.equal((await remove(root)).decision, 'none');
    put(wt, '.env');
    for (const command of ['git worktree list', 'git worktree prune', 'git worktree remove missing', 'echo git worktree remove wt']) assert.equal((await remove(root, command)).decision, 'none', command);
  });
});

describe('by level', () => {
  const at = async (config, more) => { const { root, wt } = project(config, more); put(wt, '.env'); return (await remove(root)).decision; };
  test('a question at relaxed and under `enforcement: warn`; an override opens it below locked', async () => {
    assert.equal(await at({ securityLevels: { git: 'relaxed' } }), 'ask');
    assert.equal(await at({ enforcement: 'warn' }), 'ask');
    const overrides = [overrideFor('worktree-files')];
    assert.equal(await at({}, { overrides }), 'none');
    assert.equal(await at({ securityLevels: { git: 'locked' } }, { overrides }), 'deny');
    assert.equal(await at({ enforcement: 'off' }), 'none');
  });
});
