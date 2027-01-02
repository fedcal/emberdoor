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
 *  - Objects and the parents of a commit are read as they were recorded: the replacements (`git replace`) and the
 *    graft file of a clone are not used.
 *  - Aliases cannot replace a built-in command, and a pager needs a terminal, which output never is.
 *
 * What no setting switches off has a name that the project chooses: a filter, a merge program, a hook
 * named in the settings. `STARTS` says which command can start one. Before such a command git is asked
 * what the project names, and the command is not run where that can start: the error has `named`, the
 * key. A command that is not in the table is not run at all, and neither is a form that `OTHER_FORMS` names.
 * None may fetch: the three commands for a remote run only for `askRemote` (lib/reach-remote.mjs), which
 * opens a way to it and has rules of its own.
 * Node standard library only.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { findProgram } from '../scripts/win-spawn.mjs';

const TIMEOUT_MS = 5000;
const OVERRIDES = [
  'core.fsmonitor=false',
  'core.hooksPath=/dev/null',
  'diff.autoRefreshIndex=false', // it writes the index, and that can start a hook
  'diff.submodule=short', // `log -p` would run git in a submodule, with the settings of that one
  'format.pretty=medium', // a format of the project can ask for the signature, and a program checks it
  'log.diffMerges=separate', // `log -m` takes its form from here, and in one of them git makes the merge again, with its programs
  'log.showSignature=false',
  'merge.renormalize=false', // it would run the filters
  'safe.bareRepository=explicit', // a folder that only looks like a repository is not one
];
/** A path that no system can open. For a file that is there, also an empty one, git prints an advice on every call. */
const NO_FILE = '/dev/null/?';
const ENVIRONMENT = { GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_REPLACE_OBJECTS: '1', GIT_GRAFT_FILE: NO_FILE };

/** What to start, and how, so that nothing the project configured is started with it. */
function prepared(cwd, args, extra = {}, { env = process.env, settings = [] } = {}) {
  const inherited = Object.fromEntries(Object.entries(env).filter(([k]) => !/^GIT_/i.test(k)));
  return [findProgram('git', { avoid: cwd }), ['--no-pager', ...[...OVERRIDES, ...settings].flatMap((s) => ['-c', s]), ...args], { cwd, env: { ...inherited, ...ENVIRONMENT, ...extra }, windowsHide: true }];
}

// Names of settings as git lists them, one byte to a character: a name can hold any byte.
// The last one: Git LFS, set for the account, starts the extensions that a repository names.
const FILTERS = /^(?:filter\..*\.(?:clean|smudge|process)|lfs\.extension\..*)$/s;
const MERGE_PROGRAMS = /^merge\..*\.driver$/s;
const HOOKS = /^hook\..*\.(?:command|event)$/s;

/** The git commands that Emberdoor runs, each with the settings that can make it start a program. */
export const STARTS = Object.freeze({
  status: [FILTERS, HOOKS],
  diff: [FILTERS, HOOKS],
  'update-index': [FILTERS, HOOKS],
  'read-tree': [FILTERS, HOOKS],
  'merge-tree': [MERGE_PROGRAMS, HOOKS],
  'update-ref': [HOOKS],
  'write-tree': [HOOKS], // it also writes the list of files, when that one is not of the last tree
  ...Object.fromEntries(['cat-file', 'check-ignore', 'commit-tree', 'config', 'diff-tree', 'for-each-ref', 'grep', 'hash-object', 'log', 'ls-files', 'ls-tree', 'merge-base', 'mktree', 'remote', 'rev-list', 'rev-parse', 'show', 'symbolic-ref', 'worktree'].map((c) => [c, []])),
});

/** Two options that keep git from every program that shows a difference. */
const NO_PROGRAM = String.raw`(?=.*\0--no-ext-diff(?:\0|$))(?=.*\0--no-textconv(?:\0|$))`;
const ASKED_FOR = String.raw`\0--(?:ext|textc|show-si)|%\(?G`;
/**
 * Forms of these commands that start something which the table does not name: a converter, a signature checker, an editor, a
 * filter, or the hook of a name that is written. Nothing here needs one of them. This is a second line: it stops the forms that it
 * names, and not every spelling that git takes for them. The first line is what Emberdoor asks for, `OVERRIDES` and `STARTS`, so a
 * new call is looked at by a person and tried against a repository that names programs (foreign-settings.test.mjs). Each is
 * compared with the words up to `--`, every one of them after a zero byte.
 */
export const OTHER_FORMS = Object.freeze({
  'cat-file': /\0--(?:t|filters)/,
  'commit-tree': /\0(?:-S|--g)/,
  config: /\0(?:-e(?:\0|$)|--e|edit(?:\0|$))/,
  diff: new RegExp(String.raw`^(?!${NO_PROGRAM})|${ASKED_FOR}`, 's'),
  'diff-tree': new RegExp(ASKED_FOR),
  'for-each-ref': /%\(\*?signature/,
  grep: /\0(?:-\w*O|--(?:op|textc))/,
  'hash-object': /^(?!.*\0--no-f(?:\0|$|i))/s,
  log: new RegExp(String.raw`${ASKED_FOR}|^(?!${NO_PROGRAM}).*\0(?:-\w*[pucwbUGSL]|--(?:pat|bin|cc|u|rem|ig|dd))`, 's'),
  'ls-files': /\0(?:-\w*m|--m)/,
  remote: /^(?!(?:\0(?:-v|get-url(?:\0.*)?))?$)/s,
  'rev-list': /%\(?G/,
  show: new RegExp(String.raw`${ASKED_FOR}|^(?!${NO_PROGRAM}|.*\0(?:-s|--no-patch)(?:\0|$)|(?:\0-[^\0]*)*\0[^-\0][^\0]*:[^\0]*$)`, 's'),
  'symbolic-ref': /\0(?:-d|-m|--d)|\0[^-\0][^\0]*\0(?:.*\0)?[^-\0]/s,
  worktree: /^(?!\0list(?:\0|$))/,
});
/** Whether these words after a command ask for one of them. */
function isOtherForm(command, words) {
  const end = words.indexOf('--');
  return Object.hasOwn(OTHER_FORMS, command) && OTHER_FORMS[command].test((end < 0 ? words : words.slice(0, end)).map((word) => `\0${word}`).join(''));
}

/** For these the caller has to open a way to a remote. Only `askRemote` does, and it has just asked about every setting, hooks among them. */
const TO_A_REMOTE = new Set(['ls-remote', 'fetch', 'push']);
const opensAWay = (extra) => extra !== undefined && Object.hasOwn(extra, 'GIT_ALLOW_PROTOCOL');

/** The place of the command, after the options of git itself. */
function commandAt(args) {
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) i += args[i] === '-C' || args[i] === '-c' ? 2 : 1;
  return i;
}

const THE_PERSONS = new Set(['system', 'global', 'command']);

/** The first setting of the project, and not of the person's account, that matches: as it may be printed, or null. */
function namedByProject(cwd, options, patterns, timeout, { spawn = spawnSync, ...given } = {}) {
  const [program, all, how] = prepared(cwd, [...options, 'config', '--show-scope', '-z', '--name-only', '--list'], {}, given);
  const r = spawn(program, all, { ...how, timeout, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  if (r.error || r.status !== 0) throw r.error ?? Object.assign(new Error('git could not say which settings this repository has'), { status: r.status });
  const fields = r.stdout.toString('latin1').split('\0');
  if (fields.pop() !== '' || fields.length % 2) return 'settings that cannot be told';
  const key = fields.find((k, i) => i % 2 === 1 && !THE_PERSONS.has(fields[i - 1]) && patterns.some((p) => p.test(k)));
  return key === undefined ? null : key.replace(/[^\w.-]/g, '?').slice(0, 80);
}

/** Throws where the command would start a program that the project names. `given`: what `askGit` starts git with. */
function refuseToStart(cwd, args, timeout, { extra, ...given } = {}) {
  if (args.length === 1 && args[0] === '--exec-path') return; // where git is installed: it reads no repository
  const at = commandAt(args);
  const command = args[at];
  if (TO_A_REMOTE.has(command) && opensAWay(extra)) return;
  if (!Object.hasOwn(STARTS, command ?? '')) throw new Error(`${command ?? 'nothing'} is not a git command that Emberdoor runs`);
  if (isOtherForm(command, args.slice(at + 1))) throw new Error(`${command} with these options is not a git command that Emberdoor runs`);
  if (!STARTS[command].length) return;
  const named = namedByProject(cwd, args.slice(0, at), STARTS[command], timeout, given);
  if (named !== null) throw Object.assign(new Error(`the git settings of this repository name a program (${named}) that \`git ${command}\` can start, so it was not run. If the program is yours, set it for your account with \`git config --global\` and take it out of the settings of this repository`), { named });
}

/**
 * One git command for a caller that reads its exit code: `{ ok, status, out }`, `out` as bytes. What git
 * writes on its error stream is not returned, because it can hold an address with a credential.
 * `extra` are variables that this one command needs, `settings` more settings for its command line, and `env` what it
 * inherits in place of what this process has. No `GIT_*` variable of either is passed on.
 * A command that is not run (`STARTS`) throws, as in `runGit`: that is no answer of git.
 */
export function askGit(cwd, args, { env, settings, extra = {}, input = '', timeoutMs = TIMEOUT_MS, maxBuffer, spawn = spawnSync } = {}) {
  refuseToStart(cwd, args, timeoutMs, { env, settings, extra, spawn });
  const [program, all, options] = prepared(cwd, args, { LC_ALL: 'C', GCM_INTERACTIVE: 'never', ...extra }, { env, settings });
  const r = spawn(program, all, { ...options, input, timeout: timeoutMs, ...(maxBuffer ? { maxBuffer } : {}) });
  return { ok: !r.error && r.status === 0, status: r.error ? null : r.status, out: r.stdout ?? Buffer.alloc(0) };
}

/** The output of one git command run in `cwd`. Throws when git is missing, fails, is too slow or is not run (`STARTS`). */
export function runGit(cwd, args, { timeoutMs = TIMEOUT_MS, maxBuffer } = {}) {
  refuseToStart(cwd, args, timeoutMs);
  const [program, all, options] = prepared(cwd, args);
  return execFileSync(program, all, { ...options, encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'pipe', 'ignore'], ...(maxBuffer ? { maxBuffer } : {}) });
}

/**
 * As runGit, for a caller that has to know whether the answer is whole: `{ output, warnings }`, the
 * output as bytes. git exits 0 when it could not open a folder, and says so only on its error stream.
 * `input` is what the command reads.
 */
export function runGitWhole(cwd, args, { timeoutMs = TIMEOUT_MS, maxBuffer, input } = {}) {
  refuseToStart(cwd, args, timeoutMs);
  const [program, all, options] = prepared(cwd, args, { LC_ALL: 'C' });
  const r = spawnSync(program, all, { ...options, timeout: timeoutMs, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'], ...(input === undefined ? {} : { input }), ...(maxBuffer ? { maxBuffer } : {}) });
  if (r.error || r.status !== 0) throw r.error ?? Object.assign(new Error('git failed'), { status: r.status });
  return { output: r.stdout, warnings: r.stderr.toString('utf8').split('\n').filter((line) => line.trim() !== '') };
}
