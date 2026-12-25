/** A real repository with its platform, a folder beside it, for the tests of an analysis on its branch. Nothing of the person's own git is read. */
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as files from '../../src/computer/files.mjs';

const PERSON = { GIT_AUTHOR_NAME: 'Luca', GIT_AUTHOR_EMAIL: 'luca@example.invalid', GIT_COMMITTER_NAME: 'Luca', GIT_COMMITTER_EMAIL: 'luca@example.invalid', GIT_AUTHOR_DATE: '2026-12-24T09:00:00Z', GIT_COMMITTER_DATE: '2026-12-24T09:00:00Z' };

/** All that a save must leave alone: the index, where HEAD is, the files, and every branch that is not of an analysis. */
const stateOf = (top, git) => async () => [
  await readFile(path.join(top, '.git/index'), 'base64'), await readFile(path.join(top, '.git/HEAD'), 'utf8'), await readFile(path.join(top, 'README.md'), 'utf8'),
  (await readdir(top, { recursive: true })).filter((name) => !name.startsWith('.git')).toSorted(), git('for-each-ref', '--format=%(refname) %(objectname)').split('\n').filter((line) => !line.includes('/analysis/')),
];

/** `platform: false` is a project that is only on this computer; `at` is where in the repository the project is opened. */
export async function repository({ platform = true, at = '.', signed = true } = {}) {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'analysis-')));
  const [top, remote] = [path.join(home, 'work/orders'), path.join(home, 'platform.git')];
  const folder = path.join(top, at);
  await mkdir(folder, { recursive: true });
  const env = { PATH: process.env.PATH, HOME: home, GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => execFileSync('git', args, { cwd: top, env: { ...env, ...PERSON }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  git('init', '-q', '-b', 'main');
  await writeFile(path.join(top, 'README.md'), 'one\n');
  git('add', '.');
  git('commit', '-q', '-m', 'first');
  if (signed) { git('config', 'user.name', 'Marta Riva'); git('config', 'user.email', 'marta@example.invalid'); }
  if (platform) {
    git('init', '-q', '--bare', '-b', 'main', remote);
    git('remote', 'add', 'origin', remote);
    git('push', '-q', 'origin', 'main');
    git('fetch', '-q');
    git('remote', 'set-head', 'origin', 'main');
  }
  // Somebody is in the middle of something else, on a branch of their own.
  git('checkout', '-q', '-b', 'feature/other');
  await writeFile(path.join(top, 'README.md'), 'not saved yet\n');
  await writeFile(path.join(top, 'new.txt'), 'not added yet\n');
  const workbench = { describe: async () => ({ env, searchPath: process.env.PATH,platform: process.platform, home, files }) };
  /** Another person's commit on a branch, made without the working folder of this one: `{ path: text or null }`. */
  async function commit(branch, change, message = 'by hand') {
    const other = await mkdtemp(path.join(home, 'other-'));
    const inOther = (...args) => execFileSync('git', args, { cwd: other, env: { ...env, ...PERSON }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    let from = 'main';
    try { git('rev-parse', '--verify', '-q', `refs/heads/${branch}`); from = branch; } catch { /* a new one */ }
    git('worktree', 'add', '-q', '--detach', other, from);
    for (const [name, text] of Object.entries(change)) {
      await mkdir(path.dirname(path.join(other, name)), { recursive: true });
      if (text === null) await rm(path.join(other, name)); else await writeFile(path.join(other, name), text);
    }
    for (const args of [['add', '-A'], ['commit', '-q', '--allow-empty', '-m', message]]) inOther(...args);
    const made = inOther('rev-parse', 'HEAD');
    git('worktree', 'remove', '--force', other);
    git('update-ref', `refs/heads/${branch}`, made);
    return made;
  }
  return {
    home, top, folder, remote, git, commit,
    given: { env, workbench, project: { folder: () => folder, changing: (act) => act } },
    state: stateOf(top, git),
    refs: () => git('for-each-ref', '--format=%(refname)', 'refs/heads/analysis', 'refs/remotes/origin/analysis').split('\n').filter(Boolean),
    there: () => (platform ? git('--git-dir', remote, 'for-each-ref', '--format=%(refname) %(objectname)').split('\n').filter(Boolean) : null),
    done: () => rm(home, { recursive: true, force: true }),
  };
}
