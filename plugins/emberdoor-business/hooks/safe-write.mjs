/**
 * The one way Emberdoor writes a file under a project's folder, and reads its state from there.
 *
 * TRUST. A project is input: a clone or an archive can carry symbolic links. A plain write follows
 * them, so a link at `.emberdoor/memory/INDEX.md` turned an index rebuild into a write to any file of
 * the person running it. Here:
 *   - every folder between the project root and the file may be a link only if it leads to another
 *     place inside the project; one that leads outside, or nowhere, is refused;
 *   - below the state folder, under every name (names.mjs, STATE_DIRS), no folder may be a link at
 *     all: one that leads back into the project would carry a write to the blackboard over the
 *     settings;
 *   - the file itself is never reached through a link, wherever that leads;
 *   - a whole file is written to a new file beside it, opened exclusively, and renamed over it. A
 *     rename replaces a link and does not follow it;
 *   - a log is appended to in place (parallel hooks rely on one append per line), opened without
 *     following a link and without waiting on a pipe.
 * The project root itself may sit behind a link: whoever runs Emberdoor chose that path.
 *
 * WHAT REMAINS. Node has no `openat`: a process already running as the person can swap a checked
 * folder for a link between the check and the write. Windows has no O_NOFOLLOW, so there an append
 * looks again after opening and before writing. A junction is a link to `lstat`, so it is refused
 * like one. Hard links are not looked for: git cannot carry them.
 *
 * `emberdoor-business/hooks/safe-write.mjs` and `emberdoor-growth/hooks/safe-write.mjs` are copies of
 * this file, because a plugin cannot import from another; test/safe-write.test.mjs keeps them equal.
 * Node standard library only; the only other module it imports is names.mjs, copied beside it.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { STATE_DIRS } from './names.mjs';

/** Far above any real state file. Beyond it, reading would only cost memory. */
const MAX_READ = 5_000_000;

/**
 * Is there a plain file of a sane size at `file`? A project can put a pipe or a device where a state
 * file belongs, and reading one never ends. A link is followed: this is for the settings a gate needs.
 * Text that can reach a session is read with readInside().
 */
export function isPlain(file) {
  try { const st = fs.statSync(file); return st.isFile() && st.size <= MAX_READ; } catch { return false; }
}

/** The text of a state file. Throws ENOENT when absent, and EMBERDOOR_NOT_PLAIN for what isPlain() refuses. */
export function readPlain(file) {
  fs.statSync(file);
  if (!isPlain(file)) throw Object.assign(new Error(`${file} is not a plain file, or is over ${MAX_READ} bytes`), { code: 'EMBERDOOR_NOT_PLAIN' });
  return fs.readFileSync(file, 'utf8');
}

/** The real path of `p` when it exists and is really inside `root`, else null. */
export function realInside(root, p) {
  try {
    const real = fs.realpathSync.native(p);
    return isInside(fs.realpathSync.native(root), real) ? real : null;
  } catch { return null; }
}

/**
 * The text of `file` when it is really inside `root` and is a plain file, else null. For everything
 * that can reach a session: a link must not bring another folder's text there.
 */
export function readInside(root, file) {
  const real = realInside(root, file);
  return real !== null && isPlain(real) ? fs.readFileSync(real, 'utf8') : null;
}

/** `code` of the error every function here throws when it refuses. */
export const REFUSED = 'EMBERDOOR_LINK_REFUSED';

const APPEND = fs.constants.O_WRONLY | fs.constants.O_APPEND | fs.constants.O_CREAT
  | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);
const RENAME_TRIES = 10; // Windows refuses a rename while another process holds the target open

function refuse(root, at, why) {
  const shown = path.relative(root, at).split(path.sep).join('/');
  const err = new Error(`${shown} ${why}, so Emberdoor does not write through it. Put a real folder or file in its place, then try again.`);
  err.code = REFUSED;
  err.path = at;
  return err;
}

const lstat = (p) => {
  try { return fs.lstatSync(p); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
};

function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/**
 * The real path of the folder `dir`, checked one component at a time. Missing folders are created
 * when `create` is true; otherwise a missing one ends the walk with null: nothing there to follow.
 */
function realFolder(root, dir, create) {
  if (!isInside(root, dir)) throw refuse(root, dir, 'is outside the project');
  if (create) fs.mkdirSync(root, { recursive: true });
  else if (!fs.existsSync(root)) return null;
  const realRoot = fs.realpathSync.native(root);
  let real = realRoot;
  let named = root;
  const states = STATE_DIRS.map((name) => path.join(root, name));
  for (const part of path.relative(root, dir).split(path.sep).filter(Boolean)) {
    named = path.join(named, part);
    let next = path.join(real, part);
    let st = lstat(next);
    if (!st) {
      if (!create) return null;
      try { fs.mkdirSync(next); } catch (err) { if (err.code !== 'EEXIST') throw err; }
      st = fs.lstatSync(next);
    }
    if (st.isSymbolicLink()) {
      try { next = fs.realpathSync.native(next); } catch { throw refuse(root, named, 'is a link that leads nowhere'); }
      if (!isInside(realRoot, next)) throw refuse(root, named, 'is a link that leads outside the project');
      // Inside too: `blackboard -> ..` would turn a write to the blackboard into one to config.json.
      if (states.some((state) => named !== state && isInside(state, named))) throw refuse(root, named, 'is a link');
      st = fs.statSync(next);
    }
    if (!st.isDirectory()) throw refuse(root, named, 'is not a folder');
    real = next;
  }
  return real;
}

/** Where a write to `file` lands and what is there now; null when its folder does not exist. */
function locate(root, file, create) {
  const dir = realFolder(root, path.dirname(file), create);
  if (dir === null) return null;
  const full = path.join(dir, path.basename(file));
  const now = lstat(full);
  if (now?.isSymbolicLink()) throw refuse(root, file, 'is a link');
  if (now && !now.isFile()) throw refuse(root, file, 'is not a regular file');
  return { dir, full, now };
}

/** Throw the refusal a write to `file` would meet. Creates and changes nothing. */
export function checkWritable(root, file) {
  locate(root, file, false);
}

/** The refusals writes to `files` would meet, one message per link. Creates and changes nothing. */
export function refusedWrites(root, files) {
  const found = new Map();
  for (const file of files) {
    try { checkWritable(root, file); } catch (err) { if (err.code === REFUSED) found.set(err.path, err.message); }
  }
  return [...found.values()];
}

/** Create the folder `dir`, and those above it, inside `root`. */
export function safeMkdir(root, dir) {
  realFolder(root, dir, true);
}

function rename(from, to) {
  for (let left = RENAME_TRIES; ; left -= 1) {
    try { return fs.renameSync(from, to); } catch (err) {
      if (process.platform !== 'win32' || !left || !['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
}

/**
 * Replace `file` with `data`, or create it. `exclusive` creates it and throws EEXIST when it is there.
 * `mode` is for a new file; one that is replaced keeps its own. With `verify`, the new text is
 * flushed to the disk, read back and handed to it before it takes the place of the old one: when
 * `verify` throws, or the write stops half way, the old file is whole.
 */
export function safeWrite(root, file, data, { exclusive = false, mode = 0o666, verify = null } = {}) {
  const { dir, full, now } = locate(root, file, true);
  if (exclusive) { fs.writeFileSync(full, data, { flag: 'wx' }); return; }
  if (now) fs.accessSync(full, fs.constants.W_OK); // a rename would replace a read-only file
  const tmp = path.join(dir, `.${path.basename(file)}.${crypto.randomUUID()}.tmp`);
  const fd = fs.openSync(tmp, 'wx', mode);
  try {
    try {
      if (now) fs.fchmodSync(fd, now.mode & 0o777);
      fs.writeFileSync(fd, data);
      if (verify) fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    if (verify) verify(fs.readFileSync(tmp, 'utf8'));
    rename(tmp, full);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch { /* already gone */ }
    throw err;
  }
}

/**
 * Append `data` to `file` with one write. Above `maxBytes` the file is first moved to `rolled`, a
 * name in the same folder.
 */
export function safeAppend(root, file, data, { maxBytes = Infinity, rolled = null } = {}) {
  const { dir, full, now } = locate(root, file, true);
  if (rolled && now && now.size >= maxBytes) {
    try { fs.renameSync(full, path.join(dir, rolled)); } catch { /* another process moved it first */ }
  }
  let fd;
  try { fd = fs.openSync(full, APPEND, 0o666); } catch (err) {
    if (err.code === 'ELOOP') throw refuse(root, file, 'is a link');
    if (err.code === 'ENXIO') throw refuse(root, file, 'is not a regular file');
    throw err;
  }
  try {
    if (!fs.fstatSync(fd).isFile()) throw refuse(root, file, 'is not a regular file');
    if (!fs.constants.O_NOFOLLOW && lstat(full)?.isSymbolicLink()) throw refuse(root, file, 'is a link');
    fs.writeFileSync(fd, data);
  } finally { fs.closeSync(fd); }
}
