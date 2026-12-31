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
    for (const command of ['git worktree list', 'git worktree prune', 'git worktree remove', 'echo git worktree remove wt']) assert.equal((await remove(root, command)).decision, 'none', command);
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

/** A second linked worktree at `at`, of the same project. */
const more = (root, at, ...how) => { git(root, 'worktree', 'add', '-q', ...(how.length ? how : ['-b', path.basename(at)]), at); return path.join(root, at); };

describe('the worktree is the one git would take', () => {
  test('named by the last parts of its path, as `git worktree list` has it', async () => {
    const { root } = project();
    put(more(root, 'wt/deep/feature'), '.env');
    for (const command of ['git worktree remove feature', 'git worktree remove deep/feature', 'git worktree remove --force feature', 'git worktree remove -- feature', 'cd wt && git worktree remove feature']) {
      assert.match((await remove(root, command)).reason ?? '', /worktree-files[\s\S]*`\.env`/, command);
    }
  });
  test('a name that several worktrees have, or that the command does not tell, is asked about', async () => {
    const { root } = project();
    more(root, 'wt/a/same');
    git(root, 'worktree', 'add', '-q', '-b', 'other', 'wt/b/same');
    for (const command of ['mv a b; git worktree remove missing', 'git worktree remove same', 'git worktree remove "$(pwd)/wt"', 'git worktree remove "$WT"', 'cd "$X" && git worktree remove wt']) {
      const said = await remove(root, command);
      assert.match(said.reason ?? '', /worktree-files[\s\S]*git worktree list/, command);
      assert.equal(said.decision, 'ask', command);
    }
    assert.equal((await remove(root, 'git worktree remove a/same')).decision, 'none');
  });
  test('a name that no worktree has removes nothing: git stops there', async () => {
    const { root } = project();
    for (const command of ['git worktree remove missing', 'git worktree remove ../done', 'git status && git worktree remove missing']) assert.equal((await remove(root, command)).decision, 'none', command);
  });
  test('where there is no repository git removes nothing; with one it cannot read, or one that the command names, it is asked about', async () => {
    const root = makeRoot({});
    made.push(root);
    assert.equal((await remove(root, 'git worktree remove ../done')).decision, 'none');
    assert.equal((await remove(root, 'GIT_DIR=/elsewhere/.git git worktree remove ../done')).decision, 'ask');
    const { root: real, wt } = project();
    put(wt, '.env');
    for (const command of [`git --git-dir=${real}/.git worktree remove ${wt}`, `git --git-dir ${real}/.git worktree remove --force ${wt}`]) assert.match((await remove(root, command)).reason ?? '', /worktree-files/, command);
    put(root, '.git/config', '[core');
    assert.equal((await remove(root, 'git worktree remove ../done')).decision, 'ask');
  });
  test('every removal of a command is looked at', async () => {
    const { root } = project();
    put(more(root, 'wt/second'), 'notes/a.md');
    assert.match((await remove(root, 'git worktree remove a/none; git worktree remove "$X"; git worktree remove second')).reason, /worktree-files/);
    assert.match((await remove(root, 'git worktree remove wt/second && git worktree remove wt')).reason, /`notes\/a\.md`/);
    const { root: again } = project();
    more(again, 'wt/clean');
    put(path.join(again, 'wt'), '.env');
    assert.match((await remove(again, 'git worktree remove wt/clean && git worktree remove wt')).reason, /`\.env`/);
  });
  test('one whose folder is gone has nothing left to lose', async () => {
    const { root, wt } = project();
    fs.rmSync(wt, { recursive: true });
    assert.equal((await remove(root)).decision, 'none');
  });
});

describe('a worktree made earlier in the same command', () => {
  const between = (root, middle, name = 'wt/tmp', more = '') => remove(root, `git worktree add --detach wt/tmp HEAD && ${middle}; git worktree remove ${name}${more}`);
  test('goes when nothing between the two can write in it', async () => {
    const { root } = project();
    for (const middle of ['ls wt/tmp', 'git -C wt/tmp status --short', '(cd wt/tmp && git log -1 && cat .gitignore)', 'git worktree list', 'git diff main > /dev/null 2>&1', 'cat .gitignore > notes.txt']) {
      for (const name of ['wt/tmp', 'tmp', `${root}/wt/tmp`]) assert.equal((await between(root, middle, name)).decision, 'none', `${middle} ${name}`);
    }
    assert.equal((await remove(root, 'git worktree add -b new --reason x --lock wt/tmp; git worktree remove wt/tmp')).decision, 'none');
    assert.equal((await remove(root, 'git worktree remove wt; git worktree add wt side && git worktree remove wt')).decision, 'none');
  });
  test('is asked about when something between may have, and the reason says what to do instead', async () => {
    const { root } = project();
    for (const middle of ['cp .env wt/tmp/.env', 'echo x > wt/tmp/.env', '(cd wt/tmp && npm test)', 'cd wt/tmp && echo x > notes.md && cd ../..', 'echo x > "$F"', 'echo "$(cp a wt/tmp)"', 'git -C wt/tmp commit --allow-empty -m x', 'git -C wt/tmp merge side', 'bash -c "cp a wt/tmp"', 'cat a | tee wt/tmp/b', 'ls() { cp a wt/tmp; }; ls', 'git worktree move wt wt/tmp', 'PAGER="cp a wt/tmp" git log', 'git diff --output=wt/tmp/x']) {
      const r = await between(root, middle);
      assert.equal(r.decision, 'ask', middle);
      assert.match(r.reason, /worktree-files[\s\S]*same command[\s\S]*command of its own/, middle);
      assert.doesNotMatch(r.reason, /in full/, middle);
    }
    const locked = project({ securityLevels: { git: 'locked' } });
    assert.equal((await between(locked.root, 'cp .env wt/tmp/.env')).decision, 'deny');
  });
  test('is asked about when awk or sed can write there, when a job was started before, and when a link may lead there', async () => {
    const { root } = project();
    for (const middle of [`awk '{print > "wt/tmp/.env"}' .gitignore`, `awk '{print | "tee wt/tmp/x"}' .gitignore`, "sed -n 'w wt/tmp/.env' .gitignore", "sed 's/a/b/w wt/tmp/x' .gitignore", "sed -e p -e 'w wt/tmp/x' .gitignore"]) assert.equal((await between(root, middle)).decision, 'ask', middle);
    for (const middle of ["awk '/x/' .gitignore", "sed -n '1,5p' .gitignore", "sed 's/a/b/g' .gitignore", 'sed -n -e 1p -e 3p .gitignore']) assert.equal((await between(root, middle)).decision, 'none', middle);
    const whole = (before, middle) => remove(root, `${before} git worktree add --detach wt/tmp HEAD && ${middle}; git worktree remove wt/tmp`);
    for (const [before, middle] of [['(sleep 1; echo x > wt/tmp/.env) &', 'ls'], ['npm run watch &', 'ls'], ['ln -s wt/tmp l;', 'echo x > l/.env'], ['ln -s wt/tmp l;', 'cat .gitignore > l/.env']]) assert.equal((await whole(before, middle)).decision, 'ask', `${before} ${middle}`);
    for (const [before, middle] of [['cd . &&', 'ls'], ['mkdir -p wt &&', 'ls 2>&1'], ['sleep 1 &', 'ls'], ['ln -s wt/tmp l;', 'ls l']]) assert.equal((await whole(before, middle)).decision, 'none', `${before} ${middle}`);
    fs.symlinkSync(path.join(root, 'wt', 'tmp'), path.join(root, 'old'));
    assert.equal((await between(root, 'echo x > old/.env')).decision, 'ask', 'a link that was there, to a folder that is not yet');
  });
  test('hides neither a worktree that was there before nor a later one with files', async () => {
    const { root, wt } = project();
    put(wt, '.env');
    assert.equal((await remove(root, 'git worktree add wt side; git worktree remove wt')).decision, 'deny');
    assert.equal((await between(root, 'cp a wt/tmp', 'wt/tmp', '; git worktree remove wt')).decision, 'deny');
    assert.equal((await between(root, 'ls', 'wt/other')).decision, 'none', 'git finds no worktree of that name');
  });
  test('a full path that no worktree has is not asked for again', async () => {
    const { root } = project();
    const { reason } = await remove(root, `mv a b; git worktree remove ${root}/wt/none`);
    assert.match(reason, /worktree-files[\s\S]*git worktree list/);
    assert.doesNotMatch(reason, /in full/);
  });
});

describe('what is lost without being a new file', () => {
  test('a file that git was only told about (`git add -N`)', async () => {
    const { root, wt } = project();
    put(wt, 'src/planned.js');
    git(wt, 'add', '-N', 'src/planned.js');
    for (const command of ['git worktree remove wt', 'git worktree remove --force wt']) {
      const r = await remove(root, command);
      assert.equal(r.decision, 'deny', command);
      assert.match(r.reason, /`src\/planned\.js`/, command);
    }
  });
  test('a file that is staged and in no commit', async () => {
    const { root, wt } = project();
    put(wt, 'src/staged.js');
    git(wt, 'add', 'src/staged.js');
    for (const command of ['git worktree remove wt', 'git worktree remove --force wt']) assert.match((await remove(root, command)).reason, /worktree-files[\s\S]*`src\/staged\.js`/, command);
  });
  test('commits of a detached HEAD that no branch holds', async () => {
    const { root } = project();
    const wt = more(root, 'wt/loose', '--detach');
    assert.equal((await remove(root, 'git worktree remove loose')).decision, 'none');
    put(wt, 'a.txt'); git(wt, 'add', 'a.txt'); git(wt, 'commit', '-qm', 'only here');
    const said = (await remove(root, 'git worktree remove loose')).reason;
    assert.match(said, /worktree-files[\s\S]*1 commit[\s\S]*no branch/);
    git(wt, 'branch', 'kept');
    assert.equal((await remove(root, 'git worktree remove loose')).decision, 'none');
  });
  test('a worktree whose files git cannot list is asked about, and the reason says what was not read', async () => {
    const { root, wt } = project();
    fs.writeFileSync(path.join(wt, '.git'), 'gitdir: /nowhere/at/all\n');
    assert.match((await remove(root)).reason, /worktree-files[\s\S]*could not list/);
  });
});

test('only paths the project lists as rebuildable: allowed, and the note names the list', async () => {
  const { root, wt } = project({ rebuildablePaths: ['dist/**'] });
  put(wt, 'dist/app.js');
  const said = await runShell(root, 'git worktree remove wt');
  assert.equal(outcome(said).decision ?? 'none', 'none');
  assert.match(JSON.stringify(said), /rebuildablePaths/);
  put(wt, '.env');
  const { reason } = await remove(root);
  assert.match(reason, /1 file never committed[\s\S]*`\.env`/);
  assert.doesNotMatch(reason, /dist\/app/);
});
