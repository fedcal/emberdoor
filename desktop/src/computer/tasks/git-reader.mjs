/**
 * Starts git to read a project, which can come from anyone: its own configuration can name programs, and none of them runs.
 *
 * It starts as lib/safe-git.mjs of the kernel plugin starts it, which the app cannot import; a test compares the two. What
 * git starts ends with it. A command that could start a program which the project names is not run (git-starts.mjs). Whoever reads a project with git starts it here; what writes there is in git-own.mjs.
 */
import { findProgram } from '../locate.mjs';
import { namedFor } from './git-starts.mjs';
import { runProgram } from './program.mjs';

const TIMEOUT_MS = 5_000;
/** They win over what the project's own configuration says. The list of commits that git keeps beside the objects is not looked at. */
const OVERRIDES = ['core.commitGraph=false', 'core.fsmonitor=false', 'core.hooksPath=/dev/null', 'diff.autoRefreshIndex=false', 'diff.submodule=short', 'format.pretty=medium', 'log.diffMerges=separate', 'log.showSignature=false', 'merge.renormalize=false', 'safe.bareRepository=explicit'];
/** A name under which no file can be: the list of replaced parents, which git would believe, is not read. */
export const NO_FILE = '/dev/null/?';
const ENVIRONMENT = Object.freeze({ GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_REPLACE_OBJECTS: '1', GIT_GRAFT_FILE: NO_FILE, LC_ALL: 'C' });
/** What a command that was not run answers, because the project names a program that it could start. */
const NOT_RUN = Object.freeze({ code: 128, stdout: '', stderr: '', reason: 'program-named', program: null });

/** Ends what a program that has ended left behind in its group. Windows has no such group. */
function endLeft({ program }, platform) {
  if (!program || platform === 'win32') return;
  try { process.kill(-program, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH' && error.code !== 'EPERM') throw error; }
}

/**
 * `(where, { env, timeoutMs, signal }) => (...args) => ended`, as runProgram answers, or null when git is not on this computer.
 * `where` is what says which repository, such as `['-C', project]`.
 */
export async function gitReaderOf(project, describe, start = runProgram) {
  const machine = await describe({ project });
  const program = await findProgram([machine.platform === 'win32' ? 'git.exe' : 'git'], machine);
  if (!program) return null;
  const always = ['--no-pager', ...OVERRIDES.flatMap((one) => ['-c', one])];
  return (where, { env = {}, timeoutMs = TIMEOUT_MS, signal } = {}) => {
    const run = async (args) => {
      const ended = await start(program, [...always, ...where, ...args], { cwd: machine.home, env: { ...machine.env, ...ENVIRONMENT, ...env }, timeoutMs, signal });
      endLeft(ended, machine.platform);
      return ended;
    };
    return async (...args) => (await namedFor(args, run, { isOpen: Object.hasOwn(env, 'GIT_ALLOW_PROTOCOL') }) === null ? run(args) : NOT_RUN);
  };
}
