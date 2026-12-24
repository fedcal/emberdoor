/**
 * A file under a state folder whose name is known only when the shell runs: `.emberdoor/d$X`, `.emberdoor/d*`,
 * `.emberdoor/scratch/$X`. It can be the tenant file, which a person is always asked about, so it is judged as that
 * file unless every value the name can take is known (`surelyKnown` in lib/shell-values.mjs).
 *
 * An unknown part at the start of a name can be `../delivery.json`, and one that is a folder of its own can be nothing.
 * One after the start of a name, `n-$X`, is that name, and one before a known end, `$X.md`, has that end.
 * Node standard library only; asks the disk only where the known part of the path leads.
 */
import { step } from './judge-budget.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { SUBST, expandBraces, globCouldBe, isAbsolute, toPosix, withSubst } from './switchboard-write.mjs';
import { foldName } from './fold-name.mjs';
import { STATE_DIRS } from './names.mjs';
import { ALWAYS_ASKED } from './write-rules.mjs';

/** Something in a word that the command does not say, or that the shell opens. */
const OPEN = /[$`\ufffe*?[{]/;
const NAMES = [...new Set(ALWAYS_ASKED.map((glob) => path.posix.basename(glob)))];
/** The word with SUBST for each output of a command in it. Before the names: what stands behind a name is not part of it. */
export function withOutputs(word) {
  const [from, to] = [word.indexOf('$('), word.lastIndexOf(')')];
  return (from !== -1 && to > from ? word.slice(0, from) + SUBST + word.slice(to + 1) : word).replace(/`[^`]*`/g, SUBST);
}
const after = (word, mark) => word.slice(word.lastIndexOf(mark) + 1);
/** Can the last part of this word be the name of an always-asked file, whatever its variables hold? Most cannot. */
export function canEndAsStateFile(word) {
  if (!OPEN.test(word)) return false;
  const known = withSubst(withOutputs(word));
  return (known.includes('{') ? expandBraces(known) ?? [SUBST] : [known]).some((one) => NAMES.some((name) => globCouldBe(after(one, '/'), name) || (one.includes('\\') && globCouldBe(after(toPosix(one), '/'), name))));
}
const isOpen = (part) => part.includes(SUBST) || /[*?[]/.test(part);
const isUnknown = (part) => part !== '' && [...part].every((c) => c === SUBST);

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
 * @returns {string[]} the always-asked files it can be
 */
export function possibleStateFiles(spelling, dir, root) {
  const word = withSubst(toPosix(withOutputs(spelling)));
  step(word.length);
  if (!isOpen(word) || word.endsWith('/')) return [];
  const found = new Set();
  for (const one of expandBraces(word) ?? [word]) {
    const typed = one.split('/');
    const from = typed.findIndex((p) => !isUnknown(p));
    // A folder that is only a variable, at the start: what follows is judged as in the project, as every target is.
    const tail = from > 0 ? typed.slice(from).join('/') : one;
    const full = path.posix.normalize(isAbsolute(tail) ? tail : path.posix.join(from > 0 ? root : dir, tail));
    if (!isOpen(full)) continue;
    for (const parts of [full.split('/'), throughLinks(full.split('/'))]) {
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
