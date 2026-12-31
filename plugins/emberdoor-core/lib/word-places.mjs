/**
 * Can a word of a shell command open one of these places? `*`, `?`, `[…]`, `{a,b}` and `**` are read as a shell reads
 * them, and an expansion whose value is not known (`$F`, `${F%x}`) as anything. A name with such a part counts only when
 * a part that is written out fits one of the places too: nothing says what `$A/$B/$C` is.
 * Node standard library only.
 *
 *   isOpen(word)                      does the word hold a pattern or an expansion?
 *   patternsOf(word, cwd)             the names the word can stand for: { parts, unknown }, `unknown` when a variable of
 *                                     unknown value is in it
 *   reaches(pattern, base, places)    can it name one of `places.names` below the folder `base`?
 *
 * `places`: { names, open }, the names of the files and of every folder above them, folders first. `open`: there are
 * more names below the last one than were read, so a pattern that goes on below it counts as well.
 */
import os from 'node:os';
import path from 'node:path';

import { step } from './judge-budget.mjs';
import { SUBST, expandBraces, globCouldBe, withSubst } from './switchboard-write.mjs';

/** lib/command-words.mjs writes a space where the output of a command stands: `$(pwd)/data` is ` /data`. */
const OUTPUT = /(^|\/) +(?=\/|$)/g;
const OPEN = /[*?{[$`]|(?:^|\/) +(?:\/|$)/;
export const isOpen = (word) => OPEN.test(word);
export const fold = (s) => s.normalize('NFC').toLowerCase();
export const partsOf = (p) => fold(p.replace(/\\/g, '/')).split('/').filter((x) => x && x !== '.');

const KNOWN = [[/^\$(?:PWD\b|\{PWD\})/, (cwd) => cwd], [/^\$(?:HOME\b|\{HOME\})/, () => os.homedir()]];
/** `${F:-text}`: the text is what the word becomes when the variable is empty. The inner one first. */
const DEFAULT = /\$\{\w+:?[-=+]([^{}]*)(?:\}|$)/;
const NESTED = 4;
function readings(word, cwd) {
  let text = KNOWN.reduce((t, [name, value]) => t.replace(name, () => value(cwd)), word.replace(OUTPUT, `$1${SUBST}`));
  const out = [text];
  for (let i = 0; i < NESTED && DEFAULT.test(text); i += 1) { step(text.length); text = text.replace(new RegExp(DEFAULT, 'g'), (_, given) => given); out.push(text); }
  return out;
}

export function patternsOf(word, cwd) {
  return readings(word, cwd).flatMap((text) => {
    // Too many lists to write out: each of them can be anything.
    const names = expandBraces(text) ?? [text.replace(/\{.*\}/s, SUBST)];
    step(names.length);
    return names.map(withSubst).flatMap((name) => {
      const parts = partsOf(name);
      if (!parts.length) return [];
      const unknown = name.includes(SUBST);
      if (parts[0] !== SUBST) return [{ parts: partsOf(path.resolve(cwd, name)), unknown }];
      // `$DIR/patients/list.csv`: the folder is not known, and two names of the path are enough to recognise it.
      return parts.length > 2 ? [{ parts: ['**', ...parts.slice(1)], unknown }] : [];
    });
  });
}

/** The parts still to match after each of `at`, where `**` can also stand for no folder. */
function after(pattern, at) {
  const out = new Set(at);
  for (const i of out) if (pattern[i] === '**') out.add(i + 1);
  return out;
}
function advance(pattern, at, name) {
  const next = new Set();
  step(at.size);
  for (const i of at) {
    const part = pattern[i];
    if (part === undefined) continue;
    if (part === '**') next.add(i); else if (part === name || (/[*?[]/.test(part) || part.includes(SUBST) ? globCouldBe(part, name) : false)) next.add(i + 1);
  }
  return after(pattern, next);
}

/** Does a part hold a letter that is written out, and not only `*` or a variable? */
const isWritten = (part) => part.replace(/\[[^\]]*\]|[*?]/g, '').replaceAll(SUBST, '') !== '';

export function reaches({ parts: pattern, unknown }, base, { names, open }) {
  let start = after(pattern, [0]);
  for (const name of base) start = advance(pattern, start, name);
  if (unknown) { const last = pattern.findLastIndex(isWritten); start = new Set([...start].filter((i) => i <= last)); }
  if (!start.size) return false;
  const seen = new Map([['', start]]);
  for (const name of names) {
    const cut = name.lastIndexOf('/');
    const above = seen.get(cut === -1 ? '' : name.slice(0, cut));
    step();
    if (!above) continue;
    const here = advance(pattern, above, name.slice(cut + 1));
    if (here.has(pattern.length)) return true;
    if (here.size) seen.set(name, here);
  }
  return Boolean(open && seen.has(names.at(-1) ?? ''));
}
