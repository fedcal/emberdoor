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
    assert.deepEqual(Object.keys(STARTS).filter((c) => STARTS[c].length).sort(), ['diff', 'merge-tree', 'read-tree', 'status', 'update-index', 'update-ref', 'write-tree']);
  });

  /** A repository whose settings name a program for everything that a form below can start, and whether it ran. */
  function marked() {
    const dir = repository();
    const [program, mark] = [path.join(dir, '.git', 'program.sh'), path.join(dir, '.git', 'ran')].map((p) => p.replaceAll('\\', '/'));
    fs.writeFileSync(program, `#!/bin/sh\necho x >> '${mark}'\nexit 0\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(dir, '.git', 'info', 'attributes'), 'a.txt filter=x diff=x\n');
    git(dir, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
    git(dir, ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main']);
    const [head, ...body] = git(dir, ['cat-file', 'commit', 'HEAD']).split('\n\n');
    const signed = `${head}\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----\n\n${body.join('\n\n')}\n`;
    git(dir, ['update-ref', 'refs/heads/signed', git(dir, ['hash-object', '-t', 'commit', '-w', '--stdin'], signed)]);
    // The list of files is another one than that of the last commit, and a file has another date than in it.
    git(dir, ['update-index', '--add', '--cacheinfo', `100644,${git(dir, ['hash-object', '-w', '--stdin'], 'new\n')},new.txt`]);
    fs.utimesSync(path.join(dir, 'a.txt'), new Date(1e12), new Date(1e12));
    settings(dir, `[filter "x"]\n\tclean = ${program}\n\tsmudge = ${program}\n[diff "x"]\n\ttextconv = ${program}\n[gpg]\n\tprogram = ${program}\n[core]\n\teditor = ${program}\n[remote "origin"]\n\turl = .\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n[hook "x"]\n\tcommand = ${program}\n\tevent = reference-transaction\n\tevent = post-index-change\n`);
    return { dir, ran: () => fs.existsSync(mark) };
  }
  const plainly = (dir, args, input = '') => spawnSync('git', args, { cwd: dir, input, env: { ...plain, ...AS, HOME: dir, USERPROFILE: dir, GIT_OPTIONAL_LOCKS: '0' } });

  test('a list of files that is written as a tree: the hook that git starts for it is not started', (t) => {
    const control = marked();
    plainly(control.dir, ['write-tree']);
    if (!control.ran()) return t.skip('this git does not start it');
    const { dir, ran } = marked();
    refused(dir, ['write-tree'], 'hook.x.command');
    assert.equal(ran(), false);
  });

  /** Forms of a command of the table that start what its row does not name. These are the ones that `OTHER_FORMS` is known to stop: a second line, and no proof that every other spelling is stopped. */
  const OTHER_FORMS = [
    ['cat-file', '--textconv', 'HEAD:a.txt'], ['cat-file', '--filters', 'HEAD:a.txt'], ['commit-tree', '-S', 'HEAD^{tree}'], ['config', '--edit'], ['diff-tree', '-p', '--textconv', 'HEAD^', 'HEAD'],
    ['for-each-ref', '--format=%(signature)', 'refs/heads/signed'], ['grep', '--textconv', '-e', 'two'], ['hash-object', 'a.txt'], ['hash-object', '--stdin', '--path=a.txt'],
    ['diff', 'HEAD^', 'HEAD'], ['diff', '--no-ext-diff', 'HEAD^', 'HEAD'], ['diff', '--quiet', 'HEAD^', 'HEAD'],
    ['log', '-p'], ['log', '-U0'], ['log', '--unified=1'], ['log', '-L1,1:a.txt'], ['log', '-Gtwo'], ['log', '-S', 'two'], ['log', '-c'], ['log', '--cc'], ['log', '--patch-with-stat'], ['log', '--binary'], ['log', '--remerge-diff'], ['log', '--name-only', '-w'], ['log', '--name-only', '--ignore-space-change'], ['log', '-p', '--no-ext-diff'], ['log', '-p', '--no-ext-diff', '--no-textconv', '--textconv'],
    ['log', '-1', '--format=%G?', 'signed'], ['log', '-1', '--pretty=%h %GS', 'signed'], ['log', '-1', '--show-signature', 'signed'], ['rev-list', '-1', '--format=%G?', 'signed'],
    ['show', 'HEAD'], ['show', '--textconv', 'HEAD:a.txt'], ['show', '-s', '--format=%G?', 'signed'], ['ls-files', '-m'], ['ls-files', '--modified'], ['ls-files', '-zm'],
    ['remote', 'rename', 'origin', 'up'], ['remote', 'remove', 'origin'], ['remote', 'set-head', 'origin', '-d'], ['symbolic-ref', 'HEAD', 'refs/heads/side'], ['symbolic-ref', '-d', 'refs/remotes/origin/HEAD'], ['symbolic-ref', '-m', 'why', 'HEAD', 'refs/heads/side'],
    ['worktree', 'add', '--no-checkout', '-b', 'side', '../NAME-side'], ['worktree', 'add', '--detach', '../NAME-side'],
  ];
  for (const form of OTHER_FORMS) {
    test(`git ${form.join(' ')}: not run`, (t) => {
      const at = (dir) => form.map((a) => { const b = a.replace('NAME', path.basename(dir)); if (a !== b) made.push(path.join(dir, b)); return b; });
      const control = marked();
      plainly(control.dir, at(control.dir));
      if (!control.ran()) t.diagnostic('this git does not start it'); // an older one; it is refused all the same
      const { dir, ran } = marked();
      for (const run of [askGit, runGit, runGitWhole]) assert.throws(() => run(dir, at(dir)), /with these options is not a git command that Emberdoor runs/);
      assert.equal(ran(), false);
    });
  }

  test('what the plugins do run is no other form', () => {
    const { dir, ran } = marked();
    for (const args of [
      ['log', '-m', '--first-parent', '--raw', '--no-renames', '--format=', 'HEAD', '--', 'a.txt', '-p'], ['log', '--all', '--no-ext-diff', '--no-textconv', '-p', '--format=', '--', 'a.txt'], ['log', '-1', '--no-patch', '--format=%h %s'],
      ['show', 'HEAD:./a.txt'], ['remote'], ['remote', 'get-url', '--all', '--', 'origin'], ['symbolic-ref', '-q', 'HEAD'], ['worktree', 'list', '--porcelain'], ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], ['hash-object', '--no-filters', '--', 'a.txt'],
      ['config', '--list', '--name-only', '-z'], ['diff-tree', '-r', '-p', '--no-ext-diff', '--no-textconv', 'HEAD^', 'HEAD'], ['grep', '-I', '-l', '-E', '-e', 'two', 'HEAD'], ['cat-file', '-e', 'HEAD:a.txt'], ['rev-list', '--parents', '--format=%T', 'HEAD'],
    ]) assert.doesNotThrow(() => runGit(dir, args), args.join(' '));
    assert.equal(ran(), false);
  });
});
