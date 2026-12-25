/**
 * lib/safe-git.mjs: git shows what the repository holds. A clone can name another object to be shown in place of one
 * (`git replace`), or other parents for a commit (`.git/info/grafts`), and nobody who reads the answer could tell.
 * Each case runs plain git first as a control.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { spawnSync } from './bounded-spawn.mjs';
import { askGit, runGit, runGitWhole } from '../lib/safe-git.mjs';

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }); });
const plain = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
const AS = { GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.org' };
function git(cwd, args, input = '') {
  const r = spawnSync('git', args, { cwd, input, env: { ...plain, ...AS, HOME: cwd, USERPROFILE: cwd }, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}
/** Two commits, the second with another text in the one file. */
function repository() {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-safe-git-')));
  made.push(dir);
  git(dir, ['init', '-q', '-b', 'main']);
  for (const text of ['one\n', 'two\n']) {
    fs.writeFileSync(path.join(dir, 'a.txt'), text);
    git(dir, ['add', 'a.txt']);
    git(dir, ['commit', '-q', '-m', text.trim()]);
  }
  return dir;
}
/** The same question in each of the three ways. */
const answers = (dir, args) => [askGit(dir, args).out.toString(), runGit(dir, args), runGitWhole(dir, args).output.toString()].map((t) => t.trim());
const all = (text) => [text, text, text];

test('an object that the clone replaced is read as it is', () => {
  const dir = repository();
  const other = git(dir, ['hash-object', '-w', '--stdin'], 'somebody else wrote this\n');
  git(dir, ['replace', git(dir, ['rev-parse', 'HEAD:a.txt']), other]);
  assert.equal(git(dir, ['cat-file', 'blob', 'HEAD:a.txt']), 'somebody else wrote this', 'plain git shows the other one');
  assert.deepEqual(answers(dir, ['cat-file', 'blob', 'HEAD:a.txt']), all('two'));
});

test('a commit has the parents that are written in it', () => {
  const list = ['rev-list', '--count', 'HEAD'];
  const replaced = repository();
  git(replaced, ['replace', '--graft', 'HEAD']);
  assert.equal(git(replaced, list), '1', 'plain git counts without its parent');
  assert.deepEqual(answers(replaced, list), all('2'));

  const grafted = repository();
  fs.mkdirSync(path.join(grafted, '.git', 'info'), { recursive: true });
  fs.writeFileSync(path.join(grafted, '.git', 'info', 'grafts'), `${git(grafted, ['rev-parse', 'HEAD'])}\n`);
  assert.equal(git(grafted, list), '1', 'plain git still reads the old file');
  assert.deepEqual(answers(grafted, list), all('2'));
  assert.deepEqual(runGitWhole(grafted, list).warnings, [], 'and git has nothing to complain about');
});
