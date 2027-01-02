/**
 * Runs git so that nothing of the project runs with it: in a repository of our own, empty and thrown away afterwards, over the
 * store of objects of the project. The project's settings, hooks, filters and attributes are in its repository, which is not
 * this one, so they are not even read. The person's own settings are left out as well. The few steps in the project's own
 * repository are not taken when its settings name a program that they could start (git-starts.mjs).
 */
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NO_FILE } from './git-reader.mjs';
import { namedFor } from './git-starts.mjs';
import { ownWriter } from './program.mjs';

const LOCAL_MS = 20_000;
/** git's own name for nothing, on every system: Node's `os.devNull` is `\\.\nul` on Windows, which git does not open. */
const NOTHING = '/dev/null';
export const QUIET = {
  GIT_CONFIG_GLOBAL: NOTHING, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '', GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1', GIT_GRAFT_FILE: NO_FILE, LC_ALL: 'C',
};
/**
 * For every step in the project's own repository, whose settings are read. Where an object is missing in a partial clone, git asks the
 * remote for it, through what these settings name: an older git, which does not know the first variable, is stopped by the second.
 * What goes out runs in our repository, and not with these.
 */
export const NOTHING_FETCHED = Object.freeze({ GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'none' });
/** For the same steps. */
export const HOOKS_OFF = Object.freeze(['-c', `core.hooksPath=${NOTHING}`, '-c', 'core.fsmonitor=false']);

/** The project can keep a list of its commits beside them (`objects/info/commit-graph`), and git believes it without looking at the commits. */
const NO_LIST = Object.freeze(['-c', 'core.commitGraph=false']);

export const no = (reason, detail) => ({ ok: false, reason, detail });
/**
 * Why this branch may not move, or null: somebody has it open, and the files in that `folder` would look changed. A folder in
 * the middle of a rebase is not named by git here; its own check at the end of the rebase then finds the branch elsewhere.
 */
export async function whyNotMove(askTheirs, ref) {
  const folder = (await askTheirs(['for-each-ref', '--format=%(worktreepath)', ref])).replace(/\n$/, '');
  return folder === '' ? null : { ...no('not-allowed', 'branch-in-use'), folder };
}
/** git did not answer, or its answer is not understood: `inOwn` then says that nothing was read. */
export class GitFailed extends Error {}

/** Whether git itself said that the folder is no repository. It says so in English when it is asked with `LC_ALL=C`. */
export const isNoRepository = ({ code, stderr }) => code === 128 && stderr.includes('not a git repository');

/** Where the project keeps its objects and references, or null when it is no repository. */
async function storeOf(run, project) {
  const answer = await run([...HOOKS_OFF, '-C', project, 'rev-parse', '--path-format=absolute', '--git-common-dir', '--show-object-format'], { env: NOTHING_FETCHED });
  if (isNoRepository(answer)) return null;
  const [common, format] = answer.stdout.split('\n');
  if (answer.code !== 0 || !path.isAbsolute(common)) throw new GitFailed('git did not say where the repository is');
  return { common, format };
}

/**
 * `run` answers as runProgram does. `inOwn(project, work)` gives `work` what it needs for our repository, and answers with what it
 * answers: `own` and `ask` are for our repository, `theirs` and `askTheirs` for that of the project. `mayRun(args)` stops the work
 * before it begins, where a later step of `theirs` would not be run.
 */
export function createOwnGit(given, startProgram) {
  const git = ownWriter('git', given, startProgram);
  const run = (args, more = {}) => git.start([...NO_LIST, ...args], { timeoutMs: LOCAL_MS, ...more, env: { ...QUIET, ...more.env } });
  async function must(args, more) {
    const { code, stdout } = await run(args, more);
    if (code !== 0) throw new GitFailed('git ended with an error');
    return stdout;
  }
  async function withStore(store, work) {
    const own = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-git-'));
    const env = { GIT_DIR: own, GIT_OBJECT_DIRECTORY: path.join(store.common, 'objects'), GIT_INDEX_FILE: path.join(own, 'index') };
    const at = (more = {}) => ({ ...more, env: { ...env, ...more.env } });
    const inProject = (args, more = {}) => run([...HOOKS_OFF, '--git-dir', store.common, ...args], { ...more, env: { ...more.env, ...NOTHING_FETCHED } });
    async function mayRun(args) {
      if (await namedFor(args, inProject) !== null) throw new GitFailed('the settings of the project name a program that git could start');
    }
    const theirs = async (args, more) => { await mayRun(args); return inProject(args, more); };
    async function askTheirs(args) {
      const { code, stdout } = await theirs(args);
      if (code !== 0) throw new GitFailed('git ended with an error');
      return stdout;
    }
    try {
      await must(['init', '--quiet', '--bare', '--template=', `--object-format=${store.format}`, own]);
      return await work({ own: (args, more) => run(args, at(more)), ask: (args, more) => must(args, at(more)), theirs, askTheirs, mayRun });
    } finally { await rm(own, { recursive: true, force: true }).catch(() => {}); }
  }
  async function inOwn(project, work) {
    try {
      const store = await storeOf(run, project);
      return store ? await withStore(store, work) : no('not-allowed', 'no-repository');
    } catch (error) {
      if (!(error instanceof GitFailed)) throw error;
      return no('not-allowed', 'git-refused');
    }
  }
  return { inOwn };
}
