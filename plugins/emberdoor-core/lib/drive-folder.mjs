/**
 * One name for a folder of Windows, however it is written: `C:\p`, `c:/p`, and what Git Bash and Cygwin call `/c/p`,
 * `//c/p` and `/cygdrive/c/p` are all `C:/p`. The shell gates compare folders as text and look them up on the disk, so
 * each of them gives a path to this module before it does either. On another system a path is left as it is: there
 * `/c/p` is a folder of its own, and a backslash is part of a name.
 *
 * PowerShell reads `/c/p` as a folder `c` on the drive it stands on, so a caller that knows it judges PowerShell says so.
 * Reads nothing from disk. Node standard library only.
 */
import { step } from './judge-budget.mjs';

const onWindows = () => process.platform === 'win32';
const slashes = (p) => p.replace(/\\/g, '/');

const BACKSLASHED = /^[A-Za-z]:\\/;
/** `C:docs`: from the folder where the shell stands on that drive. */
const FROM_HERE = /^[A-Za-z]:(?=[^\\/])/;
/** `/C:/p`, and what is left of `\\?\C:\p` when its slashes are joined. */
const LETTER = /^\/?(?:\?\/)?([A-Za-z]):(?=\/|$)/;
const MOUNTED = /^\/(?:(?:proc\/)?cygdrive\/)?([A-Za-z])(?=\/|$)/;

/** A word that names a drive, with slashes between its folders: `C:\p` is `C:/p`, and `C:docs` is `docs`. */
export function driveWord(word) {
  if (!onWindows()) return word;
  return BACKSLASHED.test(word) ? slashes(word) : word.replace(FROM_HERE, '');
}

/** The one name of the folder `p`, a path with slashes that path.posix.normalize() has gone over. */
export function driveFolder(p, { pwsh = false } = {}) {
  if (!onWindows()) return p;
  const [all, letter] = LETTER.exec(p) ?? (pwsh ? null : MOUNTED.exec(p)) ?? [];
  return letter ? `${letter.toUpperCase()}:${p.slice(all.length) || '/'}` : p;
}

const QUOTED_PATH = /^(?:[\w-]{0,64}=|-[A-Za-z]|[\d&]?>{1,2}\|?)?[A-Za-z]:\\/;
const LONGEST_START = 80;
/**
 * The word `word` when a quote that opened at `from` closes. Between quotes a backslash is no escape, so in
 * `"C:\p\docs"`, `of="C:\p"` or `>"C:\p"` it parts the folders, and there it is written as a slash.
 */
export function quotedDrive(word, from) {
  if (!onWindows() || !QUOTED_PATH.test(word.slice(0, LONGEST_START))) return word;
  step(word.length);
  const quoted = word.slice(from);
  // A name on Windows holds no second colon: this is a text, such as `s:\(a\):b:`.
  return quoted.replace(/^[^:]*?[A-Za-z]:/, '').includes(':') ? word : word.slice(0, from) + slashes(quoted);
}
