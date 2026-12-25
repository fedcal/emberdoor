/**
 * One rule for a write whose file cannot be told: when a value in the same command holds the name of a
 * protected file, and the target can be that name, the command is not proven harmless.
 *
 * A value is what a command gives to a name or passes on: `X=v`, the words of `for X in a b`, `set -- v`, the text
 * inside `${X:-v}`, and the words of a command whose output is used, `$(echo v | sed …)`. When the target is an
 * argument, `$1` or `$@`, every word counts. A name is looked for with its ends taken off, as in `yarn.lock.bak`.
 * Node standard library only; reads nothing from disk.
 */
import { step } from './judge-budget.mjs';
import path from 'node:path';
import { SUBST, globCouldBe, tokenize, toPosix, withSubst } from './switchboard-write.mjs';
import { nestedCommands } from './nested-commands.mjs';
import { once } from './shell-values.mjs';
import { isAlwaysAsked, isSwitchboardFile } from './write-rules.mjs';

const APART = /[\s'"`=;|&<>(){}:,\uffff\ufffe]+/;
const ASSIGNS = /^\$?[A-Za-z_]\w*(?:\[[^\]]*\])?\+?=/;
const DEFAULT_TEXT = /\$\{[^{}]{0,64}?[-=+/]([^{}]{0,1024})\}/g;
/** `$(…)`, also as the tokenizer leaves it: one text that is not known. */
const OUTPUT = /\$?\ufffe(?:.*\))?|\$\(.*\)/s;
const ARGUMENT = /\$(?:\{!?[0-9@*#]|[0-9@*])/;
/** Ends that a cut can take off: after or before one of these. */
const JOINT = /[.\-_~@+]/;
/** Past it the names are not looked through: any target can be one of them. */
const MAX_PIECES = 5000;
/** The same for the pairs of a target and a name. */
const MAX_PAIRS = 1_000_000;

/** `cat FILE` and `jq FILTER FILE` give out what is in the file, never its name. */
function givesContent(ws) {
  if (ws[0] === 'cat') return true;
  return ws[0] === 'jq' && ws.length > 2 && ws.slice(1).every((w) => !w.startsWith('-') || /^-[rce]+$/.test(w)) && ws.filter((w) => !w.startsWith('-')).length === 3;
}

/** The words of a text that may be a value. `all`: every word counts, because its output or its arguments are used. */
function valueWords(text, { all = false } = {}) {
  const { segments, meta } = tokenize(text);
  return segments.flatMap((ws, i) => {
    step(ws.length);
    const values = ws.flatMap((w) => [...(ASSIGNS.test(w) ? [w.replace(ASSIGNS, '')] : []), ...[...w.matchAll(DEFAULT_TEXT)].map((m) => m[1])]);
    const list = i > 0 && meta[i - 1].end === '(' && /=$/.test(segments[i - 1].at(-1) ?? '') ? ws : [];
    const loop = ws.indexOf('for');
    if (loop !== -1 && ws[loop + 2] === 'in') values.push(...ws.slice(loop + 3));
    if (ws[0] === 'set' || (all && !givesContent(ws))) values.push(...ws.slice(1));
    return [...values, ...list];
  });
}

/** `yarn.lock.bak`: it, and what is left when ends are taken off. */
function pieces(word) {
  step(word.length * 8);
  const name = toPosix(word).replace(/\/+$/, '');
  const base = name.slice(name.lastIndexOf('/') + 1);
  const dir = name.slice(0, name.length - base.length);
  const at = [...base].flatMap((c, i) => (JOINT.test(c) ? [i] : [])).slice(0, 8);
  const starts = [0, ...at.map((i) => i + 1)];
  const ends = [base.length, ...at];
  const first = dir.slice(0, dir.indexOf('/'));
  const dirs = [dir, ...[...first].flatMap((c, i) => (JOINT.test(c) ? [dir.slice(i), dir.slice(i + 1)] : [])).slice(0, 8)];
  return starts.flatMap((s) => ends.filter((e) => e > s).flatMap((e) => dirs.map((d) => d + base.slice(s, e))));
}

/** The protected names that these words hold. `isProtected(name)`: is a file of that name protected? */
function heldNames(words, isProtected) {
  const found = new Map();
  const seen = new Set();
  for (const token of new Set(words.flatMap((w) => w.split(APART)))) {
    if (token.length < 3 || token.length > 300) continue;
    for (const piece of pieces(token)) {
      if (seen.has(piece)) continue;
      if (seen.size >= MAX_PIECES) return [{ name: null }];
      seen.add(piece);
      if (isProtected(piece)) found.set(piece, { name: piece, folder: false });
      else if (isProtected(`${piece}/x`)) found.set(piece, { name: piece, folder: true });
    }
  }
  return [...found.values()];
}

/** The target as a pattern: what is not known in it can be any text. */
export const withUnknown = (target) => withSubst(toPosix(target).replace(OUTPUT, SUBST));

/** Can this target, with something in it that is not known, be the file of that name? */
function couldBeHeld(target, { name, folder }) {
  if (name === null) return true;
  step(target.length + name.length);
  const t = withUnknown(target);
  if (!t.includes(SUBST)) return false;
  const parts = t.split('/').filter((p) => p && p !== '.');
  const last = parts.at(-1) ?? '';
  const base = path.posix.basename(name);
  if (last.includes(SUBST) && globCouldBe(last, base)) return true;
  return folder && parts.slice(0, -1).some((p) => p.includes(SUBST) && globCouldBe(p, base));
}

/**
 * A target that can be a protected file whose name the command holds, as `{ target, name, hit }`: the settings
 * first, then the files that no override covers; or null. `name` is null when there were too many to look through.
 * @param {string[]} targets written files with something in them that is not known
 * @param {string[]} texts the readings of the command and the scripts it gives to a shell
 * @param {(name: string) => string|null} isProtected the pattern that protects a file of that name, kept in `hit`
 */
export function heldTarget(targets, texts, isProtected) {
  if (!targets.length) return null;
  const isHeld = once((name) => isProtected(name));
  // Two targets with the same known part have the same answer.
  const one = (list) => [...new Map(list.map((t) => [withUnknown(t), t])).values()];
  const find = (list, words) => {
    const held = list.length ? heldNames(words, isHeld) : [];
    if (held.length * list.length > MAX_PAIRS) return [{ target: list[0], name: null }];
    return (held.length ? list : []).flatMap((target) => held.filter((h) => couldBeHeld(target, h)).map((h) => ({ target, name: h.name, hit: h.name && isHeld(h.name) })));
  };
  const values = texts.flatMap((t) => [...valueWords(t), ...nestedCommands(t).slice(0, -1).flatMap((n) => valueWords(n.text, { all: true }))]);
  const given = targets.filter((t) => ARGUMENT.test(t));
  const hits = [...find(one(targets), values), ...find(one(given), given.length ? texts.flatMap((t) => valueWords(t, { all: true })) : [])];
  return hits.find((h) => h.name && isSwitchboardFile(h.name)) ?? hits.find((h) => isAlwaysAsked(h.hit)) ?? hits[0] ?? null;
}
