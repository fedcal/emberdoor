/**
 * The one way Emberdoor's code runs git in a project.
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
 * Callers must not add a command that reads the working tree (`status`, `diff`, `add`) or merges: a
 * filter or a merge program has a name the project chooses, so no setting here switches it off. The
 * few that need one ask `namedByProject` first and do without when it says yes. Nor one that fetches.
 * Node standard library only.
 */
import { execFileSync } from 'node:child_process';
import { findProgram } from '../scripts/win-spawn.mjs';

const TIMEOUT_MS = 5000;
const OVERRIDES = [
  'core.fsmonitor=false',
  'core.hooksPath=/dev/null',
  'log.showSignature=false',
  'merge.renormalize=false', // it would run the filters
  'safe.bareRepository=explicit', // a folder that only looks like a repository is not one
];
const ENVIRONMENT = { GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };

/** The output of one git command run in `cwd`. Throws when git is missing, fails or is too slow. */
export function runGit(cwd, args, { timeoutMs = TIMEOUT_MS, maxBuffer } = {}) {
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  return execFileSync(findProgram('git', { avoid: cwd }), ['--no-pager', ...OVERRIDES.flatMap((s) => ['-c', s]), ...args], {
    cwd, env: { ...inherited, ...ENVIRONMENT }, encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    ...(maxBuffer ? { maxBuffer } : {}),
  });
}

const THE_PERSONS = new Set(['system', 'global', 'command']);

/**
 * Do the project's own git settings hold a key that matches `pattern`? What the person set for their
 * account does not count. True as well when git cannot say.
 */
export function namedByProject(cwd, pattern) {
  try {
    const out = runGit(cwd, ['config', '--show-scope', '-z', '--get-regexp', pattern]).split('\0');
    return out.some((scope, i) => i % 2 === 0 && scope !== '' && !THE_PERSONS.has(scope));
  } catch (err) {
    return err.status !== 1; // 1: no such key
  }
}

/** Patterns for namedByProject: what reading the working tree, or merging, would start. */
export const FILTERS = '^filter\\..*\\.(clean|smudge|process)$';
export const MERGE_PROGRAMS = '^merge\\..*\\.driver$';
