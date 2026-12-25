/**
 * A file under a state folder whose name is known only when the shell runs: `.emberdoor/d$X`, `.emberdoor/d*`,
 * `.emberdoor/scratch/$X`. It can be the tenant file or a settings file, so it is judged as that file unless every
 * value the name can take is known (`surelyKnown` in lib/shell-values.mjs).
 *
 * An unknown part at the start of a name can be `../delivery.json`, and one that is a folder of its own can be nothing.
 * One after the start of a name, `n-$X`, is that name, and one before a known end, `$X.md`, has that end. A start that
 * is a folder or begins the name of one, there or made by the same command, is no such start: `scratch$X` is read as
 * `scratch/$X` too, and `scr$X` as `$X`.
 *
 * One output is known by its shape: `$(date +%F)` in the name of a file of `metrics/` is read as a date typed out,
 * where the call holds no other variable or output and starts nothing that could make `date` print anything else
 * (datesKnown), and the folder holds no link (withDates).
 * Node standard library only; asks the disk only where the known part of the path leads.
 */
import { HEREDOC_SAFE_COMMANDS, startedCommands } from './heredoc-data.mjs';
import { step, stepDisk } from './judge-budget.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { SUBST, expandBraces, globCouldBe, isAbsolute, toPosix, withSubst } from './switchboard-write.mjs';
import { foldName } from './fold-name.mjs';
import { STATE_DIRS } from './names.mjs';
import { once } from './shell-values.mjs';
import { ALWAYS_ASKED, ALWAYS_PROTECTED } from './write-rules.mjs';

/** `date` with one format whose output is digits, letters and `-_.:`: never a slash. */
const DATE = /\$\(date (?:-u )?(["']?)\+(["']?)(?:%[FYmdHMSjs]|[-_.:T])+\2\1\)/g;
/** Any date: what stands for one the format above prints. */
const SOME_DATE = '2000-01-01';
/** Commands that change nothing `date` is found by: they set no variable, function or alias, and make no link or program. */
const LEAVES_DATE = new Set(HEREDOC_SAFE_COMMANDS.filter((n) => !['tee', 'cp', 'mv', 'rm', 'chmod', 'touch', 'test', '['].includes(n)).concat('grep'));

/**
 * Does the whole call show that all it does not write out is the date of the system? Every `$` and backtick is one of
 * the dates above, and every command is one that is listed; an assignment has no name that is listed.
 */
export function datesKnown(command) {
  if (!command.includes('$(date ') || /[$`]/.test(command.replace(DATE, ''))) return false;
  const commands = startedCommands(command);
  return Boolean(commands?.every(({ words }) => !words.length || (LEAVES_DATE.has(words[0]) && !(words[0] === 'printf' && words.some((w) => w.startsWith('-v'))))));
}

/** The folder is not there, or it is a folder of its own that holds no link. */
function holdsNoLink(folder) {
  stepDisk();
  try {
    if (!fs.lstatSync(folder).isDirectory()) return false;
    const entries = fs.readdirSync(folder, { withFileTypes: true });
    step(entries.length);
    return entries.length <= MAX_ENTRIES && !entries.some((e) => e.isSymbolicLink());
  } catch (err) { return err.code === 'ENOENT'; }
}

/** An output as the reading of a word leaves it, in a call datesKnown() accepts: a date. */
const DATED = new RegExp(`\\$?${SUBST}`, 'g');

/** `<state>/metrics/<name with a date>`, written from `dir`, with the date typed out; every other word as it is. */
export function withDates(word, dir) {
  const at = word.lastIndexOf('/');
  const [folder, name] = [word.slice(0, at), word.slice(at + 1)];
  const parts = folder.split('/');
  if (at < 0 || parts.at(-1) !== 'metrics' || !STATE_DIRS.includes(parts.at(-2))) return word;
  const typed = name.replace(DATED, SOME_DATE);
  if (typed === name || /[$`\\*?[{]/.test(typed)) return word;
  return holdsNoLink(isAbsolute(folder) ? folder : `${dir}/${folder}`) ? `${folder}/${typed}` : word;
}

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
/** Entries read of one folder; past it, it can hold any name. */
const MAX_ENTRIES = 4000;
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

/**
 * The folders there are, on disk or made by the command (`made()` gives the paths it makes). `names(dir)`: those in
 * `dir`, folded and sorted; null when it cannot be listed or holds more than MAX_ENTRIES. `leads(dir)`: its real path,
 * null when it is not there.
 */
export function folderView(made) {
  const making = once(() => {
    const inside = new Map();
    for (const at of made()) {
      step(at.length);
      const parts = at.split('/');
      for (let i = 1; i < parts.length; i += 1) {
        const dir = parts.slice(0, i).join('/') || '/';
        if (!inside.has(dir)) inside.set(dir, new Set());
        inside.get(dir).add(foldName(parts[i]));
      }
    }
    return inside;
  });
  const isDirectory = (at) => { stepDisk(); try { return fs.statSync(at).isDirectory(); } catch { return false; } };
  const names = once((dir) => {
    const found = new Set(making('all').get(dir));
    let [open, count, listed] = [null, 0, true];
    stepDisk();
    try {
      open = fs.opendirSync(dir);
      for (let e = open.readSync(); e && count <= MAX_ENTRIES; e = open.readSync()) {
        count += 1;
        if (e.isDirectory() || (!e.isFile() && isDirectory(`${dir}/${e.name}`))) found.add(foldName(e.name));
      }
    } catch (err) {
      listed = err.code === 'ENOENT' || err.code === 'ENOTDIR';
    } finally { open?.closeSync(); }
    step(count); // not in the try: its refusal must reach the gate
    return listed && count <= MAX_ENTRIES ? [...found].sort() : null;
  });
  const has = once((at) => isDirectory(at) || Boolean(making('all').get(path.posix.dirname(at))?.has(foldName(path.posix.basename(at)))));
  const leads = once((at) => { stepDisk(); try { return toPosix(fs.realpathSync.native(at)); } catch { return null; } });
  return { names, has, leads };
}

/** Does one of these sorted names begin with `start`? */
function begins(names, start) {
  let [low, high] = [0, names.length];
  while (low < high) { const mid = (low + high) >> 1; if (names[mid] < start) low = mid + 1; else high = mid; }
  step(start.length);
  return Boolean(names[low]?.startsWith(start));
}

/** Is there a folder whose name is `start`, or begins with it, in the folder these parts name? A part that is not known is left out. */
function hasFolder(parents, start, view, whole, left = { looks: MAX_LOOKS }) {
  left.looks -= 1;
  if (left.looks < 0) return true;
  const known = parents.filter((p) => !isUnknown(p));
  if (known.some((p) => p.includes(SUBST))) return false;
  const at = known.findIndex((p) => GLOB.test(p));
  const dir = path.posix.normalize((at === -1 ? known : known.slice(0, at)).join('/') || '/');
  if (at === -1 && whole && !GLOB.test(start)) return view.has(path.posix.join(dir, start));
  const names = view.names(dir);
  if (names === null) return !whole;
  if (at === -1 && !GLOB.test(start)) return begins(names, foldName(start));
  const pattern = at === -1 ? `${start}${whole ? '' : '*'}` : known[at];
  step(names.length * pattern.length);
  return names.some((name) => globCouldBe(pattern, name) && (at === -1 || hasFolder([...known.slice(0, at), name, ...known.slice(at + 1)], start, view, whole, left)));
}

/**
 * `scratch$X` where `scratch` is a folder: also `scratch/$X`, since what follows can start with a slash. `scr$X` where
 * a folder's name begins so: also `$X`, since what follows can finish that name first.
 */
function withFoldersOpened(parts, view) {
  const opened = (whole, read) => parts.flatMap((p, i) => {
    const k = p.indexOf(SUBST);
    return k > 0 && hasFolder(parts.slice(0, i), p.slice(0, k), view, whole) ? read(p.slice(0, k), p.slice(k)) : [p];
  });
  return [parts, opened(true, (start, rest) => [start, rest]), opened(false, (_, rest) => [rest])];
}

/** Where the known folders at the start of the path lead, through links. */
function throughLinks(parts, view) {
  const first = parts.findIndex(isOpen);
  const known = parts.slice(0, first).join('/') || '/';
  const real = view.leads(known);
  return real === null ? parts : [...real.split('/'), ...parts.slice(first)];
}

/**
 * @param {string} spelling the target as the shell reads it
 * @param {string} dir the absolute folder it is written from
 * @param {string} root the folder that stands for one that is not known
 * @param {{ names: Function, has: Function, leads: Function }} view the folders there are, from folderView()
 * @returns {string[]} the always-asked files and settings files it can be, the first kind first
 */
export function possibleStateFiles(spelling, dir, root, view) {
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
    for (const parts of withFoldersOpened(full.split('/'), view).map(normalized).filter((p) => p.some(isOpen)).flatMap((p) => [p, throughLinks(p, view)])) {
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
