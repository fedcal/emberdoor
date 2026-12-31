/** M98, D75: the Conventional Commits check, on by default and off when the project's key says so. */
import './fixtures/own-home.mjs';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { commitSubject, isConventional } from '../lib/commit-message.mjs';
import { ensureDirs } from '../lib/emberdoor.mjs';
import { makeRoot, metricEvents, outcome, overrideFor, runShell } from './shell-corpus.mjs';

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
function repo(opts) {
  const root = makeRoot(opts);
  roots.push(root);
  fs.rmSync(path.join(root, '.git'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'work', root]);
  ensureDirs(root);
  return root;
}
const noted = (r) => JSON.stringify(r).includes('commit-message');
const heredoc = (subject) => `git commit -m "$(cat <<'EOF'\n${subject}\n\nWhy it changed.\nEOF\n)"`;

test('a subject has a type, a scope if it wants one, and a description', () => {
  for (const s of ['feat: add the export', 'fix(api): close the file', 'feat!: drop Node 20', 'refactor(core)!: one reader', 'Docs: typo', 'build-tools: pin', 'Merge branch \'a\' into b', 'Revert "feat: x"', 'fixup! feat: x', 'squash! fix: y', 'amend! fix: y']) assert.equal(isConventional(s), true, s);
  for (const s of ['add the export', 'feat add', 'feat:add', 'feat : add', 'feat(): add', 'feat: ', 'WIP', '(api): x', 'JIRA-12 fix the thing', 'see https://example.com']) assert.equal(isConventional(s), false, s);
});

test('the subject is read where the command tells it, and is null everywhere else', () => {
  const read = (args, command = '', more = {}) => commitSubject({ args, command, cwd: null, ...more });
  assert.equal(read(['-m', 'one', '-m', 'body']), 'one');
  assert.equal(read(['-am', 'one']), 'one');
  assert.equal(read(['-mone two']), 'one two');
  assert.equal(read(['--message=one']), 'one');
  assert.equal(read(['--message', '\n\none\nbody']), 'one');
  assert.equal(read(['-m', null], heredoc('one')), 'one');
  assert.equal(read(['-F', '-'], "git commit -F - <<'EOF'\none\nEOF"), 'one');
  for (const args of [['-m', null], [], ['--amend', '--no-edit'], ['--fixup', 'abc'], ['-C', 'HEAD'], ['-m'], ['--', '-m', 'x']]) assert.equal(read(args), null, JSON.stringify(args));
  assert.equal(read(['-m', null], `${heredoc('one')}; ${heredoc('two')}`), null, 'two texts: which one is not told');
  assert.equal(read(['-m', null], 'git commit -m "$(cat <<EOF\n$SUBJECT\nEOF\n)"'), null, 'the shell fills it in');
});

describe('through the shell gate', () => {
  let root;
  before(() => { root = repo(); });

  test('in a new project a commit that does not follow the form runs, with a note and a row in the log', async () => {
    for (const c of ['git commit -m "add the export"', heredoc('add the export'), 'git add -A && git commit -am "changes"']) {
      const r = await runShell(root, c);
      assert.equal(r.hookSpecificOutput.permissionDecision, undefined, `${c}: context, and no decision`);
      assert.ok(noted(r), c);
    }
    assert.ok(metricEvents(root).some((e) => e.kind === 'gate_warned' && e.gate === 'commit-message'));
    assert.equal(JSON.stringify(metricEvents(root)).includes('add the export'), false, 'the message is not in the log');
  });

  test('nothing is said of one that follows it, of one that is not told, and of commands that only name a commit', async () => {
    fs.writeFileSync(path.join(root, 'm.txt'), 'feat: from a file\n');
    for (const c of ['git commit -m "feat: add the export"', heredoc('fix(api): close it'), 'git commit --amend --no-edit', 'git commit -m "$MSG"', 'git commit', 'git log --grep="add"', 'git commit --dry-run -m "x"', 'echo "git commit -m x"', 'git commit -F m.txt', 'printf x > n.txt && git commit -F n.txt', 'git stash list', 'git merge a -m "x y"']) {
      const r = await runShell(root, c);
      assert.equal(noted(r), false, c);
    }
  });

  test('a message in a file is read', async () => {
    fs.writeFileSync(path.join(root, 'bad.txt'), 'changes\n');
    assert.ok(noted(await runShell(root, 'git commit -F bad.txt')));
    assert.ok(noted(await runShell(root, `git -C ${root} commit --file=bad.txt`)));
  });

  test('the key switches it off, or makes it a refusal, and an override lifts the refusal', async () => {
    assert.equal(noted(await runShell(repo({ config: { commitMessage: 'off' } }), 'git commit -m "changes"')), false);
    const strict = await runShell(repo({ config: { commitMessage: 'deny' } }), 'git commit -m "changes"');
    assert.deepEqual([outcome(strict).decision, outcome(strict).rule], ['deny', 'commit-message']);
    assert.equal(outcome(await runShell(repo({ config: { commitMessage: 'deny' }, overrides: [overrideFor('commit-message')] }), 'git commit -m "changes"')).decision, 'none');
  });
});
