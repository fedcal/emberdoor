/**
 * A partial clone asks its remote for an object that is missing, and its settings name the program that goes there. The steps of the
 * app in the repository of the project do not ask, also with a git that does not know `GIT_NO_LAZY_FETCH`: here that variable is
 * taken away, so that the git of this computer does as an older one.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { appendFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createBranchWork } from '../../src/computer/tasks/analysis-branch.mjs';
import { runProgram } from '../../src/computer/tasks/program.mjs';
import { repository } from '../tasks/analysis-repo.mjs';

const older = (program, args, { env: { GIT_NO_LAZY_FETCH, ...env }, ...options }) => runProgram(program, args, { ...options, env });
/** What the settings of the remote say, for each way to name a program. */
const WAYS = {
  'an address that is a program': (program) => `url = ext::${program}\n[protocol "ext"]\n\tallow = always`,
  'core.sshCommand': (program) => `url = ssh://example.invalid/orders\n[core]\n\tsshCommand = ${program}`,
  'the program of the other side': (program, remote) => `url = ${remote}\n\tuploadpack = ${program}`,
};

describe('a commit that is missing in a partial clone', { skip: process.platform === 'win32' && 'the program is a script of a shell' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));
  /** A branch whose last commit is not here, and a program that leaves a mark. */
  async function open(way) {
    const s = await repository();
    made.push(s);
    const [program, mark] = [path.join(s.home, 'program.sh'), path.join(s.home, 'ran')];
    await writeFile(program, `#!/bin/sh\necho x >> '${mark}'\nexit 1\n`, { mode: 0o755 });
    const gone = await s.commit('70', { 'b.txt': 'two\n' });
    await rm(path.join(s.top, '.git/objects', gone.slice(0, 2), gone.slice(2)), { force: true });
    s.git('config', '--remove-section', 'remote.origin');
    await appendFile(path.join(s.top, '.git/config'), `\n[core]\n\trepositoryformatversion = 1\n[extensions]\n\tpartialClone = origin\n[remote "origin"]\n\tpromisor = true\n\t${WAYS[way](program, s.remote)}\n`);
    const { git, asked } = createBranchWork(s.given, { startProgram: older });
    return { ...s, gone, asked, ran: () => existsSync(mark), inProject: (args) => git.inOwn(s.folder, ({ theirs }) => theirs(args)) };
  }
  const STEPS = {
    'rev-parse': ({ gone }) => ['rev-parse', '--verify', '-q', `${gone}^{commit}`],
    'for-each-ref --contains': ({ gone }) => ['for-each-ref', '--contains', gone, '--format=%(refname)'],
    'worktree add': ({ home, gone }) => ['worktree', 'add', '--no-checkout', '--no-track', '-b', 'analysis-work/70', path.join(home, 'made'), gone],
    'update-ref': ({ gone }) => ['update-ref', '--no-deref', 'refs/heads/analysis/70', gone, '0'.repeat(gone.length)],
  };

  for (const way of Object.keys(WAYS)) {
    for (const [name, argsOf] of Object.entries(STEPS)) {
      test(`${way}, ${name}: nothing is started`, async (t) => {
        const plain = await open(way);
        const env = { PATH: process.env.PATH, HOME: plain.home, GIT_CONFIG_NOSYSTEM: '1' };
        spawnSync('git', argsOf(plain), { cwd: plain.top, env, stdio: 'ignore' });
        if (!plain.ran()) return t.skip('this git does not start it');
        const s = await open(way);
        const answer = await s.inProject(argsOf(s));
        assert.notEqual(answer.code, 0);
        assert.equal(s.ran(), false);
      });
    }

    test(`${way}, a question in the folder of the project: nothing is started`, async () => {
      const s = await open(way);
      assert.equal((await s.asked(s.folder, STEPS['rev-parse'](s))).trouble, 'git-refused');
      assert.equal(s.ran(), false);
    });
  }
});
