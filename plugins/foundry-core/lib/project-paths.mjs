/**
 * Is this path in the project, however it is spelled (ROADMAP M94, review findings N2 and #262)?
 *
 * One place has many names: through a symbolic link, `/var` and `/private/var`, another letter
 * case on a disk that does not tell case apart, `C:\p`, `c:/p` and Git Bash's `/c/p`. A string
 * prefix test called all but one of them "outside the project", and an edit outside the project
 * is not counted. So both sides are resolved on disk (the deepest ancestor that exists) and
 * compared as real paths. A Windows path is compared without case, as Windows does; where the
 * directory does not exist here, the spelling is all there is and the spelling is compared.
 *
 * A linked git worktree of the same repository is another checkout, and so another project: an
 * edit there is not counted here, and a run there does not verify an edit here. A session that
 * works in that worktree is judged by the gate of that worktree.
 *
 * Reads directory entries; writes nothing. Node standard library only.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { toPosix } from './switchboard-write.mjs';

const MAX_PATH = 4096;
const MAX_LEVELS = 64;
const DRIVE = /^[A-Za-z]:(?:\/|$)/;
const trimmed = (p) => (p.length > 1 && !/^[A-Za-z]:\/$/.test(p) ? p.replace(/\/{1,64}$/, '') : p);

/** `~`, `$HOME`, `$PWD` at the start of a path, filled in; null when another variable remains. */
export function expandPath(word, { cwd = null, home = os.homedir() } = {}) {
  const w = toPosix(String(word ?? '').slice(0, MAX_PATH));
  const swap = (re, dir) => (re.test(w) ? (dir ? `${trimmed(toPosix(dir))}${w.replace(re, '')}` : null) : undefined);
  const out = swap(/^(?:~|\$HOME|\$\{HOME\}|\$env:USERPROFILE)(?=\/|$)/i, home) ?? swap(/^(?:\$PWD|\$\{PWD\})(?=\/|$)/, cwd) ?? w;
  return /^~|[$`*?\[\]{}￾￿]/.test(out) ? null : out;
}

/**
 * @param {string|null} root  the project root
 * @returns an object that places paths relative to it; results are cached for the life of the object
 */
export function projectPlaces(root) {
  const windows = Boolean(root) && DRIVE.test(toPosix(root));
  const reals = new Map();

  const absolute = (p, cwd) => {
    let s = toPosix(String(p ?? '').slice(0, MAX_PATH));
    if (windows) s = s.replace(/^\/([A-Za-z])(?=\/|$)/, '$1:');
    if (!(s.startsWith('/') || DRIVE.test(s))) s = `${trimmed(toPosix(cwd || root || '.'))}/${s}`;
    return trimmed(path.posix.normalize(s));
  };
  const fold = (p) => (windows ? p.toLowerCase() : p);
  /** The real path of a directory, or of its deepest ancestor that exists with the rest appended. */
  const realDir = (dir) => {
    if (reals.has(dir)) return reals.get(dir);
    let out = dir;
    let at = dir;
    const rest = [];
    for (let n = 0; n < MAX_LEVELS; n += 1) {
      try {
        out = trimmed([toPosix(fs.realpathSync.native(at)), ...rest].join('/').replace(/^\/\//, '/'));
        break;
      } catch { /* this level does not exist: try the one above */ }
      const up = path.posix.dirname(at);
      if (up === at || up === '.') break; // `C:` on a disk that has no such drive
      rest.unshift(path.posix.basename(at));
      at = up;
    }
    reals.set(dir, fold(out));
    return reals.get(dir);
  };
  const within = (p, top) => p === top || p.startsWith(top.endsWith('/') ? top : `${top}/`);
  const home = root ? { text: fold(absolute(root)), real: realDir(absolute(root)) } : null;

  /**
   * Where a path is. `inside`: in the project, by its spelling or by its real path. `foundry`:
   * under `.foundry/`. `rel`: the path inside the project.
   */
  const place = (p, cwd = null, { directory = false } = {}) => {
    if (!home) return { inside: true, foundry: false, rel: null };
    const abs = absolute(p, cwd);
    const text = fold(abs);
    const real = directory ? realDir(abs) : `${realDir(path.posix.dirname(abs)).replace(/\/$/, '')}/${fold(path.posix.basename(abs))}`;
    const inText = within(text, home.text);
    const inReal = within(real, home.real);
    if (!inText && !inReal) return { inside: false, foundry: false, rel: null };
    const rel = inReal ? real.slice(home.real.length).replace(/^\//, '') : text.slice(home.text.length).replace(/^\//, '');
    return { inside: true, foundry: /^\.foundry(?:\/|$)/i.test(rel), rel };
  };
  return { root, windows, absolute, place };
}
