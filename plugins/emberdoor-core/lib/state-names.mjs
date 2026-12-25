/**
 * A file under a state folder whose name is known only when the shell runs: `.emberdoor/d$X`, `.emberdoor/d*`,
 * `.emberdoor/scratch/$X`. It can be the tenant file or a settings file, so it is judged as that file unless every
 * value the name can take is known (`surelyKnown` in lib/shell-values.mjs).
 *
 * An unknown part at the start of a name can be `../delivery.json`, and one that is a folder of its own can be nothing.
 * One after the start of a name, `n-$X`, is that name, and one before a known end, `$X.md`, has that end. A start that
 * is a folder, there or made by the same command, is no such start: `scratch$X` is read as `scratch/$X` too.
 * Node standard library only; asks the disk only where the known part of the path leads.
 */
import { step } from './judge-budget.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { SUBST, expandBraces, globCouldBe, isAbsolute, toPosix, withSubst } from './switchboard-write.mjs';
import { foldName } from './fold-name.mjs';
import { STATE_DIRS } from './names.mjs';
import { ALWAYS_ASKED, ALWAYS_PROTECTED } from './write-rules.mjs';

/** Something in a word that the command does not say, or that the shell opens. */
const OPEN = /[$`\ufffe*?[{]/;
const NAMES = [...new Set([...ALWAYS_ASKED, ...ALWAYS_PROTECTED].map((glob) => path.posix.basename(glob)))];
/** The word with SUBST for each output of a command in it. Before the names: what stands behind a name is not part of it. */
export function withOutputs(word) {
  const [from, to] = [word.indexOf('$('), word.lastIndexOf(')')];
  return (from !== -1 && to > from ? word.slice(0, from) + SUBST + word.slice(to + 1) : word).replace(/`[^`]*`/g, SUBST);
}
const after = (word, mark) => word.slice(word.lastIndexOf(mark) + 1);
/** The last part, and it from its first unknown text on: the start before that can be a folder. */
const lastParts = (word) => { const last = after(word, '/'); return last.indexOf(SUBST) > 0 ? [last, last.slice(last.indexOf(SUBST))] : [last]; };
/** Can the last part of this word be the name of such a file, whatever its variables hold? Most cannot. */
export function canEndAsStateFile(word) {
  if (!OPEN.test(word)) return false;
  const known = withSubst(withOutputs(word));
  return (known.includes('{') ? expandBraces(known) ?? [SUBST] : [known]).some((one) => (one.includes('\\') ? [one, toPosix(one)] : [one]).flatMap(lastParts).some((last) => NAMES.some((name) => globCouldBe(last, name))));
}
const GLOB = /[*?[]/;
const isOpen = (part) => part.includes(SUBST) || GLOB.test(part);
const isUnknown = (part) => part !== '' && [...part].every((c) => c === SUBST);
/** Folders looked at for one pattern; past it, it counts as one that names a folder. */
const MAX_LOOKS = 200;

/** `a/./b/../c` is `a/c`. An unknown part can hold a `..` of its own, so the `..` after it takes nothing away. */
function normalized(parts) {
  const out = [];
  parts.forEach((p, i) => {
    if (p === '..' && out.at(-1)?.startsWith(SUBST)) out[out.length - 1] = SUBST;
    else if (p === '..' && out.length > 1 && out.at(-1) !== '..') out.pop();
    else if (i === 0 || (p !== '' && p !== '.')) out.push(p);
  });
  return out;
}

/** Do these parts name a folder? One that is not known is left out, as if it were nothing. */
function namesFolder(parts, isFolder, left = { looks: MAX_LOOKS }) {
  left.looks -= 1;
  if (left.looks < 0) return true;
  const known = parts.filter((p) => !isUnknown(p));
  if (known.some((p) => p.includes(SUBST))) return false;
  const at = known.findIndex((p) => GLOB.test(p));
  if (at === -1) return isFolder(path.posix.normalize(known.join('/') || '/'));
  let entries = [];
  try { entries = fs.readdirSync(known.slice(0, at).join('/') || '/'); } catch { return false; }
  step(entries.length * known[at].length);
  return entries.some((name) => globCouldBe(known[at], name) && namesFolder([...known.slice(0, at), name, ...known.slice(at + 1)], isFolder, left));
}

/** `scratch$X` where `scratch` is a folder: also `scratch/$X`, since what follows can start with a slash. */
function withFoldersOpened(parts, isFolder) {
  const opened = parts.flatMap((p, i) => {
    const k = p.indexOf(SUBST);
    return k > 0 && namesFolder([...parts.slice(0, i), p.slice(0, k)], isFolder) ? [p.slice(0, k), p.slice(k)] : [p];
  });
  return opened.length > parts.length ? [parts, opened] : [parts];
}

/** Where the known folders at the start of the path lead, through links. */
function throughLinks(parts) {
  const first = parts.findIndex(isOpen);
  const known = parts.slice(0, first).join('/') || '/';
  try { return [...toPosix(fs.realpathSync.native(known)).split('/'), ...parts.slice(first)]; } catch { return parts; }
}

/**
 * @param {string} spelling the target as the shell reads it
 * @param {string} dir the absolute folder it is written from
 * @param {string} root the folder that stands for one that is not known
 * @param {(at: string) => boolean} isFolder is there a folder at this absolute path, or does the command make one?
 * @returns {string[]} the always-asked files and settings files it can be, the first kind first
 */
export function possibleStateFiles(spelling, dir, root, isFolder) {
  const word = withSubst(toPosix(withOutputs(spelling)));
  step(word.length);
  if (!isOpen(word) || word.endsWith('/')) return [];
  const found = new Set();
  for (const one of expandBraces(word) ?? [word]) {
    const typed = one.split('/');
    const from = typed.findIndex((p) => !isUnknown(p));
    // A folder that is only a variable, at the start: what follows is judged as in the project, as every target is.
    const tail = from > 0 ? typed.slice(from).join('/') : one;
    const full = isAbsolute(tail) ? tail : `${from > 0 ? root : dir}/${tail}`;
    for (const parts of withFoldersOpened(full.split('/'), isFolder).map(normalized).filter((p) => p.some(isOpen)).flatMap((p) => [p, throughLinks(p)])) {
      const state = parts.findLastIndex((p, i) => i < parts.length - 1 && STATE_DIRS.includes(foldName(p)));
      if (state === -1) continue;
      const below = parts.slice(state + 1);
      if (!below.some(isOpen)) continue;
      const free = below.findLastIndex((p) => p.startsWith(SUBST));
      if (free < below.length - 1 && below.length - 1 - (free + 1) > 0) continue; // a known folder in between
      for (const name of NAMES) if (globCouldBe(below.at(-1), name)) found.add([...parts.slice(0, state + 1), name].join('/'));
    }
  }
  return [...found];
}
