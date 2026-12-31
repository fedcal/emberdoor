/** lib/safe-git.mjs reads the objects as they were recorded, also in a clone that has replacements and grafts of its own. */
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { spawnSync } from './bounded-spawn.mjs';
import { runGit, runGitWhole } from '../lib/safe-git.mjs';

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
const TEXT = ['cat-file', 'blob', 'HEAD:a.txt'];
const COMMITS = ['rev-list', '--count', 'HEAD'];
/** Plain git gives `other` in this clone; both functions give what was recorded, and git writes no warning. */
function recorded(dir, args, expected, other) {
  assert.equal(git(dir, args), other);
  const whole = runGitWhole(dir, args);
  assert.deepEqual([runGit(dir, args).trim(), whole.output.toString().trim(), whole.warnings], [expected, expected, []]);
}

test('a file and the parents of a commit are read as they were recorded, not as a replacement of this clone', () => {
  const dir = repository();
  recorded(dir, TEXT, 'two', 'two');
  git(dir, ['replace', git(dir, ['rev-parse', 'HEAD:a.txt']), git(dir, ['hash-object', '-w', '--stdin'], 'three\n')]);
  recorded(dir, TEXT, 'two', 'three');
  git(dir, ['replace', '--graft', 'HEAD']);
  recorded(dir, COMMITS, '2', '1');
});

test('the parents of a commit are read as they were recorded, not as in the graft file of this clone, and git warns of nothing', () => {
  const dir = repository();
  fs.mkdirSync(path.join(dir, '.git', 'info'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.git', 'info', 'grafts'), `${git(dir, ['rev-parse', 'HEAD'])}\n`);
  recorded(dir, COMMITS, '2', '1');
});

test('a time limit that is not a whole number is a limit, not an error', () => {
  const version = /^git version /;
  assert.match(runGit(os.tmpdir(), ['--version'], { timeoutMs: 2999.7 }), version);
  assert.match(String(runGitWhole(os.tmpdir(), ['--version'], { timeoutMs: 2999.7 }).output), version);
});
