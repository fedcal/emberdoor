/**
 * Reads a file of the tasks as it is on the main branch of the project, and nowhere else: not in the working folder, not
 * on a branch of this computer, not on the branch of a task. Who may approve is decided with it.
 *
 *   read(project, name)   { state, text, branch, commit, folder, other }
 *
 * `text` is there only when `state` is `read`. The others are `absent`; `link` for what is not a plain file in a plain
 * folder; `size`; `text` for what is not UTF-8; `no-git`; `no-repository`; `no-main-branch`; `not-fetched`, when the remote did not
 * answer; `main-branch-differs`, when it names another main branch than this clone; `sign-in-in-address`, when the address of the
 * remote has a password in it; and `unreadable`, when git gave no answer or not the whole file. `folder` keeps the state of the project there, and `other` is the second one when it has the file as well.
 *
 * The main branch is the one that the remote `origin` names, as the clone knows it (`refs/remotes/origin/HEAD`). No name is
 * guessed and none is taken from a file of the project, which the author of a task can change.
 *
 * The rules (`tasks.json`) are fetched each time, and an older copy never takes their place. One commit
 * is fetched into an empty repository in the folder for temporary files, which is removed afterwards, and it has to be the
 * one that the remote named just before. The remote is asked to leave out the files that are too long to be read here, and
 * nothing that is missing is fetched later. Of the project only the address of the remote is taken, over https or ssh, with the
 * sign-in that the person has for git, and none of its objects. The project is only read. The map of the states is the one
 * that was fetched last, from the objects of the project.
 *
 * git is started as lib/safe-git.mjs of the kernel plugin starts it, which the app cannot import; a test compares the two. It
 * reads objects by their id, as they were recorded, and the text is compared with that id. What git starts ends with it.
 */
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FORMER, PRODUCT } from '../../core/identity.mjs';
import { looksLikeToken } from '../../core/secrets.mjs';
import { MAX_BYTES, needName, RULES_NAME } from '../../core/tasks/rules.mjs';
import { readVariable } from '../environment.mjs';
import { findProgram } from '../locate.mjs';
import { runProgram } from './program.mjs';

const TIMEOUT_MS = 5_000;
const NETWORK_MS = 20_000;
/** They win over what the project's own configuration says. The list of commits that git keeps beside the objects is not looked at. */
const OVERRIDES = ['core.commitGraph=false', 'core.fsmonitor=false', 'core.hooksPath=/dev/null', 'log.showSignature=false', 'merge.renormalize=false', 'safe.bareRepository=explicit'];
const ENVIRONMENT = Object.freeze({ GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_REPLACE_OBJECTS: '1', LC_ALL: 'C' });
/** Nobody is there to answer a question, and the sign-in is where the person keeps it. */
const SILENT = Object.freeze({ GIT_ASKPASS: '', SSH_ASKPASS_REQUIRE: 'never', GCM_INTERACTIVE: 'never' });
/** A connection on which nothing comes ends by itself, also when this app is not there any more to end it. */
const NOT_IDLE = [['http.lowSpeedLimit', '1'], ['http.lowSpeedTime', '20']];
const SIGN_IN = ['SSH_AUTH_SOCK', 'DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR'];

const REMOTE = 'refs/remotes/origin/';
const NAMED_THERE = /^ref: refs\/heads\/(.+)\tHEAD\n([0-9a-f]{40}|[0-9a-f]{64})\tHEAD$/m;
/** Oldest first, as in state-folder.mjs. */
const FOLDERS = Object.freeze([FORMER.folder, PRODUCT.folder]);
const PLAIN_FILE = /^100(?:644|755)$/;
const ENTRY = /^(\d{6}) \w+ ([0-9a-f]{40}|[0-9a-f]{64})\t([\s\S]+)$/;
const NOTHING = Object.freeze({ state: 'unreadable', text: null, branch: null, commit: null, folder: PRODUCT.folder, other: null });

/** A reason to stop, which is an answer and not a failure of the app. */
class Stop extends Error {}
const stop = (state) => { throw new Stop(state); };

/** Ends what a program that has ended left behind in its group. Windows has no such group. */
function endLeft({ program }, platform) {
  if (!program || platform === 'win32') return;
  try { process.kill(-program, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH' && error.code !== 'EPERM') throw error; }
}

/** `(where, options) => (...args) => { code, stdout, stderr }`, or null when git is not on this computer. `where` says which repository. */
async function starterOf(project, describe, start) {
  const machine = await describe({ project });
  const program = await findProgram([machine.platform === 'win32' ? 'git.exe' : 'git'], machine);
  if (!program) return null;
  const always = ['--no-pager', ...OVERRIDES.flatMap((one) => ['-c', one])];
  return (where, { env = {}, timeoutMs = TIMEOUT_MS, silence = 'unreadable' } = {}) => async (...args) => {
    const ended = await start(program, [...always, ...where, ...args], { cwd: machine.home, env: { ...machine.env, ...ENVIRONMENT, ...env }, timeoutMs });
    endLeft(ended, machine.platform);
    return ended.code === null ? stop(silence) : ended;
  };
}

/** What a command printed; one that failed gave no answer. */
async function whole(asked, otherwise = 'unreadable') {
  const { code, stdout } = await asked;
  return code === 0 ? stdout : stop(otherwise);
}

async function mainOf(git) {
  const { code, stderr } = await git('rev-parse', '--git-dir');
  if (code !== 0) stop(stderr.includes('not a git repository') ? 'no-repository' : 'unreadable');
  const named = await git('symbolic-ref', '-q', `${REMOTE}HEAD`);
  const ref = named.stdout.trim();
  if (named.code !== 0 || !ref.startsWith(REMOTE)) stop('no-main-branch');
  const at = await git('rev-parse', '--verify', '-q', ref);
  return at.code === 0 ? { branch: ref.slice(REMOTE.length), commit: at.stdout.trim() } : stop('no-main-branch');
}

/** The kind of the ids of the project, and its place in the repository. */
async function layoutOf(git) {
  const lines = (await whole(git('rev-parse', '--show-object-format', '--show-prefix'))).split('\n');
  const [format, prefix] = lines;
  return lines.length === 3 ? { format, prefix } : stop('unreadable');
}

/** `scheme://`, `host:path` and `me@host:path`. Anything else is a place on this computer or on its network, or a program of git. */
const SCHEME = /^([a-z][a-z0-9+.-]*):\/\//;
const SSH_SHORT = /^(?:[^/\\:@[\]]+@)?(?:\[[^\]/\\]+\]|[^/\\:@[\]]{2,}):(?!:|\/\/)/;
const kindOf = (address) => SCHEME.exec(address)?.[1] ?? (SSH_SHORT.test(address) ? 'ssh' : 'file');
/** What stands before the host, to the last `@`: git and what it starts do not agree on which one counts. */
const signInOf = (address) => /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)@/i.exec(address)?.[1] ?? '';

/** The address of the remote, when git may be given it. It comes from the project, so it brings no sign-in: git would give that to the person's own store. */
async function addressOf(git, protocols) {
  const [address] = (await whole(git('config', '-z', '--get-all', 'remote.origin.url'), 'not-fetched')).split('\0');
  if (signInOf(address).includes(':') || looksLikeToken(address)) stop('sign-in-in-address');
  return protocols.split(':').includes(kindOf(address)) ? address : stop('not-fetched');
}

/** Settings as git reads them from its environment. */
const settingsOf = (pairs) => Object.fromEntries([['GIT_CONFIG_COUNT', String(pairs.length)], ...pairs.flatMap(([key, value], i) => [[`GIT_CONFIG_KEY_${i}`, key], [`GIT_CONFIG_VALUE_${i}`, value]])]);

/** Leaves out the files of this length and above, which are longer than any that is read here. */
const NO_LONG_FILES = `--filter=blob:limit=${MAX_BYTES + 1}`;
const FETCH = ['fetch', '-q', '--depth=1', '--no-tags', '--no-write-fetch-head', '--no-recurse-submodules', '--no-auto-maintenance'];

/**
 * Fetches the last commit without its long files, and says whether some may be missing. A server that does not know the filter
 * sends them all. One that refuses it is asked again without: git has noted the filter by then, so it is taken back by name.
 */
async function fetchLast(ask, refspec) {
  if ((await ask(...FETCH, NO_LONG_FILES, 'origin', refspec)).code === 0) return true;
  await whole(ask(...FETCH, '--no-filter', 'origin', refspec), 'not-fetched');
  return false;
}

/**
 * Asks the remote for its main branch, in the empty folder `copy`, and answers `{ git, commit, prefix, filtered }` to read it with.
 * Everything in it came from the remote in this call. When the branch moved between the two questions, nothing is read.
 */
async function fetchInto(copy, { start, git, known, signIn, protocols, networkMs }) {
  const address = await addressOf(git, protocols);
  const { format, prefix } = await layoutOf(git);
  await whole(start([])('init', '-q', '--bare', '--template=', `--object-format=${format}`, copy), 'not-fetched');
  const where = ['--git-dir', copy];
  const env = { ...settingsOf([['remote.origin.url', address], ...NOT_IDLE]), ...SILENT, ...signIn, GIT_ALLOW_PROTOCOL: protocols };
  const ask = start(where, { env, timeoutMs: networkMs, silence: 'not-fetched' });
  const [, there, named] = NAMED_THERE.exec(await whole(ask('ls-remote', '--symref', 'origin', 'HEAD'), 'not-fetched')) ?? stop('not-fetched');
  if (there !== known.branch) stop('main-branch-differs');
  const ref = `${REMOTE}${there}`;
  const filtered = await fetchLast(ask, `+refs/heads/${there}:${ref}`);
  const reading = start(where);
  const commit = (await whole(reading('rev-parse', '--verify', '-q', ref), 'not-fetched')).trim();
  return commit === named ? { git: reading, commit, prefix, filtered } : stop('not-fetched');
}

/** `path => { mode, id }` of those paths that the commit has. `prefix` is where the project is, for a repository that is not looked at from there. */
async function entriesAt({ git, commit, prefix }, paths) {
  const listed = (await whole(git('ls-tree', '-z', commit, '--', ...paths.map((one) => `${prefix}${one}`)))).split('\0').filter(Boolean);
  return new Map(listed.map((line) => { const [, mode, id, file] = ENTRY.exec(line) ?? stop('unreadable'); return [file.slice(prefix.length), { mode, id }]; }));
}

/** Which folder keeps the state, by the rule of state-folder.mjs, but in the commit and not on the disk. */
async function placeAt(from, name) {
  const [folders, inside] = [await entriesAt(from, FOLDERS), await entriesAt(from, FOLDERS.flatMap((one) => [`${one}/config.json`, `${one}/${name}`]))];
  const present = FOLDERS.filter((one) => folders.has(one));
  const folder = present.findLast((one) => inside.has(`${one}/config.json`)) ?? present[0] ?? PRODUCT.folder;
  const other = present.find((one) => one !== folder && inside.has(`${one}/${name}`)) ?? null;
  return { place: { folder, other }, holder: folders.get(folder), file: inside.get(`${folder}/${name}`) };
}

/** The id that git gives to these bytes: that of a repository, which is SHA-1 in most of them, not a choice made here. */
const idOf = (bytes, { length }) => createHash(length === 40 ? 'sha1' : 'sha256').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

/** The folder lists the file, so one that the filter left out is known to be there. `-e` ends with 1 for what is missing, and with more for a failure. */
const wasLeftOut = async ({ git, filtered }, { id }) => filtered && (await git('cat-file', '-e', id)).code === 1;

async function textOf(from, { holder, file }) {
  const { git } = from;
  if (holder && holder.mode !== '040000') stop('link');
  if (!file) stop('absent');
  if (!PLAIN_FILE.test(file.mode)) stop('link');
  if (await wasLeftOut(from, file) || Number(await whole(git('cat-file', '-s', file.id))) > MAX_BYTES) stop('size');
  const text = await whole(git('cat-file', 'blob', file.id));
  if (idOf(Buffer.from(text), file.id) === file.id) return text;
  // What was not UTF-8 has become this mark on its way here.
  return stop(text.includes('\uFFFD') ? 'text' : 'unreadable');
}

/** For the tests: `protocols` are those by which a remote may be asked, for `networkMs` each time, `temporary` is where the copy is made, and `startProgram` starts git. */
export function createMainBranchFile({ workbench: { describe }, env = {} }, { protocols = 'https:ssh', networkMs = NETWORK_MS, temporary = os.tmpdir(), startProgram = runProgram } = {}) {
  const signIn = Object.fromEntries(SIGN_IN.map((key) => [key, readVariable(env, key)]).filter(([, value]) => value !== undefined));

  /** `act` is given what to read from, which is there only while it runs. */
  async function withLatest(asked, act) {
    const copy = await mkdtemp(path.join(temporary, `${PRODUCT.command}-main-`)).catch(() => stop('not-fetched'));
    try { return await act(await fetchInto(copy, { ...asked, signIn, protocols, networkMs })); } finally {
      // What cannot be removed is left to the system, which empties that folder: the answer is still the right one.
      await rm(copy, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    }
  }

  async function read(project, name) {
    needName(name);
    let known = NOTHING;
    try {
      const start = await starterOf(project, describe, startProgram) ?? stop('no-git');
      const git = start(['-C', project]);
      known = { ...known, ...await mainOf(git) };
      const readFrom = async (from) => {
        known = { ...known, commit: from.commit };
        const { place, ...there } = await placeAt(from, name);
        known = { ...known, ...place };
        return Object.freeze({ ...known, state: 'read', text: await textOf(from, there) });
      };
      if (name !== RULES_NAME) return await readFrom({ git, commit: known.commit, prefix: '' });
      return await withLatest({ start, git, known }, readFrom);
    } catch (error) {
      if (!(error instanceof Stop)) throw error;
      return Object.freeze({ ...known, state: error.message });
    }
  }
  return Object.freeze({ read });
}
