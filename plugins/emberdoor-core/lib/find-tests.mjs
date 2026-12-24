/**
 * Which files the tests of a `find` can reach, and what it does with them. The words after the folders are read as
 * find reads them: `!`, `( … )`, `-a`, `-o` and `,` with their precedence, `-prune`, `-maxdepth` and `-mindepth`. A
 * test whose answer the command does not hold, such as `-newer x` or a word with an unknown part, can go either way.
 * Node standard library only; reads nothing from disk.
 */
import { step } from './judge-budget.mjs';
import { SUBST, globCouldBe } from './switchboard-write.mjs';

const YES = { may: true, must: true };
const NO = { may: false, must: false };
const MAYBE = { may: true, must: false };
const not = ({ may, must }) => ({ may: !must, must: !may });
const both = (a, b) => ({ may: a.may && b.may, must: a.must && b.must });
const either = (a, b) => ({ may: a.may || b.may, must: a.must || b.must });

const WITH_VALUE = /^-(?:regex|iregex|[acm](?:time|min)|(?:a|c)?newer|newer\w\w|size|user|group|perm|links|inum|samefile|fstype|uid|gid|used|context|i?lname|flags|regextype|files0-from)$/;
const SETTINGS = new Set(['-depth', '-d', '-xdev', '-mount', '-x', '-daystart', '-noleaf', '-warn', '-nowarn', '-follow', '-true']);
const STARTS = new Set(['-exec', '-execdir', '-ok', '-okdir']);
const PRINTS = new Set(['-print', '-print0', '-ls']);
const WRITES_TO = new Set(['-fprint', '-fprint0', '-fls', '-fprintf']);

/** Does the pattern match the text? Certain only without an unknown part or a class, and with the same letters. */
function matches(pattern, text, fold) {
  // A star of find also stands for a leading dot and for a slash: with a letter before both, globCouldBe reads it so.
  if (!globCouldBe(`x${pattern}`, `x${text}`)) return NO;
  if (pattern.includes(SUBST) || /[[\\]/.test(pattern)) return MAYBE;
  step(pattern.length);
  return { may: true, must: fold || pattern.split(/[*?]+/).every((part) => text.includes(part)) };
}

/** Index of the `;` or the `+` that ends the command of `-exec` at `from`. */
function endOfCommand(words, from) {
  for (let i = from; i < words.length; i += 1) if (words[i] === ';' || (words[i] === '+' && words[i - 1] === '{}')) return i;
  return words.length;
}

/**
 * @param {string[]} words the words after the folders, as find receives them
 * @param {{ shown: string, name: string, depth: number, folder: boolean }} file `shown`: the path as find writes it
 * @param {{ anyPath?: boolean }} [how] `anyPath`: the folders between are not known, so a test on the path or on the least depth can go either way
 * @returns {{ deleted: boolean, started: [number, number][], listed: boolean, pruned: boolean }} what can happen to it;
 *          `started`: the words of each command that can be given the file
 */
function visit(words, { shown, name, depth, folder }, { anyPath = false } = {}) {
  const did = { deleted: false, started: [], listed: false, pruned: false };
  let acts = false;
  let i = 0;
  step(words.length);
  const primary = (reach) => {
    const word = words[i++];
    const value = () => words[i++] ?? '';
    if (word === '(') {
      const answer = list(reach);
      if (words[i] === ')') i += 1;
      return answer;
    }
    if (word === '-name' || word === '-iname') return matches(value(), name, word === '-iname');
    if (/^-i?(?:path|wholename)$/.test(word)) { const answer = matches(value(), shown, word[1] === 'i'); return anyPath ? MAYBE : answer; }
    if (word === '-type' || word === '-xtype') { const kinds = value(); return kinds.includes(SUBST) ? MAYBE : kinds.split(',').includes(folder ? 'd' : 'f') ? YES : NO; }
    if (word === '-maxdepth' || word === '-mindepth') { i += 1; return YES; }
    if (word === '-false') return NO;
    if (SETTINGS.has(word)) return YES;
    if (WITH_VALUE.test(word)) { i += 1; return MAYBE; }
    if (word === '-prune') { if (reach.must) did.pruned = true; return YES; }
    if (word === '-delete') { acts = true; did.deleted ||= reach.may; return MAYBE; }
    if (PRINTS.has(word) || word === '-printf') { if (word === '-printf') i += 1; acts = true; did.listed ||= reach.may; return YES; }
    if (WRITES_TO.has(word)) { i += word === '-fprintf' ? 2 : 1; acts = true; return YES; }
    if (STARTS.has(word)) {
      const end = endOfCommand(words, i);
      if (reach.may) did.started.push([i, end]);
      i = end + 1;
      acts = true;
      return MAYBE;
    }
    return MAYBE;
  };
  const negated = (reach) => {
    let turned = false;
    while (words[i] === '!' || words[i] === '-not') { turned = !turned; i += 1; }
    const answer = primary(reach);
    return turned ? not(answer) : answer;
  };
  const ends = () => i >= words.length || ['-o', '-or', ',', ')'].includes(words[i]);
  const all = (reach) => {
    let answer = YES;
    while (!ends()) {
      if (words[i] === '-a' || words[i] === '-and') { i += 1; continue; }
      answer = both(answer, negated(both(reach, answer)));
    }
    return answer;
  };
  const any = (reach) => {
    let answer = all(reach);
    while (words[i] === '-o' || words[i] === '-or') { i += 1; answer = either(answer, all(both(reach, not(answer)))); }
    return answer;
  };
  function list(reach) {
    let answer = any(reach);
    while (words[i] === ',') { i += 1; answer = any(reach); }
    return answer;
  }
  let answer = NO;
  while (i < words.length) { answer = list(YES); if (words[i] === ')') i += 1; }
  if (!words.length) answer = YES;
  const limit = (option) => { const at = words.lastIndexOf(option); return /^\d+$/.test(words[at + 1] ?? '') && at !== -1 ? Number(words[at + 1]) : null; };
  const [least, most] = [limit('-mindepth'), limit('-maxdepth')];
  if ((least !== null && depth < least && !anyPath) || (most !== null && depth > most)) return { ...did, deleted: false, started: [], listed: false, pruned: did.pruned || (most !== null && depth > most) };
  if (!acts) did.listed = answer.may;
  return did;
}

/** The words of `args` before the tests, without find's own options, and the tests. */
export function splitFind(args) {
  let i = 0;
  const roots = [];
  while (i < args.length && (/^-[EHLPXdsx]+$/.test(args[i]) || /^-O\d?$|^-D$|^-f$/.test(args[i]))) {
    if (args[i] === '-f' && args[i + 1]) roots.push(args[i + 1]);
    i += /^-[Df]$/.test(args[i]) ? 2 : 1;
  }
  const first = args.findIndex((a, k) => k >= i && /^(?:-.|[(!,)]$)/.test(a));
  const at = first === -1 ? args.length : first;
  roots.push(...args.slice(i, at));
  return { roots: roots.length ? roots : ['.'], at };
}

/**
 * What a find does with the file `parts` below `root`, or null when it never comes to it.
 * @param {string[]} words the words after the folders
 * @param {string} root the folder as it is written
 * @param {string[]} parts the names from that folder down to the file, [] when the folder given is the file
 */
export function findReaches(words, root, parts, how = {}) {
  const at = (n) => ({ shown: [n || parts.length === 0 ? root.replace(/(.)\/+$/, '$1') : root, ...parts.slice(0, n)].join('/').replace(/^\/\//, '/'), name: n ? parts[n - 1] : root.replace(/(.)\/+$/, '$1').split('/').at(-1), depth: n, folder: n < parts.length });
  // `-delete` reads the folders last, and a folder read last cannot be left out.
  const last = words.some((w) => ['-delete', '-depth', '-d'].includes(w));
  if (!last) for (let n = 0; n < parts.length; n += 1) if (visit(words, at(n), how).pruned) return null;
  const did = visit(words, at(parts.length), how);
  return did.deleted || did.started.length || did.listed ? did : null;
}

/** The files that a find writes its own lines to: `-fprint F`. */
export const findWritesTo = (words) => words.flatMap((w, i) => (WRITES_TO.has(w) && words[i + 1] ? [words[i + 1]] : []));
/** Can it do something with what it finds, other than write it down? */
export const findActs = (words) => words.some((w) => w === '-delete' || STARTS.has(w));
