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
import { execFileSync, spawnSync } from 'node:child_process';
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

/** What to start, and how, so that nothing the project configured is started with it. */
function prepared(cwd, args, extra = {}) {
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  return [findProgram('git', { avoid: cwd }), ['--no-pager', ...OVERRIDES.flatMap((s) => ['-c', s]), ...args], { cwd, env: { ...inherited, ...ENVIRONMENT, ...extra }, windowsHide: true }];
}

/** The person's own way to reach a remote, which a call with `network` keeps. */
const OF_THE_PERSON = /^GIT_(SSH|SSH_COMMAND|ASKPASS|CONFIG_(COUNT|KEY_\d+|VALUE_\d+|GLOBAL|SYSTEM|NOSYSTEM))$/i;
/** What git may reach with `network`: never `ext`, which is a program written in an address. */
const NETWORK = { GIT_ALLOW_PROTOCOL: 'file:git:http:https:ssh' };

/**
 * One git command for a caller that reads its exit code: `{ ok, status, out }`, `out` as bytes. What git
 * writes on its error stream is not returned, because it can hold an address with a credential.
 * `env` is what this process was given, `extra` what this one command needs. With `network` the command may
 * fetch or push; the caller asks `namedByProject(cwd, TRANSPORT_PROGRAMS)` first and does without when it says yes.
 */
export function askGit(cwd, args, { env = process.env, extra = {}, input = '', timeoutMs = TIMEOUT_MS, maxBuffer, network = false, spawn = spawnSync } = {}) {
  const theirs = network ? { ...Object.fromEntries(Object.entries(env).filter(([k]) => OF_THE_PERSON.test(k))), ...NETWORK } : {};
  const [program, all, options] = prepared(cwd, args, { LC_ALL: 'C', GCM_INTERACTIVE: 'never', ...theirs, ...extra });
  const r = spawn(program, all, { ...options, input, timeout: timeoutMs, ...(maxBuffer ? { maxBuffer } : {}) });
  return { ok: !r.error && r.status === 0, status: r.error ? null : r.status, out: r.stdout ?? Buffer.alloc(0) };
}

/** The output of one git command run in `cwd`. Throws when git is missing, fails or is too slow. */
export function runGit(cwd, args, { timeoutMs = TIMEOUT_MS, maxBuffer } = {}) {
  const [program, all, options] = prepared(cwd, args);
  return execFileSync(program, all, { ...options, encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'pipe', 'ignore'], ...(maxBuffer ? { maxBuffer } : {}) });
}

/**
 * As runGit, for a caller that has to know whether the answer is whole: `{ output, warnings }`, the
 * output as bytes. git exits 0 when it could not open a folder, and says so only on its error stream.
 * `input` is what the command reads.
 */
export function runGitWhole(cwd, args, { timeoutMs = TIMEOUT_MS, maxBuffer, input } = {}) {
  const [program, all, options] = prepared(cwd, args, { LC_ALL: 'C' });
  const r = spawnSync(program, all, { ...options, timeout: timeoutMs, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'], ...(input === undefined ? {} : { input }), ...(maxBuffer ? { maxBuffer } : {}) });
  if (r.error || r.status !== 0) throw r.error ?? Object.assign(new Error('git failed'), { status: r.status });
  return { output: r.stdout, warnings: r.stderr.toString('utf8').split('\n').filter((line) => line.trim() !== '') };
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
/** And what reaching a remote would start. git gives section and key in small letters. */
export const TRANSPORT_PROGRAMS = '^(core\\.(sshcommand|gitproxy|askpass)|credential\\.(.*\\.)?helper|remote\\..*\\.(uploadpack|receivepack|vcs))$';
