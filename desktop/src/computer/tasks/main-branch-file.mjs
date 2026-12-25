/**
 * Reads a file of the tasks as it is on the main branch of the project, and nowhere else: not in the working folder, not
 * on a branch of this computer, not on the branch of a task. Who may approve is decided with it.
 *
 *   read(project, name)   { state, text, branch, commit, folder, other }
 *
 * `text` is there only when `state` is `read`. The others are `absent`; `link` for what is not a plain file in a plain
 * folder; `size`; `text` for what is not UTF-8; `no-git`; `no-repository`; `no-main-branch`; and `unreadable`, when git gave
 * no answer or not the whole file. `folder` keeps the state of the project there, and `other` is the second one when it has the
 * file as well.
 *
 * The main branch is the one that the remote `origin` names, as the clone knows it (`refs/remotes/origin/HEAD`), at the commit
 * that was fetched last. No name is guessed and none is taken from a file of the project, which the author of a task can
 * change. Nothing is fetched here, so the answer is as old as the last time that somebody did.
 *
 * git is started as lib/safe-git.mjs of the kernel plugin starts it, which the app cannot import; a test compares the two. It
 * reads objects by their id, as they were recorded, and the text is compared with that id.
 */
import { createHash } from 'node:crypto';
import { FORMER, PRODUCT } from '../../core/identity.mjs';
import { MAX_BYTES, needName } from '../../core/tasks/rules.mjs';
import { findProgram } from '../locate.mjs';

const TIMEOUT_MS = 5_000;
/** They win over what the project's own configuration says. */
const OVERRIDES = ['core.fsmonitor=false', 'core.hooksPath=/dev/null', 'log.showSignature=false', 'merge.renormalize=false', 'safe.bareRepository=explicit'];
const ENVIRONMENT = Object.freeze({ GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_REPLACE_OBJECTS: '1', LC_ALL: 'C' });

const REMOTE = 'refs/remotes/origin/';
/** Oldest first, as in state-folder.mjs. */
const FOLDERS = Object.freeze([FORMER.folder, PRODUCT.folder]);
const PLAIN_FILE = /^100(?:644|755)$/;
const ENTRY = /^(\d{6}) \w+ ([0-9a-f]{40}|[0-9a-f]{64})\t([\s\S]+)$/;
const NOTHING = Object.freeze({ state: 'unreadable', text: null, branch: null, commit: null, folder: PRODUCT.folder, other: null });

/** A reason to stop, which is an answer and not a failure of the app. */
class Stop extends Error {}
const stop = (state) => { throw new Stop(state); };

/** `(...args) => { code, stdout, stderr }` in the project, or null when git is not on this computer. */
async function gitIn(project, describe) {
  const machine = await describe({ project });
  const program = await findProgram([machine.platform === 'win32' ? 'git.exe' : 'git'], machine);
  if (!program) return null;
  const always = ['--no-pager', ...OVERRIDES.flatMap((one) => ['-c', one]), '-C', project];
  return async (...args) => {
    const ended = await machine.run(program, [...always, ...args], { cwd: machine.home, env: { ...machine.env, ...ENVIRONMENT }, timeoutMs: TIMEOUT_MS });
    return ended.code === null ? stop('unreadable') : ended;
  };
}

/** What a command printed; one that failed gave no answer. */
async function whole(asked) {
  const { code, stdout } = await asked;
  return code === 0 ? stdout : stop('unreadable');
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

/** `path => { mode, id }` of those paths that the commit has. They are looked for from the folder of the project. */
async function entriesAt(git, commit, paths) {
  const listed = (await whole(git('ls-tree', '-z', commit, '--', ...paths))).split('\0').filter(Boolean);
  return new Map(listed.map((line) => { const [, mode, id, file] = ENTRY.exec(line) ?? stop('unreadable'); return [file, { mode, id }]; }));
}

/** Which folder keeps the state, by the rule of state-folder.mjs, but in the commit and not on the disk. */
async function placeAt(git, commit, name) {
  const [folders, inside] = [await entriesAt(git, commit, FOLDERS), await entriesAt(git, commit, FOLDERS.flatMap((one) => [`${one}/config.json`, `${one}/${name}`]))];
  const present = FOLDERS.filter((one) => folders.has(one));
  const folder = present.findLast((one) => inside.has(`${one}/config.json`)) ?? present[0] ?? PRODUCT.folder;
  const other = present.find((one) => one !== folder && inside.has(`${one}/${name}`)) ?? null;
  return { place: { folder, other }, holder: folders.get(folder), file: inside.get(`${folder}/${name}`) };
}

/** The id that git gives to these bytes: that of a repository, which is SHA-1 in most of them, not a choice made here. */
const idOf = (bytes, { length }) => createHash(length === 40 ? 'sha1' : 'sha256').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

async function textOf(git, { holder, file }) {
  if (holder && holder.mode !== '040000') stop('link');
  if (!file) stop('absent');
  if (!PLAIN_FILE.test(file.mode)) stop('link');
  if (Number(await whole(git('cat-file', '-s', file.id))) > MAX_BYTES) stop('size');
  const text = await whole(git('cat-file', 'blob', file.id));
  if (idOf(Buffer.from(text), file.id) === file.id) return text;
  // What was not UTF-8 has become this mark on its way here.
  return stop(text.includes('\uFFFD') ? 'text' : 'unreadable');
}

export function createMainBranchFile({ workbench: { describe } }) {
  async function read(project, name) {
    needName(name);
    let known = NOTHING;
    try {
      const git = await gitIn(project, describe) ?? stop('no-git');
      known = { ...known, ...await mainOf(git) };
      const { place, ...there } = await placeAt(git, known.commit, name);
      known = { ...known, ...place };
      return Object.freeze({ ...known, state: 'read', text: await textOf(git, there) });
    } catch (error) {
      if (!(error instanceof Stop)) throw error;
      return Object.freeze({ ...known, state: error.message });
    }
  }
  return Object.freeze({ read });
}
