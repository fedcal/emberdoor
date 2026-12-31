/** What a person is asked about, although it is ordinary work (issues #270 and #183). No command under test is run. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { COMMIT, DISCARD, NOT_TOLD, REMOVAL, shellQuestions } from '../lib/shell-questions.mjs';
import { placedCommands } from '../lib/placed-commands.mjs';
import { askHook } from './shell-gate-fixture.mjs';

const TOP = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'shell-questions-')));
after(() => fs.rmSync(TOP, { recursive: true, force: true }));
const STATE = `.${'emberdoor'}`;
const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))), GIT_CONFIG_GLOBAL: path.join(TOP, 'none'), GIT_CONFIG_NOSYSTEM: '1' };
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.test', ...args], { cwd, env: ENV, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });

/** A project with one commit on `branch`. `remote`: `head`, `branch` or `none`, what the repository knows of a remote. */
function project(name, { branch = 'main', remote = 'head', config = {}, commit = true } = {}) {
  const dir = path.join(TOP, name);
  fs.mkdirSync(path.join(dir, STATE), { recursive: true });
  fs.writeFileSync(path.join(dir, STATE, 'config.json'), JSON.stringify(config));
  git(dir, 'init', '-q');
  git(dir, 'symbolic-ref', 'HEAD', `refs/heads/${branch}`);
  if (!commit) return dir;
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'one');
  if (remote !== 'none') {
    git(dir, 'remote', 'add', 'origin', 'https://example.test/a.git');
    git(dir, 'update-ref', `refs/remotes/origin/${branch}`, 'HEAD');
    if (remote === 'head') git(dir, 'symbolic-ref', 'refs/remotes/origin/HEAD', `refs/remotes/origin/${branch}`);
  }
  return dir;
}

const HOME = project('home');
/** A path as a person writes it in a shell without quotes: there a backslash is an escape, not a separator. */
const sh = (p) => p.replaceAll('\\', '/');
const HOME_SH = sh(HOME);
const TOP_SH = sh(TOP);
const say = (command, cwd = HOME, { tool = 'Bash', event = 'PreToolUse', session = 's1' } = {}) => askHook('guard-bash.mjs', { hook_event_name: event, tool_name: tool, session_id: session, tool_input: { command } }, cwd, { env: { CLAUDE_PROJECT_DIR: cwd } });
const answer = async (...args) => { const said = await say(...args); return said ? JSON.parse(said) : null; };
const asks = (command, cwd = HOME, options = {}) => shellQuestions(command, { cwd, roots: [HOME], commitLevel: 'ask', ...options });
const gates = (...args) => asks(...args).questions.map((q) => q.gate);

describe('work that would be lost is asked about', () => {
  const ASKED = ['git worktree remove --force ../x', 'git worktree remove ../x -f', 'git -C ../y worktree remove -ff ../x', 'git worktree remove --forc x', 'cd .. && git worktree remove --force x', 'for w in a b; do git worktree remove --force "$w"; done',
    'git branch -D old', 'git branch --delete --force old', 'git branch -d -f old', 'git branch -fd old', 'git branch --merged | xargs git branch -D', 'sh -c "git branch -D old"', "bash <<'EOF'\ngit branch -D old\nEOF", "cat <<'EOF' | sh\ngit branch -D old\nEOF", 'echo "$(git branch -D old)"', '(cd x; git branch -D old)',
    'git checkout -- .', 'git checkout .', 'git checkout HEAD -- .', 'git checkout HEAD~2 .', 'git checkout -- :/', 'git restore .', 'git restore --source=HEAD~1 .', 'git restore -SW .', 'git restore --staged --worktree .',
    'git stash -u', 'git stash push -u', 'git stash push --include-untracked -m "a b"', 'git stash save -u later', 'git stash --all', 'git stash -a', '# don\'t\ngit stash -u', 'git \\\n  stash -u'];
  for (const command of ASKED) test(JSON.stringify(command), () => assert.deepEqual(gates(command), [DISCARD]));

  const FREE = ['git worktree remove ../x', 'git worktree prune', 'git worktree add --force ../x b', 'git branch -d old', 'git branch --list', 'git branch -r -D origin/old', 'git branch -f x HEAD', 'git branch --format=x',
    'git checkout -- a.md', 'git checkout main', 'git checkout -b x', 'git checkout -p .', 'git restore a.md', 'git restore --staged .', 'git restore -S .', 'git restore -p .',
    'git stash', 'git stash list', 'git stash pop', 'git stash show -u', 'git stash push -u -- docs/a.md', 'git stash apply',
    'grep -rn "git stash -u" docs', 'echo "git branch -D x"', 'git log --grep="git branch -D"', '# git branch -D x\nls', 'git status # git stash -u', "cat > notes.md <<'EOF'\ngit branch -D x\nEOF", "python3 - <<'EOF'\nprint('git stash -u')\ngit = 'branch -D'\nEOF",
    "cat >> a.md <<'E'\n- `git branch -D x` it's \"odd\nE\nsort -u a.md > \"$T\"", "cat <<-EOF > a.md\n\tgit stash -u\n\tEOF",
    'rm -r build', 'rm a.md', 'mv a b', 'git fetch && git rebase origin/main'];
  for (const command of FREE) test(`says nothing: ${JSON.stringify(command)}`, () => assert.deepEqual(gates(command), []));

  test('a commit message that names one is a message', () => {
    const work = project('message', { branch: 'main' });
    git(work, 'switch', '-q', '-c', 'work');
    for (const c of ['git add a && git commit -m "never git branch -D x"', "git commit -m \"$(cat <<'EOF'\ndon't run git stash -u\n\ngit checkout -- .\nEOF\n)\" && git push"]) assert.deepEqual(gates(c, work), [], c);
  });
});

describe('the folder of the project', () => {
  const up = path.dirname(HOME);
  test('its removal or move is asked about', () => {
    for (const c of [`rm -r ${HOME_SH}`, `rm -r ${HOME_SH}/`, 'cd .. && rm -r home', 'rm -R ../home', `rm --recursive "${up}"`, 'rm -r .', `D=${HOME_SH}; rm -r "$D"`, `mv ${HOME_SH} /tmp/x`, 'cd .. ; mv home other', 'mv -t /tmp/x ../home', `sudo rm -r ${HOME_SH}`]) assert.deepEqual(gates(c), [REMOVAL], c);
    for (const c of [`Remove-Item -Recurse ${HOME_SH}`, `Remove-Item -Path ${HOME_SH} -Recurse`, `Move-Item ${HOME_SH} /tmp/x`, `Rename-Item ${HOME_SH} other`]) assert.deepEqual(gates(c, HOME, { pwsh: true }), [REMOVAL], c);
  });
  test('what is inside it, beside it or moved into it is not', () => {
    for (const c of ['rm -r docs', `rm -r ${HOME_SH}/docs`, 'rm -r ../homes', 'rm -r "$X"', 'rm -r ../other', `mv /tmp/a ${HOME_SH}`, `mv -t ${HOME_SH} /tmp/a`, 'mv docs/a.md .', `cp -r ${HOME_SH} /tmp/x`, `echo rm -r ${HOME_SH}`]) assert.deepEqual(gates(c), [], c);
  });
  test('elsewhere a path of Windows is a name in the folder', { skip: process.platform === 'win32' }, () => {
    assert.deepEqual(placedCommands('rm -r "C:\\a b"', '/a').at(-1).args, ['-r', 'C:a b']);
    assert.deepEqual(gates('git -C "C:\\x" commit -m a'), [COMMIT]);
    for (const c of ['rm -r "C:\\x"', 'rm -r /c', 'rd /s /q .']) assert.deepEqual(gates(c), [], c);
  });
  test('on Windows it is known in each spelling', { skip: process.platform !== 'win32' }, () => {
    const drive = HOME_SH.replace(/^([A-Za-z]):/, (all, letter) => `/${letter.toLowerCase()}`);
    for (const c of [`rm -r ${drive}`, `rm -r "${HOME}"`, `rm -r '${HOME}'`, `cd ${path.posix.dirname(drive)} && rm -r home`]) assert.deepEqual(gates(c), [REMOVAL], c);
    for (const c of [`rm -r ${drive}/docs`, `cd ${drive} && rm -r docs`]) assert.deepEqual(gates(c), [], c);
    for (const c of [`Remove-Item -Recurse ${HOME}`, `Remove-Item -Recurse "${HOME}"`]) assert.deepEqual(gates(c, HOME, { pwsh: true }), [REMOVAL], c);
    for (const c of [`git -C ${drive} commit -m a`, `cd ${drive} && git commit -m a`, `git -C "${HOME}" commit -m a`, `cd "$X"; git -C ${HOME_SH} commit -m a`]) assert.deepEqual(gates(c, TOP), [COMMIT], c);
  });
  test('the hook asks about the settings of Claude Code after a `cd` in each spelling', async () => {
    const drive = HOME_SH.replace(/^([A-Za-z]):/, '/$1');
    const names = process.platform === 'win32' ? [HOME_SH, drive, `/${drive}`, `/cygdrive${drive}`, `"${HOME}"`, `'${HOME}'`] : [HOME];
    fs.mkdirSync(path.join(HOME, '.claude'), { recursive: true });
    for (const p of names) for (const c of [`cd ${p} && echo '{"disableAllHooks":true}' > .claude/settings.json`, `cd ${p}/.claude && echo '{"disableAllHooks":true}' > settings.json`]) {
      assert.match((await answer(c))?.hookSpecificOutput?.permissionDecisionReason ?? '', /`hooks-off`/, c);
    }
  });
  test('a link to it is only a link', { skip: process.platform === 'win32' }, () => {
    fs.symlinkSync(HOME, path.join(TOP, 'link'));
    assert.deepEqual(gates(`rm -r ${TOP_SH}/link`), []);
  });
  test('no override covers it', async () => {
    const dir = project('kept');
    const entry = (gate) => ({ gate, reason: 'a test', expires: '2999-01-01' });
    fs.writeFileSync(path.join(dir, STATE, 'overrides.json'), JSON.stringify({ overrides: [REMOVAL, DISCARD, COMMIT].map(entry) }));
    assert.equal((await answer(`rm -r ${sh(dir)}`, dir))?.hookSpecificOutput?.permissionDecision, 'ask');
    for (const c of ['git branch -D x', 'git commit -m a']) assert.equal(await say(c, dir), '', c);
  });
});

describe('a commit on the default branch', () => {
  const place = (command, cwd, level = 'ask') => shellQuestions(command, { cwd, roots: [], commitLevel: level });
  const asked = (command, cwd) => place(command, cwd).questions.map((q) => q.gate).includes(COMMIT);

  test('the repository says which branch is the default, not the name', () => {
    const trunk = project('trunk', { branch: 'trunk' });
    assert.ok(asked('git commit -m a', trunk));
    git(trunk, 'switch', '-q', '-c', 'main');
    assert.ok(!asked('git commit -m a', trunk), 'main is not the default branch here');
    assert.equal(place('git commit -m a', trunk).untold, false);
  });
  test('without a recorded HEAD, a main that the remote has counts', () => {
    const dir = project('no-head', { remote: 'branch' });
    assert.ok(asked('git commit -m a', dir));
    git(dir, 'pack-refs', '--all');
    assert.ok(asked('git commit -m a', dir), 'also when the references are packed');
  });
  test('it is asked in each form, from a folder below and through -C', () => {
    fs.mkdirSync(path.join(HOME, 'docs'), { recursive: true });
    for (const c of ['git commit -m a', 'git add -A && git commit -qm "a b"', 'git commit --amend --no-edit', 'git -c user.name=x commit -m a', 'cd docs && git commit -m a', 'sh -c "git commit -m a"', "git commit -m \"$(cat <<'EOF'\nit's done\nEOF\n)\""]) assert.ok(asked(c, HOME), c);
    assert.ok(asked(`git -C ${HOME_SH} commit -m a`, TOP));
    assert.ok(asked(`cd ${HOME_SH} && git commit -m a`, TOP));
  });
  test('another branch, a worktree on one and a detached checkout are not asked about', () => {
    const tree = path.join(TOP, 'tree');
    git(HOME, 'worktree', 'add', '-q', '-b', 'side', tree);
    for (const [c, cwd] of [['git commit -m a', tree], [`cd ${sh(tree)} && git commit -m a`, HOME], [`git -C ${sh(tree)} commit -m a`, HOME], ['git commit --dry-run', HOME], ['git commit -h', HOME], ['git log', HOME]]) {
      assert.deepEqual(place(c, cwd), { questions: [], untold: false }, c);
    }
    const loose = project('loose');
    git(loose, 'checkout', '-q', '--detach');
    assert.deepEqual(place('git commit -m a', loose), { questions: [], untold: false });
  });
  test('a branch made or changed to in the same call counts', () => {
    for (const c of ['git switch -c x && git commit -m a', 'git checkout -b x; git commit -m a', 'git switch side && git commit -m a', `git worktree add -b y ${TOP_SH}/y && cd ${TOP_SH}/y && git commit -m a`]) assert.ok(!asked(c, HOME), c);
    assert.ok(asked('git switch main && git commit -m a', path.join(TOP, 'tree')));
    assert.ok(asked('git checkout -- a.md && git commit -m a', HOME));
    assert.ok(asked('mkdir -p made && cd made && git commit -m a', HOME));
    for (const c of ['git clone https://example.test/b.git b && cd b && git commit -m a', `git worktree add ${TOP_SH}/z && cd ${TOP_SH}/z && git commit -m a`]) assert.deepEqual(place(c, HOME), { questions: [], untold: true }, c);
  });
  test('the first commit of a repository is not asked about', () => {
    const fresh = project('fresh', { commit: false });
    assert.deepEqual(place('git add . && git commit -m first', fresh), { questions: [], untold: false });
    fs.mkdirSync(path.join(HOME, 'new'));
    for (const c of ['cd new && git init && git add . && git commit -m first', 'git init new && cd new && git commit -m first', 'cd "$(mktemp -d)" && git init -q && git commit -m first']) assert.deepEqual(place(c, HOME), { questions: [], untold: false }, c);
    assert.ok(asked('git init && git commit -m a', HOME), 'init in a repository that is there changes nothing');
  });
  test('where nothing tells, it passes and says so once in a session', async () => {
    const alone = project('alone', { remote: 'none' });
    assert.deepEqual(place('git commit -m a', alone), { questions: [], untold: true });
    assert.deepEqual(place('cd "$X" && git commit -m a', HOME), { questions: [], untold: true });
    assert.deepEqual(await answer('git commit -m a', alone), { systemMessage: NOT_TOLD });
    assert.equal(await say('git commit -m b', alone), '');
    assert.deepEqual(await answer('git commit -m b', alone, { session: 's2' }), { systemMessage: NOT_TOLD });
  });
  test('the project chooses: off, ask or deny; the question names the branch and the way on', async () => {
    const out = (await answer('git commit -m a')).hookSpecificOutput;
    assert.equal(out.permissionDecision, 'ask');
    for (const part of ['`main`', 'git switch -c <name>', 'defaultBranchCommit', 'is a refusal']) assert.ok(out.permissionDecisionReason.includes(part), part);
    const off = project('off', { config: { defaultBranchCommit: 'off' } });
    assert.equal(await say('git commit -m a', off), '');
    for (const enforcement of ['gate', 'warn']) {
      const deny = project(`deny-${enforcement}`, { config: { defaultBranchCommit: 'deny', enforcement } });
      const said = await say('git commit -m a', deny);
      assert.match(said, /blocked this command, as this project's `defaultBranchCommit` says/);
      assert.match(said, /git switch -c/);
    }
    const typo = project('typo', { config: { defaultBranchCommit: 'no' } });
    assert.equal((await answer('git commit -m a', typo)).hookSpecificOutput.permissionDecision, 'ask');
  });
  test('two governing projects: the stricter answer holds', async () => {
    const outer = project('outer', { config: { defaultBranchCommit: 'ask' } });
    const inner = path.join(outer, 'inner');
    fs.mkdirSync(path.join(inner, STATE), { recursive: true });
    fs.writeFileSync(path.join(inner, STATE, 'config.json'), JSON.stringify({ defaultBranchCommit: 'off' }));
    assert.equal((await answer('git commit -m a', inner)).hookSpecificOutput.permissionDecision, 'ask');
  });
});

test('every question of one command is in one answer, and a skill that cannot ask is refused', async () => {
  const both = (await answer('git stash -u && git commit -m a')).hookSpecificOutput;
  assert.equal(both.permissionDecision, 'ask');
  for (const gate of [DISCARD, COMMIT]) assert.ok(both.permissionDecisionReason.includes(gate));
  assert.match(await say('git branch -D x', HOME, { event: 'PreSkillShellCommand' }), /cannot prompt/);
});
test('a name of a branch cannot write into the message', () => {
  const odd = project('odd', { branch: 'a`b(c)' });
  assert.match(shellQuestions('git commit -m a', { cwd: odd, roots: [], commitLevel: 'ask' }).questions[0].why, /`a\?b\?c\?`/);
});

test('an option that commits nothing counts only as an option, and quotes in a name change nothing', () => {
  for (const c of ['git commit -m x -- -h', 'git commit -m --help', 'git commit -am -h', 'git commit --message --dry-run', 'g"i"t commit -m x', 'git com"mit" -m x']) assert.deepEqual(gates(c), [COMMIT], c);
  assert.match(NOT_TOLD, /where the repository has a remote, `git remote set-head origin --auto`/);
});
