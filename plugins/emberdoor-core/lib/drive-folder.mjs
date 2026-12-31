/**
 * One name for a folder of Windows, however it is written: `C:\p`, `c:/p`, and what Git Bash and Cygwin call `/c/p`,
 * `//c/p` and `/cygdrive/c/p` are all `C:/p`. The shell gates compare folders as text and look them up on the disk, so
 * each of them gives a path to this module before it does either. On another system a path is left as it is: there
 * `/c/p` is a folder of its own, and a backslash is part of a name.
 *
 * Some names stand for a file and cannot be told by their text: isPlain() says which are free of that.
 *
 * PowerShell reads `/c/p` as a folder `c` on the drive it stands on, so a caller that knows it judges PowerShell says so.
 * Reads nothing from disk. Node standard library only.
 */
import { step } from './judge-budget.mjs';
import path from 'node:path';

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

/** Characters that a person writes a backslash before because the shell gives them a meaning. */
const SPECIAL = /\\([\s()&;|<>$`"'!*?[\]{}])/g;
/**
 * Between quotes a backslash parts the folders of Windows, outside them it is an escape of Bash, and a word that has been
 * read no longer says which it was. So a gate that follows folders judges a command with a backslash once for each
 * entry given here, and acts on what any of them finds: `parts`, it parts folders but before a character that needs an
 * escape; `all`, there too; `typed`, it is an escape. One reading, null, where there is nothing to choose.
 */
export function folderReadings(text) {
  if (!onWindows() || !text.includes('\\')) return [null];
  step(text.length);
  return text.search(SPECIAL) === -1 ? ['parts', 'typed'] : ['parts', 'all', 'typed'];
}
/** The folder that `word` names in the reading `folders`; `otherwise` where that reading leaves the word to the shell. */
export function folderWord(word, { folders = null, pwsh = false }, otherwise) {
  if (pwsh || folders === null || folders === 'typed') return otherwise;
  return slashes(folders === 'parts' ? word.replace(SPECIAL, '$1') : word);
}

/** What a tool names as its file: `/c/p/a.md` is `C:/p/a.md` too, whichever of the two it writes. */
export function toolPath(file) {
  if (!onWindows()) return file;
  const one = driveFolder(path.posix.normalize(slashes(file)));
  return MOUNTED.test(path.posix.normalize(slashes(file))) ? one : file;
}

/** Stands for a part of a name that the command does not say (SUBST of lib/switchboard-write.mjs). */
const UNKNOWN = '\uFFFE';
/** `CLAUDE~1`, `CONFIG~1.JSO`: the short name that Windows gives a file beside its own. */
const SHORT_NAME = new RegExp(`^[^~]{1,8}~[\\d${UNKNOWN}]+(?:\\..{0,3})?$`);
const plainPart = (part) => part === '' || part === '.' || part === '..' || !(/[. ]$/.test(part) || part.includes(':') || SHORT_NAME.test(part));

/**
 * Is `name` the only name of its file, as far as its text tells? Windows also opens a file by a name with dots or
 * spaces at the end of a part, by the name of a stream, by a short name, and through a path that starts with two
 * slashes, and no comparison of text sees that. So a write is trusted only by a plain name: a path on a drive, or one
 * from here, with none of these in it. `C:` and `C:docs` are none: they start where a shell stands on that drive. `known`: folders that the session itself names, trusted as they are written.
 */
export function isPlain(name, known = []) {
  if (!onWindows()) return true;
  step(name.length);
  const slashed = slashes(name);
  const typed = slashed.startsWith('//') ? slashed : driveFolder(path.posix.normalize(slashed));
  const above = known.find((k) => typed.toLowerCase().startsWith(k) && /^(?:\/|$)/.test(typed.slice(k.length)));
  if (above === undefined && typed.startsWith('//')) return false;
  if (/^[A-Za-z]:(?!\/)/.test(slashed)) return false;
  // As written, not as normalised: what stands before a `..` is opened too.
  const parts = above === undefined ? slashed.replace(/^\/?[A-Za-z]:/, '') : typed.slice(above.length);
  return parts.split('/').every(plainPart);
}
/** Folders for `known` of isPlain(). */
export const knownFolders = (folders) => (onWindows() ? folders.filter(Boolean).map((f) => driveFolder(slashes(f)).replace(/\/+$/, '').toLowerCase()) : []);
