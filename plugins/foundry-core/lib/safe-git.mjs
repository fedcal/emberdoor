/**
 * The one way Foundry's code runs git in a project.
 *
 * git reads the project's own `.git/config`, and that file can name programs: a file monitor,
 * hooks, filters, a signature checker, a transport for objects missing from a partial clone. In a
 * project that arrived as an archive the file is the sender's. A folder of a clone can be laid out
 * as a repository with its own configuration too. Nothing here may start one of those programs.
 *
 *  - Settings given on the command line win over the project's (`OVERRIDES`).
 *  - `GIT_*` variables are dropped, then these are set: no transport is allowed, so nothing is
 *    fetched, on versions of git that know `GIT_NO_LAZY_FETCH` and on older ones.
 *  - Aliases cannot replace a built-in command, and a pager needs a terminal, which output never is.
 *
 * Callers must not add a command that reads the working tree (`status`, `diff`, `add`): a filter
 * has a name the project chooses, so no setting here switches it off. Nor one that fetches.
 * Node standard library only.
 */
import { execFileSync } from 'node:child_process';
import { findProgram } from '../scripts/win-spawn.mjs';

const TIMEOUT_MS = 5000;
const OVERRIDES = [
  'core.fsmonitor=false',
  'core.hooksPath=/dev/null',
  'log.showSignature=false',
  'safe.bareRepository=explicit', // a folder that only looks like a repository is not one
];
const ENVIRONMENT = { GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };

/** The output of one git command run in `cwd`. Throws when git is missing, fails or is too slow. */
export function runGit(cwd, args, { avoid = cwd, timeoutMs = TIMEOUT_MS } = {}) {
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  return execFileSync(findProgram('git', { avoid }), ['--no-pager', ...OVERRIDES.flatMap((s) => ['-c', s]), ...args], {
    cwd, env: { ...inherited, ...ENVIRONMENT }, encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
  });
}
