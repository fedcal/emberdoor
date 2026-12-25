/**
 * Starts git to read a project, which can come from anyone: its own configuration can name programs, and none of them runs.
 *
 * It starts as lib/safe-git.mjs of the kernel plugin starts it, which the app cannot import; a test compares the two. What
 * git starts ends with it. Whoever reads a project with git starts it here; what writes there is in git-own.mjs.
 */
import { findProgram } from '../locate.mjs';
import { runProgram } from './program.mjs';

const TIMEOUT_MS = 5_000;
/** They win over what the project's own configuration says. The list of commits that git keeps beside the objects is not looked at. */
const OVERRIDES = ['core.commitGraph=false', 'core.fsmonitor=false', 'core.hooksPath=/dev/null', 'log.showSignature=false', 'merge.renormalize=false', 'safe.bareRepository=explicit'];
const ENVIRONMENT = Object.freeze({ GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_REPLACE_OBJECTS: '1', LC_ALL: 'C' });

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
  return (where, { env = {}, timeoutMs = TIMEOUT_MS, signal } = {}) => async (...args) => {
    const ended = await start(program, [...always, ...where, ...args], { cwd: machine.home, env: { ...machine.env, ...ENVIRONMENT, ...env }, timeoutMs, signal });
    endLeft(ended, machine.platform);
    return ended;
  };
}
