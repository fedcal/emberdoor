/**
 * The documents of a project on this computer: which files git knows, when each one changed, and the bytes of one of them.
 * It writes nothing. A name is a path from the folder of the project, with `/` on every system.
 *
 *   list(project, { folders, endings, top })
 *       the files with one of `endings` in one of `folders`, and those with one of `top` at the top of the project:
 *       `{ state, files, links, more }`, with `read`, `no-git`, `no-repository`, `too-many` or `unreadable`
 *   known(project, names)       a set of those names that the last commit has as files; null when git does not say
 *   history(project, names)     name => `{ date, author }` of its last commit; null when the history is not all here
 *   read(project, name, most)   `{ state, bytes }`, with `read`, `outside`, `link`, `no-file`, `absent`, `unreadable`, or
 *                               `too-large` and the `size`
 *
 * git is started as main-branch-file.mjs of the tasks and lib/safe-git.mjs of the kernel plugin start it: a project can come
 * from anyone, and its own configuration can name programs. None of these commands reads the working folder.
 */
import { constants } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import path from 'node:path';
import { resolveInside } from '../files.mjs';
import { findProgram } from '../locate.mjs';

export const LARGEST_FILE = 16 * 1024 * 1024;
/** Each one is read to know what it names, so there is an end to it. */
export const MOST_FILES = 2000;
const TIMEOUT_MS = 10_000;
/** The names of one command, in characters: Windows takes 32,767 for a whole line. */
const MOST_NAMED = 20_000;
const OVERRIDES = ['core.fsmonitor=false', 'core.hooksPath=/dev/null', 'log.showSignature=false', 'merge.renormalize=false', 'safe.bareRepository=explicit'];
const ENVIRONMENT = Object.freeze({ GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_REPLACE_OBJECTS: '1', LC_ALL: 'C' });
const TOO_MUCH = 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER';

const LISTED = /^(\d{6}) [0-9a-f]+ \d\t([\s\S]+)$/;
const RECORDED = /^(\d{6}) \w+ [0-9a-f]+\t([\s\S]+)$/;
const COMMIT = /^\x01([^\x02]*)\x02([\s\S]*)$/;
const FILE = /^100(?:644|755)$/;
const LINK = '120000';

/** Whether a name stays in the project whatever is on the disk, on every system. */
const isInside = (name) => name !== '' && !/[\\\0:]/.test(name) && name.split('/').every((one) => !['', '.', '..'].includes(one) && one.toLowerCase() !== '.git');
const parted = (stdout) => stdout.split('\0').filter(Boolean);

/** The names in turns, each as long as one command takes. */
function turnsOf(names) {
  const turns = [];
  let left = 0;
  for (const name of names) {
    if (left < name.length + 1) { turns.push([]); left = MOST_NAMED; }
    turns.at(-1).push(name);
    left -= name.length + 1;
  }
  return turns;
}

function datesIn(stdout, dates) {
  let last = null;
  for (const one of parted(stdout)) {
    const [, date, author] = COMMIT.exec(one) ?? [];
    if (date) { last = Object.freeze({ date, author }); continue; }
    const name = one.replace(/^\n/, '');
    if (name !== '' && last && !dates.has(name)) dates.set(name, last);
  }
}

/** Every folder on the way and the file itself are what they seem: none of them leads elsewhere. */
async function lookAt(project, name) {
  let at = project;
  let seen = null;
  for (const one of name.split('/')) {
    at = path.join(at, one);
    seen = await lstat(at, { bigint: true });
    if (seen.isSymbolicLink()) return { state: 'link' };
  }
  return seen.isFile() ? { state: 'read', at, seen } : { state: 'no-file' };
}

/** The size counts on the open file, and what it grows by meanwhile is not read. */
async function bytesOf({ at, seen }, most) {
  // Neither exists on Windows, where the flags are then zero.
  const opened = await open(at, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const there = await opened.stat({ bigint: true });
    if (!there.isFile() || there.ino !== seen.ino || there.dev !== seen.dev) return { state: 'unreadable' };
    const size = Number(there.size);
    if (size > most) return { state: 'too-large', size };
    const bytes = Buffer.alloc(size);
    let read = 0;
    while (read < size) { const { bytesRead } = await opened.read(bytes, read, size - read, read); if (bytesRead === 0) break; read += bytesRead; }
    return { state: 'read', bytes: bytes.subarray(0, read) };
  } finally { await opened.close(); }
}

const FAILED = { ENOENT: 'absent', ENOTDIR: 'absent', ELOOP: 'link' };

async function read(project, name, most = LARGEST_FILE) {
  if (!isInside(name)) return { state: 'outside' };
  try {
    const found = await lookAt(project, name);
    if (found.state !== 'read') return found;
    return await resolveInside(project, found.at) ? await bytesOf(found, most) : { state: 'outside' };
  } catch (error) { return { state: FAILED[error.code] ?? 'unreadable' }; }
}

const failed = (state) => ({ state, files: [], links: [], more: 0 });

async function listed(git, { folders, endings, top }) {
  const wanted = [...top.map((ending) => `:(glob,icase)*.${ending}`), ...endings.flatMap((ending) => folders.map((folder) => `:(glob,icase)**/${folder}/**/*.${ending}`))];
  const { code, stdout, stderr, reason } = await git('ls-files', '-s', '-z', '--', ...wanted);
  if (code !== 0) return failed(reason === TOO_MUCH ? 'too-many' : stderr.includes('not a git repository') ? 'no-repository' : 'unreadable');
  const found = new Map(parted(stdout).map((line) => LISTED.exec(line)).filter((one) => one && isInside(one[2])).map(([, mode, name]) => [name, mode]));
  const named = (isWanted) => [...found].filter(([, mode]) => isWanted(mode)).map(([name]) => name);
  const files = named((mode) => FILE.test(mode));
  return { state: 'read', files: files.slice(0, MOST_FILES), links: named((mode) => mode === LINK), more: Math.max(0, files.length - MOST_FILES) };
}

/** `ls-tree` names a folder as itself and not all that is in it, which is why it is asked and not `ls-files`. */
async function recorded(git, names) {
  const found = new Set();
  for (const turn of turnsOf(names.filter(isInside))) {
    const { code, stdout } = await git('ls-tree', '-z', 'HEAD', '--', ...turn);
    if (code !== 0) return null;
    for (const line of parted(stdout)) { const [, mode, name] = RECORDED.exec(line) ?? []; if (mode === LINK || FILE.test(mode)) found.add(name); }
  }
  return found;
}

/** A file with more commits than one answer holds has no date here, and the others keep theirs. */
async function dated(git, names) {
  const shallow = await git('rev-parse', '--is-shallow-repository');
  if (shallow.stdout.trim() !== 'false') return null;
  const dates = new Map();
  const turns = turnsOf(names.filter(isInside));
  while (turns.length > 0) {
    const turn = turns.pop();
    const { code, stdout, reason } = await git('--literal-pathspecs', 'log', '--format=%x01%cI%x02%an', '--name-only', '-z', '--no-renames', '--relative', 'HEAD', '--', ...turn);
    if (code === 0) datesIn(stdout, dates);
    else if (reason === TOO_MUCH && turn.length > 1) turns.push(turn.slice(0, turn.length >> 1), turn.slice(turn.length >> 1));
    else if (reason !== TOO_MUCH) return null;
  }
  return dates;
}

export function createDocumentFiles({ describe }) {
  /** `(...args) => { code, stdout, stderr, reason }`, or null when git is not on this computer. */
  async function gitIn(project, signal) {
    const machine = await describe({ project });
    const program = await findProgram([machine.platform === 'win32' ? 'git.exe' : 'git'], machine);
    if (!program) return null;
    const always = ['--no-pager', ...OVERRIDES.flatMap((one) => ['-c', one]), '-C', project];
    return (...args) => machine.run(program, [...always, ...args], { cwd: machine.home, env: { ...machine.env, ...ENVIRONMENT }, timeoutMs: TIMEOUT_MS, signal });
  }

  return Object.freeze({
    list: async (project, { signal, ...wanted }) => { const git = await gitIn(project, signal); return git ? listed(git, wanted) : failed('no-git'); },
    known: async (project, names, { signal } = {}) => { const git = await gitIn(project, signal); return git && recorded(git, names); },
    history: async (project, names, { signal } = {}) => { const git = await gitIn(project, signal); return git && dated(git, names); },
    read,
  });
}
