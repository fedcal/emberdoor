/**
 * The branch of a task, `<key>`, read without the working folder: its last commit, the files of that commit and the ones that
 * changed since it left the main branch. Then the checks that the platform ran on that very commit. Everything only reads.
 *
 *   read(project, key)     { state: 'found', commit, changed, fileAt(path) } | { state: 'absent'|'no-repository'|'unreadable' }
 *   checks(place, commit)  'green' | 'red' | 'none'
 */
import { checksOf } from '../../core/remote-facts.mjs';
import { pathsOf } from '../../core/remote-paths.mjs';
import { createGithubCalls } from './github-calls.mjs';
import { gitReaderOf } from './git-reader.mjs';
import { ownWriter } from './program.mjs';

const LARGEST = 1024 * 1024;

async function headOf(git, key) {
  for (const ref of [`refs/heads/${key}`, `refs/remotes/origin/${key}`]) {
    const { code, stdout } = await git('rev-parse', '--verify', '-q', `${ref}^{commit}`);
    if (code === 0) return stdout.trim();
  }
  return null;
}

/** Null when nobody can say since where: the main branch is not named, or git gave no answer. */
async function changedIn(git, commit) {
  const { code, stdout } = await git('diff', '--name-only', '-z', '--no-renames', '--relative', `refs/remotes/origin/HEAD...${commit}`);
  return code === 0 ? stdout.split('\0').filter(Boolean) : null;
}

/** The text of one file of the commit: null when it is not there, or too long to be read. It throws when git cannot say. */
const reader = (git, commit) => async (path) => {
  const at = `${commit}:./${path}`;
  const size = await git('cat-file', '-s', at);
  if (size.code === null) throw new Error('git gave no answer');
  if (size.code !== 0 || Number(size.stdout) > LARGEST) return null;
  const file = await git('cat-file', 'blob', at);
  if (file.code !== 0) throw new Error('git gave no answer');
  return file.stdout;
};

export function createTaskWork(given, { startProgram, gitProgram, now = () => new Date() } = {}) {
  const calls = createGithubCalls({ gh: ownWriter('gh', given, startProgram), now });
  return Object.freeze({
    async read(project, key) {
      const start = await gitReaderOf(project, given.workbench.describe, gitProgram);
      if (!start) return { state: 'unreadable' };
      const git = start(['-C', project]);
      const inside = await git('rev-parse', '--git-dir');
      if (inside.code !== 0) return { state: inside.code === null ? 'unreadable' : 'no-repository' };
      const commit = await headOf(git, key);
      if (!commit) return { state: 'absent' };
      return { state: 'found', commit, changed: await changedIn(git, commit), fileAt: reader(git, commit) };
    },
    async checks(repository, commit) {
      const paths = pathsOf(repository);
      const asked = await Promise.all([calls.get(paths.checks(commit)), calls.get(paths.status(commit))]);
      const [runs, combined] = asked.map((answer) => (answer.ok ? { state: 'read', body: answer.body } : { state: 'unreadable', body: null }));
      const said = checksOf(runs, combined);
      if (said.failed > 0) return 'red';
      return said.state === 'read' && said.passed > 0 && said.running === 0 && said.unclear === 0 ? 'green' : 'none';
    },
  });
}
