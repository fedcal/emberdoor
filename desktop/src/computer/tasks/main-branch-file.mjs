/**
 * Reads a file of the tasks as it is on the main branch of the project, and nowhere else: not in the working folder, not
 * on a branch of this computer, not on the branch of a task. Who may approve is decided with it.
 *
 *   read(project, name)      { state, text, branch, commit, folder, other }
 *   latest(project, names)   { [name]: the same }, all fetched now and out of one commit, also the map of the states
 *   remote(project)          { state: 'read', address, format }, where the remote is and the kind of its ids, or a state without them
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
 * sign-in that the person has for git, and none of its objects. The project is only read. For `read` the map of the
 * states is the one that was fetched last, from the objects of the project: a change that nobody is asked about needs `latest`.
 *
 * latest-branches.mjs asks the remote in the same way, with the pieces that this file gives it.
 *
 * git is started by git-reader.mjs. It reads objects by their id, as they were recorded, and the text is compared with that id.
 */
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FORMER, PRODUCT } from '../../core/identity.mjs';
import { looksLikeToken } from '../../core/secrets.mjs';
import { MAX_BYTES, needNameToRead, RULES_NAME } from '../../core/tasks/rules.mjs';
import { readVariable } from '../environment.mjs';
import { gitReaderOf } from './git-reader.mjs';

const NETWORK_MS = 20_000;
/** Nobody is there to answer a question, and the sign-in is where the person keeps it. */
export const SILENT = Object.freeze({ GIT_ASKPASS: '', SSH_ASKPASS_REQUIRE: 'never', GCM_INTERACTIVE: 'never' });
/** A connection on which nothing comes ends by itself, also when this app is not there any more to end it. */
export const NOT_IDLE = [['http.lowSpeedLimit', '1'], ['http.lowSpeedTime', '20']];
const SIGN_IN = ['SSH_AUTH_SOCK', 'DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR'];

/** What the person's own sign-in needs from their environment. */
export const signInOf = (env) => Object.fromEntries(SIGN_IN.map((key) => [key, readVariable(env, key)]).filter(([, value]) => value !== undefined));

const REMOTE = 'refs/remotes/origin/';
const NAMED_THERE = /^ref: refs\/heads\/(.+)\tHEAD\n([0-9a-f]{40}|[0-9a-f]{64})\tHEAD$/m;
/** Oldest first, as in state-folder.mjs. */
const FOLDERS = Object.freeze([FORMER.folder, PRODUCT.folder]);
const PLAIN_FILE = /^100(?:644|755)$/;
const ENTRY = /^(\d{6}) \w+ ([0-9a-f]{40}|[0-9a-f]{64})\t([\s\S]+)$/;
const NOTHING = Object.freeze({ state: 'unreadable', text: null, branch: null, commit: null, folder: PRODUCT.folder, other: null });

/** A reason to stop, which is an answer and not a failure of the app. */
export class Stop extends Error {}
export const stop = (state) => { throw new Stop(state); };

/** What starts git, as in git-reader.mjs, and stops with `silence` when it gives no answer. */
export async function starterOf(project, describe, startProgram) {
  const start = await gitReaderOf(project, describe, startProgram);
  return start && ((where, { silence = 'unreadable', ...options } = {}) => {
    const git = start(where, options);
    const answered = async (...args) => { const ended = await git(...args); return ended.code === null ? stop(silence) : ended; };
    return answered;
  });
}

/** What a command printed; one that failed gave no answer. */
export async function whole(asked, otherwise = 'unreadable') {
  const { code, stdout } = await asked;
  return code === 0 ? stdout : stop(otherwise);
}

export async function mainOf(git) {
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
const nameInAddress = (address) => /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)@/i.exec(address)?.[1] ?? '';

/** The address of the remote, when git may be given it. It comes from the project, so it brings no sign-in: git would give that to the person's own store. */
export async function addressOf(git, protocols) {
  const [address] = (await whole(git('config', '-z', '--get-all', 'remote.origin.url'), 'not-fetched')).split('\0');
  if (nameInAddress(address).includes(':') || looksLikeToken(address)) stop('sign-in-in-address');
  return protocols.split(':').includes(kindOf(address)) ? address : stop('not-fetched');
}

/** Settings as git reads them from its environment. */
export const settingsOf = (pairs) => Object.fromEntries([['GIT_CONFIG_COUNT', String(pairs.length)], ...pairs.flatMap(([key, value], i) => [[`GIT_CONFIG_KEY_${i}`, key], [`GIT_CONFIG_VALUE_${i}`, value]])]);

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

/** The answer for a reason to stop, with what was known by then. Every other error goes on. */
function stoppedAt(error, known) {
  if (!(error instanceof Stop)) throw error;
  return Object.freeze({ ...known, state: error.message });
}

/** One file out of a commit. That it is not there, or cannot be read, says nothing of the others. */
async function answerOf(from, project, name) {
  let known = { ...project, commit: from.commit };
  try {
    const { place, ...there } = await placeAt(from, name);
    known = { ...known, ...place };
    return Object.freeze({ ...known, state: 'read', text: await textOf(from, there) });
  } catch (error) { return stoppedAt(error, known); }
}

/** For the tests: `protocols` are those by which a remote may be asked, for `networkMs` each time, `temporary` is where the copy is made, and `startProgram` starts git. */
export function createMainBranchFile({ workbench: { describe }, env = {} }, { protocols = 'https:ssh', networkMs = NETWORK_MS, temporary = os.tmpdir(), startProgram } = {}) {
  const signIn = signInOf(env);

  /** `act` is given what to read from, which is there only while it runs. */
  async function withLatest(asked, act) {
    const copy = await mkdtemp(path.join(temporary, `${PRODUCT.command}-main-`)).catch(() => stop('not-fetched'));
    try { return await act(await fetchInto(copy, { ...asked, signIn, protocols, networkMs })); } finally {
      // What cannot be removed is left to the system, which empties that folder: the answer is still the right one.
      await rm(copy, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    }
  }

  /** `{ [name]: answer }`. `from` gives `act` what to read from; what stops it is the answer for every name. */
  async function readAll(project, names, from) {
    let known = NOTHING;
    try {
      const start = await starterOf(project, describe, startProgram) ?? stop('no-git');
      const git = start(['-C', project]);
      known = { ...known, ...await mainOf(git) };
      return await from({ start, git, known }, async (source) => {
        const answers = [];
        for (const name of names) answers.push([name, await answerOf(source, known, name)]);
        return Object.fromEntries(answers);
      });
    } catch (error) {
      const stopped = stoppedAt(error, known);
      return Object.fromEntries(names.map((name) => [name, stopped]));
    }
  }
  /** The address never has a password in it. */
  async function remote(project) {
    try {
      const start = await starterOf(project, describe, startProgram) ?? stop('no-git');
      const git = start(['-C', project]);
      return Object.freeze({ state: 'read', address: await addressOf(git, protocols), format: (await layoutOf(git)).format });
    } catch (error) { return stoppedAt(error, {}); }
  }
  const asFetchedLast = ({ git, known }, act) => act({ git, commit: known.commit, prefix: '' });
  const latest = async (project, names) => readAll(project, names.map(needNameToRead), withLatest);

  return Object.freeze({
    latest,
    remote,
    read: async (project, name) => (needNameToRead(name) === RULES_NAME ? await latest(project, [name]) : await readAll(project, [name], asFetchedLast))[name],
  });
}
