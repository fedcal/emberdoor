/** A commit that would add a credential (ROADMAP M97, REQ-CMP-009), against real repositories. */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { addedLines } from '../lib/commit-scan.mjs';
import { makeRoot, runShell, outcome, SECRET_FIXTURES } from './shell-corpus.mjs';

const KEY = SECRET_FIXTURES['aws-access-key'];
const made = [];
after(() => { for (const r of made) fs.rmSync(r, { recursive: true, force: true }); });
const git = (root, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
const put = (root, file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
/** A repository on a work branch, with `files` in its first commit. */
function repo(files = { 'a.txt': 'one\ntwo\n' }, config) {
  const root = makeRoot({ config });
  made.push(root);
  fs.rmSync(path.join(root, '.git'), { recursive: true, force: true });
  git(root, 'init', '-q', '-b', 'work');
  for (const [f, t] of Object.entries(files)) { put(root, f, t); git(root, 'add', '--', f); }
  if (Object.keys(files).length) git(root, 'commit', '-qm', 'first');
  return root;
}
const commit = async (root, command = 'git commit -m x', opts) => outcome(await runShell(root, command, opts));
const denied = (r, where) => {
  assert.equal(r.decision, 'deny', r.reason);
  assert.match(r.reason, /secret:aws-access-key|AWS/);
  assert.ok(r.reason.includes(where), r.reason);
  assert.ok(!r.reason.includes(KEY), 'the value is never printed');
};

describe('what a commit adds', () => {
  test('a key-shaped line written outside the session is denied with the file, the line and the kind', async () => {
    const root = repo();
    put(root, 'src/k.js', `// x\nconst k = '${KEY}';\n`);
    git(root, 'add', 'src/k.js');
    denied(await commit(root), '`src/k.js`, line 2');
    const log = fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8');
    assert.match(log, /"gate":"secret:aws-access-key"/);
    assert.ok(!log.includes(KEY));
  });
  test('a commit that only removes it, or leaves it alone, is allowed', async () => {
    const root = repo({ 'k.js': `a\n${KEY}\nb\n`, 'a.txt': 'one\n' });
    put(root, 'a.txt', 'two\n');
    git(root, 'add', 'a.txt');
    assert.equal((await commit(root)).decision, 'none');
    put(root, 'k.js', 'a\nb\n');
    git(root, 'add', 'k.js');
    assert.equal((await commit(root)).decision, 'none');
  });
  test('a file that holds one and is only moved is allowed', async () => {
    const root = repo({ 'k.js': `a\nb\nc\n${KEY}\nd\n` });
    git(root, 'mv', 'k.js', 'moved.js');
    assert.equal((await commit(root)).decision, 'none');
  });
  test('the working tree counts for -a, for a path, and for a `git add` in the same command', async () => {
    for (const command of ['git commit -am x', 'git commit --all -m x', 'git commit -m x a.txt', 'git add -A && git commit -m x', 'git add a.txt; git commit -m x']) {
      const root = repo();
      put(root, 'a.txt', `one\ntwo\n${KEY}\n`);
      denied(await commit(root, command), '`a.txt`, line 3');
    }
    const root = repo();
    put(root, 'a.txt', `one\n${KEY}\n`);
    assert.equal((await commit(root, 'git commit -m x')).decision, 'none', 'nothing is staged, so nothing of it is committed');
  });
  test('a new file that `git add` takes in with the same command', async () => {
    const root = repo();
    put(root, 'new/k.js', `x\n${KEY}\n`);
    denied(await commit(root, 'git add . && git commit -m x'), '`new/k.js`, line 2');
    denied(await commit(root, 'git add new && git commit -m x'), '`new/k.js`, line 2');
    assert.equal((await commit(root, 'git add a.txt && git commit -m x')).decision, 'none', 'another file is added');
  });
  test('the first commit of a repository, a folder below, and `git -C`', async () => {
    const root = repo({});
    put(root, 'k.js', `${KEY}\n`);
    git(root, 'add', 'k.js');
    denied(await commit(root), '`k.js`, line 1');
    fs.mkdirSync(path.join(root, 'sub'));
    denied(await commit(root, 'cd sub && git commit -m x'), 'line 1');
    denied(await commit(root, `git -C ${root} commit -m x`), 'line 1');
  });
  test('a file that git is told not to compare, or that is UTF-16, is read all the same', async () => {
    const root = repo({ '.gitattributes': '*.lock -diff\n*.dat binary\n' });
    for (const [file, text] of [['a.lock', `x\n${KEY}\n`], ['b.dat', `${KEY}\n`], ['c.ps1', Buffer.from(`\ufeffx\r\n$k = '${KEY}'\r\n`, 'utf16le')]]) {
      put(root, file, text);
      git(root, 'add', file);
      denied(await commit(root), `\`${file}\``);
      git(root, 'rm', '-q', '--cached', file);
      fs.rmSync(path.join(root, file));
    }
    put(root, 'picture.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3, 0, 10, 0]));
    git(root, 'add', 'picture.png');
    assert.equal((await commit(root)).decision, 'none');
  });
  test('a folder that the command does not tell is taken to be the one of the session; short options of `git add` in one word', async () => {
    const root = repo();
    put(root, 'k.js', `${KEY}\n`);
    denied(await commit(root, 'git add -Av && git commit -m x'), 'line 1');
    git(root, 'add', 'k.js');
    for (const command of ['cd "$(git rev-parse --show-toplevel)" && git commit -m x', 'git --git-dir=.git commit -m x']) denied(await commit(root, command), 'line 1');
  });
  test('what was not read is named, to the person too, and never passes in silence', async () => {
    const root = repo({ '.gitattributes': '*.lock -diff\n' });
    put(root, 'big.lock', `${KEY}\n${'x'.repeat(1024 * 1024)}`);
    git(root, 'add', 'big.lock');
    const said = await runShell(root, 'git commit -m x');
    assert.match(said.systemMessage, /did not look for credentials in `big\.lock`/);
    assert.match(said.hookSpecificOutput.additionalContext, /^Emberdoor did not look for credentials in `big\.lock`/);
    assert.equal(said.hookSpecificOutput.permissionDecision, undefined);
    git(root, 'rm', '-q', '--cached', 'big.lock');
    const elsewhere = await runShell(root, 'cd "$(cat place)" && git commit -m x');
    assert.match(elsewhere.systemMessage, /does not tell in which folder/);
    put(root, 'new.bin', Buffer.from(`\ufeff${KEY}\n`, 'utf16le'));
    denied(await commit(root, 'git add new.bin && git commit -m x'), '`new.bin`');
  });
  test('30 ordinary commits pass with no question', async () => {
    const root = repo({ 'a.txt': 'one\n', 'src/app.js': 'let a;\n' });
    put(root, 'src/app.js', 'let token = process.env.API_TOKEN;\n');
    put(root, 'docs/new.md', 'Set `AWS_ACCESS_KEY_ID` in the environment.\n');
    git(root, 'add', '.');
    const ordinary = ['git commit -m x', 'git commit -am x', 'git commit -a -m x', 'git commit --all -m "fix: a"', 'git commit -m x a.txt', 'git commit -m x -- src', 'git commit --amend --no-edit', 'git commit --amend -m y', 'git commit -F msg.txt', 'git commit --fixup HEAD',
      'git commit --squash HEAD', 'git commit -s -m x', 'git commit -S -m x', 'git commit --allow-empty -m x', 'git commit -v', 'git commit -q -m x', 'git commit -p', 'git commit --author="A <a@b.c>" -m x', 'git commit --date=now -m x', 'git commit -C HEAD', 'git commit --reuse-message=HEAD',
      'git add . && git commit -m x', 'git add -A && git commit -m x', 'git add -u && git commit -m x', 'git add src/app.js docs && git commit -m x', 'git add -Av; git commit -qm x', 'cd src && git commit -m x', 'git -C . commit -m x', 'git commit -m "add password rules"', 'git commit -m x && git log -1', 'git commit --trailer "A: b" -m x', 'git commit --dry-run', 'git commit -m "secret: rotate keys" | cat'];
    assert.ok(new Set(ordinary).size >= 30);
    const stopped = [];
    for (const command of ordinary) { const r = await commit(root, command); if (r.decision !== 'none') stopped.push([command, r.reason]); }
    assert.deepEqual(stopped, []);
  });
  test('a skill cannot commit it either, and no override opens it', async () => {
    const root = repo();
    put(root, 'k.js', `${KEY}\n`);
    git(root, 'add', 'k.js');
    put(root, '.emberdoor/overrides.json', JSON.stringify({ overrides: [{ gate: 'secret:aws-access-key', reason: 't', expires: '2999-01-01' }] }));
    denied(await commit(root), 'line 1');
    denied(await commit(root, 'git commit -m x', { event: 'PreSkillShellCommand' }), 'line 1');
  });
  test('an example file, `--dry-run` and a project with `secretScan: false` are left alone', async () => {
    const root = repo();
    put(root, '.env.example', `K=${KEY}\n`);
    git(root, 'add', '.env.example');
    assert.equal((await commit(root)).decision, 'none');
    put(root, 'k.js', `${KEY}\n`);
    git(root, 'add', 'k.js');
    assert.equal((await commit(root, 'git commit --dry-run')).decision, 'none');
    put(root, '.emberdoor/config.json', JSON.stringify({ secretScan: false }));
    assert.equal((await commit(root)).decision, 'none');
  });
  test('lines that a merge brings from the other side are in the history already', async () => {
    const root = repo();
    git(root, 'switch', '-qc', 'other');
    put(root, 'k.js', `${KEY}\n`);
    git(root, 'add', 'k.js');
    git(root, 'commit', '-qm', 'k');
    git(root, 'switch', '-q', 'work');
    put(root, 'b.txt', 'b\n');
    git(root, 'add', 'b.txt');
    git(root, 'commit', '-qm', 'b');
    git(root, 'merge', '--no-ff', '--no-commit', 'other');
    assert.equal((await commit(root, 'git commit --no-edit')).decision, 'none');
    put(root, 'mine.js', `${KEY}\n`);
    git(root, 'add', 'mine.js');
    denied(await commit(root, 'git commit --no-edit'), '`mine.js`, line 1');
  });
  test('a merge: a new key in a file that git does not compare is seen, one from the other side is not', async () => {
    const root = repo({ '.gitattributes': '*.lock -diff\n' });
    git(root, 'switch', '-qc', 'other');
    put(root, 'theirs.lock', `${KEY}\n`);
    git(root, 'add', 'theirs.lock');
    git(root, 'commit', '-qm', 'k');
    git(root, 'switch', '-q', 'work');
    put(root, 'b.txt', 'b\n');
    git(root, 'add', 'b.txt');
    git(root, 'commit', '-qm', 'b');
    git(root, 'merge', '--no-ff', '--no-commit', 'other');
    assert.equal((await commit(root, 'git commit --no-edit')).decision, 'none');
    put(root, 'mine.lock', `${KEY}\n`);
    git(root, 'add', 'mine.lock');
    denied(await commit(root, 'git commit --no-edit'), '`mine.lock`, line 1');
  });
  test('a program the repository names is not run', async () => {
    const root = repo();
    const mark = path.join(root, 'ran');
    for (const key of ['core.fsmonitor', 'diff.external']) git(root, 'config', key, `touch ${mark} #`);
    put(root, 'a.txt', 'one\nthree\n');
    fs.rmSync(mark, { force: true });
    assert.equal((await commit(root, 'git commit -am x')).decision, 'none');
    assert.equal(fs.existsSync(mark), false);
  });
  test('a filter the repository names is not run: the person is asked, and a commit in a call of its own is looked through', async () => {
    const root = repo();
    const mark = path.join(root, 'ran');
    git(root, 'config', 'filter.x.clean', `touch ${mark}; cat`);
    put(root, '.gitattributes', '* filter=x\n');
    put(root, 'a.txt', 'one\nthree\n');
    const r = await commit(root, 'git commit -am x');
    assert.equal(r.decision, 'ask');
    assert.match(r.reason, /git add` in one call/);
    assert.equal((await commit(root)).decision, 'none');
    assert.equal(fs.existsSync(mark), false);
  });
  test('outside a repository there is no commit, so there is nothing to say', async () => {
    const root = makeRoot({});
    made.push(root);
    fs.rmSync(path.join(root, '.git'), { recursive: true, force: true });
    assert.equal((await commit(root)).decision, 'none');
  });
  test('what is too large to look through is asked, not passed in silence', async () => {
    const root = repo();
    put(root, 'big.txt', 'x'.repeat(1024 * 1024 + 1));
    const r = await commit(root, 'git add big.txt && git commit -m x');
    assert.equal(r.decision, 'ask');
    assert.match(r.reason, /commit-scan[\s\S]*too many/);
  });
});

test('the reader of a diff: an added line that looks like a header is a line', () => {
  const diff = ['diff --git a/x b/x', '--- a/x', '+++ b/x', '@@ -0,0 +1,2 @@', '+++ b/other', '+two', 'diff --git a/y b/y', '--- a/y', '+++ /dev/null', '@@ -1 +0,0 @@', '-gone', ''].join('\n');
  assert.deepEqual(addedLines(diff), [{ file: 'x', lines: [{ at: 1, text: '++ b/other' }, { at: 2, text: 'two' }] }]);
});
