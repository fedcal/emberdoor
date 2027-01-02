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
 * A linked git worktree of the same repository is another checkout. One that lies outside the
 * project is another project: an edit there is not counted here, and a run there verifies nothing
 * here. One inside it (Claude Code keeps its own under `.claude/worktrees/`), like a repository
 * cloned inside it, has a name of its own (`checkout`): a run there verifies the edits made there
 * and no others. A submodule is part of the project that holds it.
 *
 * Reads directory entries; writes nothing. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { toPosix } from './switchboard-write.mjs';
import { STATE_DIRS } from './names.mjs';
import { homeFolder } from './shell-home.mjs';

const MAX_PATH = 4096;
const MAX_LEVELS = 64;
const DRIVE = /^[A-Za-z]:(?:\/|$)/;
const DRIVE_ALONE = /^[A-Za-z]:$/;
/** Where Claude Code keeps the worktrees it makes: known by its name when the directory is gone. */
const OWN_WORKTREE = /(?:^|\/)\.claude\/worktrees\/[^/]+$/;
const trimmed = (p) => (p.length > 1 && !/^[A-Za-z]:\/$/.test(p) ? p.replace(/\/{1,64}$/, '') : p);

/** Does this path, from the project root, lie in the state folder, under any name it has had? */
export const isStatePath = (rel) => STATE_DIRS.includes(String(rel).split('/')[0].toLowerCase());

/** `~`, `$HOME`, `$PWD` at the start of a path, filled in; null when another variable remains. */
export function expandPath(word, { cwd = null, home = homeFolder(/^\$env:/i.test(String(word)) ? 'powershell' : 'bash') } = {}) {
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
  /**
   * The real path of a directory, or of its deepest ancestor that exists with the rest appended. The top of a drive is
   * asked as `C:/`: `C:` alone is, for Windows, the directory the process is in on that drive.
   */
  const realDir = (dir) => {
    if (reals.has(dir)) return reals.get(dir);
    let out = dir;
    let at = dir;
    const rest = [];
    for (let n = 0; n < MAX_LEVELS; n += 1) {
      try {
        const real = toPosix(fs.realpathSync.native(DRIVE_ALONE.test(at) ? `${at}/` : at));
        out = rest.length ? `${real.replace(/\/$/, '')}/${rest.join('/')}` : trimmed(real);
        break;
      } catch { /* this level does not exist: try the one above */ }
      const up = path.posix.dirname(at);
      if (up === at || up === '.') break; // `C:` on a disk that has no such drive
      rest.unshift(path.posix.basename(at));
      at = up;
    }
    reals.set(dir, out);
    return reals.get(dir);
  };
  const within = (p, top) => p === top || p.startsWith(top.endsWith('/') ? top : `${top}/`);
  const home = root ? { text: fold(absolute(root)), real: fold(realDir(absolute(root))) } : null;

  const checkouts = new Map();
  /** Is this directory of the project the top of a checkout of its own: a linked worktree, or a clone? */
  const isCheckout = (dir) => {
    if (!checkouts.has(dir)) {
      let own = OWN_WORKTREE.test(dir) && !OWN_WORKTREE.test(home.real);
      const dotGit = `${home.real}/${dir}/.git`;
      try { own ||= fs.statSync(dotGit).isDirectory() ? fs.existsSync(`${dotGit}/HEAD`) : /[\\/]worktrees[\\/]/.test(fs.readFileSync(dotGit, 'utf8').slice(0, MAX_PATH)); } catch { /* no .git here */ }
      checkouts.set(dir, own);
    }
    return checkouts.get(dir);
  };
  /** The nearest checkout that holds `rel`, as a path in the project; '' is the project's own. */
  const checkoutOf = (rel, directory) => {
    let at = directory ? rel : path.posix.dirname(rel);
    for (let n = 0; n < MAX_LEVELS && at && at !== '.'; n += 1) {
      if (isCheckout(at)) return at;
      at = path.posix.dirname(at);
    }
    return '';
  };

  /**
   * Where a path is. `inside`: in the project, by its spelling or by its real path. `state`:
   * under a state folder (lib/names.mjs). `rel`: the path inside the project, to compare. `shown`: the same as it is written, for a person. `checkout`: which checkout holds it.
   */
  const place = (p, cwd = null, { directory = false } = {}) => {
    if (!home) return { inside: true, state: false, rel: null, checkout: '' };
    const abs = absolute(p, cwd);
    const text = fold(abs);
    const real = directory ? realDir(abs) : `${realDir(path.posix.dirname(abs)).replace(/\/$/, '')}/${path.posix.basename(abs)}`;
    const inText = within(text, home.text);
    const inReal = within(fold(real), home.real);
    if (!inText && !inReal) return { inside: false, state: false, rel: null };
    const shown = (inReal ? real.slice(home.real.length) : abs.slice(home.text.length)).replace(/^\//, '');
    const rel = fold(shown);
    return { inside: true, state: isStatePath(rel), rel, shown, checkout: checkoutOf(rel, directory) };
  };
  return { root, windows, absolute, place };
}
