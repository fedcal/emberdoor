/** The folder in which the agents work on a task (slice C2), with a real git: nobody's work is overwritten, and nothing of the project runs. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, readFile, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createWorktrees, workBranchOf } from '../../src/computer/engine/worktree.mjs';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';

const FILE = 'docs/tasks/70/analysis.md';
const AUTHOR = { name: 'Marta', email: 'marta@example.invalid' };

describe('the folder of a task', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));
  async function open(options) { const repo = await repository(options); made.push(repo); return { ...repo, worktrees: createWorktrees(repo.given) }; }
  const inside = (folder, ...args) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', HOME: '/nowhere' } }).trim();
  const save = (s, more) => createAnalysisBranch(s.given).save(s.folder, { key: '70', language: 'en', text: whole(), seen: null, message: 'Analysis of 70, version 1', author: AUTHOR, at: '2026-12-25T10:00:00Z', ...more });

  test('an analysis gets a folder of its own, outside the project, on a branch that is only for the work', async () => {
    const s = await open();
    const before = await s.state();
    const { state, folder, branch, commit, isNew } = await s.worktrees.analysis(s.folder, '70');
    assert.deepEqual([state, branch, commit, isNew], ['ready', 'analysis-work/70', s.git('rev-parse', 'main'), true]);
    assert.equal(folder, await realpath(folder), 'the real path');
    assert.ok(folder.startsWith(`${s.home}/`) && !folder.startsWith(s.top), folder);
    assert.equal(await readFile(path.join(folder, 'README.md'), 'utf8'), 'one\n', 'what the main branch has, and not what the person did not save');
    assert.equal(inside(folder, 'status', '--porcelain'), '');
    assert.equal(inside(folder, 'symbolic-ref', '--short', 'HEAD'), workBranchOf.analysis('70'));
    const now = await s.state();
    assert.deepEqual(now.slice(0, 4), before.slice(0, 4), 'the index, HEAD and the files of the person are as they were');
  });

  test('the work has the branch of the task', async () => {
    const s = await open();
    const { folder, branch } = await s.worktrees.work(s.folder, '70', s.git('rev-parse', 'main'));
    assert.equal(branch, '70');
    assert.equal(inside(folder, 'rev-parse', '--abbrev-ref', 'HEAD'), '70');
    assert.notEqual(folder, (await s.worktrees.analysis(s.folder, '70')).folder);
  });

  test('neither the hooks nor the filters of the project run', async () => {
    const s = await open();
    const ran = path.join(s.home, 'ran');
    await s.commit('main', { '.gitattributes': '*.md filter=mark\n', 'a.md': 'as it is\n' });
    s.git('push', '-q', 'origin', 'main');
    s.git('fetch', '-q');
    const mark = path.join(s.home, 'mark.sh');
    await writeFile(mark, `#!/bin/sh\necho "$0" >> ${ran}\ncat\n`);
    await chmod(mark, 0o755);
    for (const name of ['smudge', 'clean']) s.git('config', `filter.mark.${name}`, mark);
    s.git('config', 'filter.mark.required', 'true');
    for (const name of ['post-checkout', 'reference-transaction', 'post-index-change']) { await writeFile(path.join(s.top, '.git/hooks', name), await readFile(mark)); await chmod(path.join(s.top, '.git/hooks', name), 0o755); }
    const { state, folder } = await s.worktrees.analysis(s.folder, '70');
    assert.equal(state, 'ready');
    assert.equal(await readFile(path.join(folder, 'a.md'), 'utf8'), 'as it is\n');
    await assert.rejects(stat(ran), { code: 'ENOENT' });
    s.git('worktree', 'add', '-q', '--detach', path.join(s.home, 'plain'), 'main');
    assert.match(await readFile(ran, 'utf8'), /mark\.sh[\s\S]*post-checkout/, 'the usual command runs both, so this test can see it');
  });

  test('the same folder is given again, whichever way the project was reached', async () => {
    const s = await open();
    const { folder } = await s.worktrees.analysis(s.folder, '70');
    const link = path.join(s.home, 'link');
    await symlink(s.top, link);
    const ways = [s.folder, link, `${s.folder}/`];
    const capitals = path.join(s.home, 'WORK/ORDERS');
    if (await stat(capitals).then(() => true, () => false)) ways.push(capitals);
    for (const way of ways) {
      const again = await s.worktrees.analysis(way, '70');
      assert.deepEqual([again.state, again.folder, again.isNew], ['ready', folder, false], way);
    }
  });

  test('a project that is a folder of a repository is that folder in the copy', async () => {
    const s = await open({ at: 'apps/shop' });
    await s.commit('main', { 'apps/shop/index.js': '1\n' });
    s.git('push', '-q', 'origin', 'main');
    s.git('fetch', '-q');
    const { folder } = await s.worktrees.analysis(s.folder, '70');
    assert.ok(folder.endsWith('/apps/shop'));
    assert.equal(await readFile(path.join(folder, 'index.js'), 'utf8'), '1\n');
  });

  test('a folder or a branch that is there already is never touched', async () => {
    const s = await open();
    const { folder } = await s.worktrees.analysis(s.folder, '70');
    const theirs = path.join(path.dirname(folder), '71');
    await mkdir(theirs);
    await writeFile(path.join(theirs, 'mine.txt'), 'mine\n');
    assert.deepEqual(await s.worktrees.analysis(s.folder, '71'), { state: 'no', reason: 'folder-taken', folder: theirs });
    assert.equal(await readFile(path.join(theirs, 'mine.txt'), 'utf8'), 'mine\n');
    assert.throws(() => s.git('rev-parse', '--verify', '-q', 'refs/heads/analysis-work/71'), 'and no branch is left behind');

    const at = await s.commit('72', { 'work.txt': 'of somebody\n' });
    assert.equal((await s.worktrees.work(s.folder, '72', s.git('rev-parse', 'main'))).reason, 'branch-taken');
    assert.equal(s.git('rev-parse', '72'), at);
  });

  test('after a version was saved the folder goes on from it, and the document in it stays', async () => {
    const s = await open();
    const { folder } = await s.worktrees.analysis(s.folder, '70');
    await mkdir(path.join(folder, 'docs/tasks/70'), { recursive: true });
    await writeFile(path.join(folder, FILE), whole());
    await writeFile(path.join(folder, 'docs/tasks/70/text.md'), 'the text\n');
    const { ok, commit } = await save(s);
    assert.ok(ok, 'the branch of the analysis is not open anywhere, so a version can be saved');
    const again = await s.worktrees.analysis(s.folder, '70');
    assert.deepEqual([again.state, again.commit, again.folder], ['ready', commit, folder]);
    assert.equal(inside(folder, 'rev-parse', 'HEAD'), commit);
    assert.equal(inside(folder, 'status', '--porcelain'), '?? docs/tasks/70/text.md');

    const next = await save(s, { text: whole({ risks: 'More.' }), seen: commit });
    assert.equal((await s.worktrees.analysis(s.folder, '70')).commit, next.commit);
    assert.equal(await readFile(path.join(folder, FILE), 'utf8'), whole({ risks: 'More.' }), 'a version made elsewhere arrives');
  });

  test('what is in the folder and nowhere else is never lost for a newer version', async () => {
    const s = await open();
    const { folder, commit: start } = await s.worktrees.analysis(s.folder, '70');
    await mkdir(path.join(folder, 'docs/tasks/70'), { recursive: true });
    await writeFile(path.join(folder, FILE), 'half of an analysis\n');
    await save(s);
    assert.deepEqual(await s.worktrees.analysis(s.folder, '70'), { state: 'no', reason: 'folder-changed', folder });
    assert.equal(await readFile(path.join(folder, FILE), 'utf8'), 'half of an analysis\n');
    assert.equal(inside(folder, 'rev-parse', 'HEAD'), start);
  });

  test('a folder that somebody deleted is made again on the same branch', async () => {
    const s = await open();
    const { folder } = await s.worktrees.analysis(s.folder, '70');
    await rm(folder, { recursive: true });
    const again = await s.worktrees.analysis(s.folder, '70');
    assert.deepEqual([again.state, again.folder], ['ready', folder]);
    assert.equal(inside(folder, 'status', '--porcelain'), '');
  });

  test('a project that cannot be read, and one with nothing in it, say which of the two', async () => {
    const s = await open();
    assert.equal((await s.worktrees.analysis(s.home, '70')).reason, 'no-repository');
    s.git('init', '-q', path.join(s.home, 'empty'));
    assert.equal((await s.worktrees.analysis(path.join(s.home, 'empty'), '70')).reason, 'no-commit');
    await rename(s.top, `${s.top}-gone`);
    assert.equal((await s.worktrees.analysis(s.folder, '70')).reason, 'folder-gone');
  });

  test('under the example nothing is made', async () => {
    const s = await open();
    const worktrees = createWorktrees({ ...s.given, project: { ...s.given.project, changing: () => async () => { throw new Error('example'); } } });
    await assert.rejects(worktrees.analysis(s.folder, '70'), { message: 'example' });
  });
});
