/** lib/safe-git.mjs reads the objects as they were recorded, also in a clone that has replacements and grafts of its own. */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { spawnSync } from './bounded-spawn.mjs';
import { askGit, runGit, runGitWhole, STARTS } from '../lib/safe-git.mjs';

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
/** Plain git gives `other` in this clone; all three functions give what was recorded, and git writes no warning. */
function recorded(dir, args, expected, other) {
  assert.equal(git(dir, args), other);
  const whole = runGitWhole(dir, args);
  assert.deepEqual([askGit(dir, args).out.toString().trim(), runGit(dir, args).trim(), whole.output.toString().trim(), whole.warnings], [expected, expected, expected, []]);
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

describe('a command that can start what the settings of a repository name is not run there', () => {
  const settings = (dir, bytes) => fs.appendFileSync(path.join(dir, '.git', 'config'), Buffer.from(bytes, 'latin1'));
  const STATUS = ['status', '--porcelain', '--ignore-submodules=dirty'];
  const refused = (dir, args, key) => {
    for (const run of [askGit, runGit, runGitWhole]) assert.throws(() => run(dir, args), (e) => e.named === key && e.message.includes(key) && /set it for your account/.test(e.message), args.join(' '));
  };
  for (const [what, text, key] of [
    ['a filter', '[filter "x"]\n\tclean = p\n', 'filter.x.clean'],
    ['a filter in capitals, with dots and an equals sign', '[FILTER "A.b=c"]\n\tPROCESS = p\n', 'filter.A.b?c.process'],
    ['a filter whose name is not UTF-8', '[filter "a\xffb"]\n\tclean = p\n', 'filter.a?b.clean'],
    ['an extension of Git LFS', '[lfs "extension.x"]\n\tclean = p\n', 'lfs.extension.x.clean'],
    ['a hook in the settings', '[hook "x"]\n\tcommand = p\n\tevent = post-index-change\n', 'hook.x.command'],
    ['a hook whose name is not UTF-8', '[hook "\xe9"]\n\tcommand = p\n', 'hook.?.command'],
  ]) {
    test(what, () => {
      const dir = repository();
      assert.equal(runGit(dir, STATUS), '');
      settings(dir, text);
      refused(dir, STATUS, key);
      refused(dir, ['-c', 'core.quotePath=false', '--literal-pathspecs', ...STATUS], key);
      assert.equal(runGit(dir, TEXT).trim(), 'two', 'what only reads objects still runs');
    });
  }

  test('a merge program stops the merge and not the status', () => {
    const dir = repository();
    settings(dir, '[merge "\xff"]\n\tdriver = p\n');
    refused(dir, ['merge-tree', '--write-tree', 'HEAD', 'HEAD^'], 'merge.?.driver');
    assert.equal(runGit(dir, STATUS), '');
  });

  test('the settings of the repository that is read count, also when it is named with -C', () => {
    const [here, there] = [repository(), repository()];
    settings(there, '[filter "x"]\n\tclean = p\n');
    refused(here, ['-C', there, ...STATUS], 'filter.x.clean');
  });

  test('a setting in a file that the repository includes counts too', () => {
    const dir = repository();
    fs.writeFileSync(path.join(dir, 'more.cfg'), '[filter "x"]\n\tclean = p\n');
    settings(dir, '[include]\n\tpath = ../more.cfg\n');
    refused(dir, STATUS, 'filter.x.clean');
  });

  test('settings that cannot be read stop the command', () => {
    const dir = repository();
    settings(dir, '[filter "x"\n');
    assert.throws(() => runGit(dir, STATUS));
  });

  test('a command that is not in the table is not run', () => {
    const dir = repository();
    for (const args of [['add', '-A'], ['commit', '-m', 'x'], ['stash'], ['-c', 'a.b=c', 'checkout', '.'], ['constructor'], []]) for (const run of [askGit, runGit, runGitWhole]) assert.throws(() => run(dir, args), /is not a git command that Emberdoor runs/, args.join(' '));
    assert.deepEqual(Object.keys(STARTS).filter((c) => STARTS[c].length).sort(), ['diff', 'merge-tree', 'read-tree', 'status', 'update-index', 'update-ref']);
  });
});
