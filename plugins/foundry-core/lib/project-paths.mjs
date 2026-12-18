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
 * A linked git worktree of the same repository is the same project in another checkout: an edit
 * there is an edit, and only a run in that checkout verifies it.
 *
 * Reads directory entries and `.git` files; writes nothing. Node standard library only.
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
  const checkouts = new Map();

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

  /** The git directory every checkout of one repository shares, and the top of the checkout, for a real directory. */
  const checkoutOf = (dir) => {
    if (checkouts.has(dir)) return checkouts.get(dir);
    if (!(dir.startsWith('/') || DRIVE.test(dir))) return null; // `C:` here, or no directory at all: no checkout to name
    let found = null;
    try {
      const git = `${dir}/.git`;
      const stat = fs.statSync(git, { throwIfNoEntry: false });
      if (stat?.isDirectory()) found = { top: dir, common: realDir(git) };
      else if (stat?.isFile() && stat.size < MAX_PATH) {
        const to = /^gitdir: ([^\r\n]+)/.exec(fs.readFileSync(git, 'utf8'))?.[1];
        const own = to ? absolute(to.trim(), dir) : null;
        const shared = own ? /^(.+)\/worktrees\/[^/]+$/.exec(own) : null;
        found = { top: dir, common: shared ? realDir(shared[1]) : own };
      }
    } catch { /* not readable: not a checkout we can name */ }
    const up = path.posix.dirname(dir);
    const out = found ?? (up === dir || up === '.' ? null : checkoutOf(up));
    checkouts.set(dir, out);
    return out;
  };
  let ownCheckout;
  const linked = (dir) => {
    if (ownCheckout === undefined) ownCheckout = home ? checkoutOf(home.real) : null;
    const there = ownCheckout ? checkoutOf(dir) : null;
    return there && there.common && there.common === ownCheckout.common && there.top !== ownCheckout.top ? there.top : null;
  };

  /**
   * Where a path is. `inside`: in the project or in a linked worktree of its repository.
   * `checkout`: the real directory of the checkout it belongs to. `foundry`: under `.foundry/`.
   */
  const place = (p, cwd = null, { directory = false } = {}) => {
    if (!home) return { inside: true, checkout: null, foundry: false, rel: null };
    const abs = absolute(p, cwd);
    const text = fold(abs);
    const real = directory ? realDir(abs) : `${realDir(path.posix.dirname(abs)).replace(/\/$/, '')}/${fold(path.posix.basename(abs))}`;
    const inText = within(text, home.text);
    const inReal = within(real, home.real);
    const other = linked(directory ? real : path.posix.dirname(real));
    if (!inText && !inReal && !other) return { inside: false, checkout: null, foundry: false, rel: null };
    const top = other ?? home.real;
    const rel = within(real, top) ? real.slice(top.length).replace(/^\//, '') : text.slice(home.text.length).replace(/^\//, '');
    return { inside: true, checkout: top, foundry: /^\.foundry(?:\/|$)/i.test(rel), rel };
  };
  return { root, windows, absolute, place, checkout: home?.real ?? null };
}
