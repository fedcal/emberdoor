/** A hook or a filter can be named in the settings of a project, and some commands of git start it. The app asks before it runs one of these, as the framework does. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createWorktrees } from '../../src/computer/engine/worktree.mjs';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { gitReaderOf } from '../../src/computer/tasks/git-reader.mjs';
import { ONLY_HERE, OTHER_FORMS, STARTS } from '../../src/computer/tasks/git-starts.mjs';
import { createMergeFiles } from '../../src/computer/tasks/merge-files.mjs';
import { runProgram } from '../../src/computer/tasks/program.mjs';
import { createTaskWork } from '../../src/computer/tasks/task-work.mjs';
import { inKernel } from '../repository.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';

const { STARTS: OF_THE_FRAMEWORK, OTHER_FORMS: FORMS_OF_THE_FRAMEWORK } = await import(inKernel('lib/safe-git.mjs').href);
const AUTHOR = { name: 'Marta', email: 'marta@example.invalid' };
const AT = '2026-12-25T10:00:00Z';
const LFS = '[filter "lfs"]\n\tclean = git-lfs clean -- %f\n\tsmudge = git-lfs smudge -- %f\n\tprocess = git-lfs filter-process\n\trequired = true';

test('the table is the one of the framework, and what only the app runs is named apart', () => {
  const written = (table) => Object.fromEntries(Object.entries(table).map(([command, patterns]) => [command, patterns.map(String)]).toSorted());
  const shared = Object.fromEntries(Object.entries(STARTS).filter(([command]) => !ONLY_HERE.includes(command)));
  assert.deepEqual(written(shared), written(OF_THE_FRAMEWORK));
  const forms = (table) => Object.fromEntries(Object.entries(table).map(([command, pattern]) => [command, String(pattern)]).toSorted());
  assert.deepEqual(forms(OTHER_FORMS), forms(FORMS_OF_THE_FRAMEWORK));
  assert.deepEqual(ONLY_HERE.filter((command) => Object.hasOwn(OF_THE_FRAMEWORK, command)), []);
});

describe('a program that the settings of the project name', { skip: process.platform === 'win32' && 'the program is a script of a shell' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));
  async function open() {
    const s = await repository();
    made.push(s);
    const [program, ran] = [path.join(s.home, 'program.sh'), path.join(s.home, 'ran')];
    await writeFile(program, `#!/bin/sh\necho "$0 $*" >> '${ran}'\n`, { mode: 0o755 });
    const write = (lines) => appendFile(path.join(s.top, '.git/config'), Buffer.from(`\n${lines}\n`, 'latin1'));
    /** The hook of `git hook` in the settings. `name` can hold any byte. */
    const plant = (name = 'x') => write(`[hook "${name}"]\n\tcommand = ${program}\n${['reference-transaction', 'post-checkout', 'post-index-change', 'pre-push'].map((event) => `\tevent = ${event}`).join('\n')}`);
    const branch = createAnalysisBranch(s.given, { protocols: 'file' });
    const save = (more) => branch.save(s.folder, { key: '70', language: 'en', text: whole(), seen: null, message: 'Analysis of 70, version 1', author: AUTHOR, at: AT, ...more });
    return { ...s, write, plant, branch, save, ran: () => existsSync(ran), worktrees: createWorktrees(s.given), all: () => s.git('for-each-ref', '--format=%(refname) %(objectname)') };
  }
  /** Whether plain git starts it: the test has nothing to say where it does not. */
  async function startsHere(name) {
    const s = await open();
    await s.plant(name);
    s.git('update-ref', 'refs/heads/new', 'HEAD');
    return s.ran();
  }

  for (const [what, name] of [['a hook', 'x'], ['a hook with a name that is not UTF-8', '\xff'], ['a hook with a line end in its name', 'a\\nb']]) {
    test(`${what}: a version is not saved, no folder is made, no note moves, and nothing was started`, async (t) => {
      if (name !== 'a\\nb' && !await startsHere(name)) return t.skip('this git does not start it');
      const s = await open();
      const sent = await s.commit('main', { 'b.txt': 'two\n' });
      s.git('push', '-q', 'origin', `${sent}:refs/heads/main`);
      s.git('update-ref', 'refs/remotes/origin/main', `${sent}^`);
      await s.plant(name);
      const before = [await s.state(), s.all()];
      assert.deepEqual(await s.save(), { ok: false, reason: 'not-allowed', detail: 'git-refused' });
      const { state, reason } = await s.worktrees.analysis(s.folder, '70');
      assert.deepEqual([state, reason], ['no', 'git-refused']);
      assert.equal(await s.branch.latest(s.folder, '70'), 'unreadable');
      assert.equal(await s.branch.sent(s.folder, { key: '70', commit: sent, author: AUTHOR }), false);
      assert.equal(s.ran(), false);
      assert.deepEqual([await s.state(), s.all()], before);
    });
  }

  test('a folder that is there is not brought to a newer version, and stays whole', async (t) => {
    if (!await startsHere()) return t.skip('this git does not start it');
    const s = await open();
    const { folder } = await s.worktrees.analysis(s.folder, '70');
    assert.equal((await s.save()).ok, true);
    await s.plant();
    assert.equal((await s.worktrees.analysis(s.folder, '70')).reason, 'git-refused');
    assert.deepEqual([existsSync(path.join(folder, 'docs/tasks/70/analysis.md')), s.ran()], [false, false]);
    const index = execFileSync('git', ['-C', folder, '-c', 'core.hooksPath=/dev/null', 'diff-index', '--cached', '--name-only', 'HEAD'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: s.home, GIT_CONFIG_NOSYSTEM: '1' } });
    assert.equal(index, '', 'the files, the list of git and the branch are of one commit');
  });

  test('a list of files that is written as a tree is not written, and nothing was started', async (t) => {
    const change = async () => { const s = await open(); await writeFile(path.join(s.top, 'b.txt'), 'two\n'); s.git('add', 'b.txt'); await s.plant(); return s; };
    const plain = await change();
    plain.git('write-tree');
    if (!plain.ran()) return t.skip('this git does not start it');
    const s = await change();
    const start = await gitReaderOf(s.folder, s.given.workbench.describe);
    assert.equal((await start(['-C', s.folder])('write-tree')).reason, 'program-named');
    assert.equal(s.ran(), false);
  });

  test('the one of the person is theirs: nothing is refused', async () => {
    const s = await open();
    await writeFile(path.join(s.home, '.gitconfig'), '[hook "mine"]\n\tcommand = true\n\tevent = reference-transaction\n[filter "lfs"]\n\tclean = cat\n');
    const sent = await s.commit('main', { 'b.txt': 'two\n' });
    s.git('push', '-q', 'origin', `${sent}:refs/heads/main`);
    s.git('update-ref', 'refs/remotes/origin/main', `${sent}^`);
    assert.equal(await s.branch.latest(s.folder, '70'), 'ok');
    assert.equal(s.git('rev-parse', 'refs/remotes/origin/main'), sent);
  });

  test('the files that a branch changed are told with Git LFS in the settings of the project, and a file is not read for it', async () => {
    const s = await open();
    await s.write(LFS);
    await s.commit('70', { 'a.txt': 'a\n', 'both.txt': '70\n' });
    await s.commit('71', { 'b.txt': 'b\n', 'both.txt': '71\n' });
    const calls = [];
    const gitProgram = (program, args, options) => { calls.push(args); return runProgram(program, args, options); };
    const files = createMergeFiles(s.given, { gitProgram });
    assert.deepEqual(await files(s.folder, '70', '71'), ['both.txt']);
    assert.equal(await files(s.folder, '70', 'no-such-branch'), null);
    const work = createTaskWork(s.given, { gitProgram });
    assert.deepEqual((await work.read(s.folder, '70')).changed, ['a.txt', 'both.txt']);
    assert.ok(calls.length > 0 && calls.every((args) => !args.includes('diff')));
  });

  test('two branches with nothing in common have no list, and a project in a folder sees its own files', async () => {
    const s = await open();
    const alone = s.git('commit-tree', `${s.git('rev-parse', 'main')}^{tree}`, '-m', 'alone');
    s.git('update-ref', 'refs/heads/alone', alone);
    assert.equal(await createMergeFiles(s.given)(s.folder, 'main', 'alone'), null);
    assert.equal((await createTaskWork(s.given).read(s.folder, 'alone')).changed, null);
    await s.commit('72', { 'in/side.txt': 'x\n', 'top.txt': 'x\n' });
    s.git('worktree', 'add', '-q', '--detach', path.join(s.home, 'whole'), '72');
    assert.deepEqual((await createTaskWork(s.given).read(path.join(s.home, 'whole', 'in'), '72')).changed, ['side.txt']);
  });

  test('a command that the table does not have is not run', async () => {
    const s = await open();
    const start = await gitReaderOf(s.folder, s.given.workbench.describe);
    await assert.rejects(start(['-C', s.folder])('add', '-A'), /not a git command/);
    for (const other of [['log', '-p'], ['show', 'HEAD'], ['hash-object', 'README.md'], ['remote', 'remove', 'origin']]) await assert.rejects(start(['-C', s.folder])(...other), /with these options is not a git command/);
    await assert.rejects(start(['-C', s.folder])('fetch', 'origin'), /not a git command/, 'a remote is asked only where a way to it was opened');
  });
});

test('git is started to read as the framework starts it, with the same settings and the same variables', async () => {
  const safe = await readFile(inKernel('lib/safe-git.mjs'), 'utf8');
  const wanted = [...[.../const OVERRIDES = \[([\s\S]*?)\n\];/.exec(safe)[1].matchAll(/^ {2}'([^']+)'/gm)].map(([, one]) => one)];
  const calls = [];
  const start = await gitReaderOf('/p', async () => ({ platform: 'linux', home: '/h', env: {}, searchPath: '/bin', files: { isFile: async () => true, isWithin: async () => false } }), async (program, args, { env }) => { calls.push({ args, env }); return { code: 0, stdout: '', stderr: '', program: null }; });
  await start(['-C', '/p'])('update-ref', 'refs/heads/x', 'y');
  assert.deepEqual(calls.map(({ args }) => args.find((one) => ['config', 'update-ref'].includes(one))), ['config', 'update-ref'], 'the question comes first');
  assert.ok(wanted.length >= 8);
  for (const { args, env } of calls) {
    for (const one of wanted) assert.equal(args[args.indexOf(one) - 1], '-c', one);
    assert.equal(env.GIT_GRAFT_FILE, /const NO_FILE = '([^']+)'/.exec(safe)[1]);
  }
});
