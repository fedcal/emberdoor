/**
 * Could `find … -delete` or `find … -exec PROGRAM {}` reach one of these paths? (ROADMAP M95,
 * issue #183; re-review of 2026-12-18, finding N4.) `find ../proj -mindepth 1 -delete` removes the
 * team file, and with it every gate, without naming it.
 *
 * The expression is read branch by branch (`-o`). A test this module knows (`-name`, `-path`,
 * `-type`, `-empty`, the depth limits and their negations) can rule a path out; one it does not
 * know rules nothing out. Node standard library only. Pure functions.
 */
import path from 'node:path';

const escapeRe = (s) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const MAX_STARS = 4;
/** find's patterns: `*` and `?` also match `/`. Null for a pattern too costly to test. */
function matcher(pattern, insensitive) {
  const text = pattern.replace(/\*+/g, '*');
  if ((text.match(/\*/g) ?? []).length > MAX_STARS || text.length > 1024) return null;
  const re = text.replace(/\[[^\]]*\]|[\s\S]/g, (c) => (c === '*' ? '[\\s\\S]*' : c === '?' || c.length > 1 ? '[\\s\\S]' : escapeRe(c)));
  return new RegExp(`^${re}$`, insensitive ? 'i' : '');
}

/** Does one test hold for the candidate: true, false, or null when it cannot be told. */
function holds(test, value, c) {
  if (/^-i?name$/.test(test)) return matcher(value, test === '-iname')?.test(path.posix.basename(c.abs)) ?? null;
  if (/^-i?(?:path|wholename)$/.test(test)) return matcher(value, /^-i/.test(test))?.test(c.shown) ?? null;
  if (test === '-type') return value.split(',').includes(c.dir ? 'd' : 'f');
  if (test === '-empty') return false; // a layer file and the directories above it hold something
  if (test === '-maxdepth') return c.depth <= Number(value);
  if (test === '-mindepth') return c.depth >= Number(value);
  return null;
}

const TAKES_VALUE = /^-(?:i?name|i?path|i?wholename|i?regex|i?lname|type|xtype|maxdepth|mindepth|size|perm|user|group|uid|gid|links|inum|fstype|context|used|regextype|[acm](?:min|time)|newer\w*|anewer|cnewer|samefile|flags|files0-from)$/;
const RUNS = /^-(?:exec|execdir|ok|okdir)$/;

/** The expression as branches of `{ test, value, negated }`; a program run by -exec is one entry. */
function branches(expression) {
  const out = [[]];
  let negated = false;
  for (let i = 0; i < expression.length; i += 1) {
    const a = expression[i];
    if (a === '-o' || a === '-or' || a === ',') { out.push([]); negated = false; continue; }
    if (a === '!' || a === '-not') { negated = !negated; continue; }
    if (/^\\?[()]$/.test(a)) { if (negated && a.includes('(')) return null; continue; }
    if (a === '-a' || a === '-and') continue;
    const entry = { test: a, value: null, negated };
    if (RUNS.test(a)) {
      const from = i + 1;
      while (i + 1 < expression.length && !/^\\?;$/.test(expression[i + 1]) && !(expression[i + 1] === '+' && expression[i] === '{}')) i += 1;
      entry.words = expression.slice(from, i + 1);
      entry.value = entry.words.join(' ');
      i += 1;
    } else if (TAKES_VALUE.test(a)) { i += 1; entry.value = expression[i] ?? ''; }
    out[out.length - 1].push(entry);
    negated = false;
  }
  return out;
}

/** The arguments without the patterns that name what to leave alone: `-not -path P`, `-path P -prune`. */
export function withoutFindExclusions(args) {
  const isPattern = (a) => /^-i?(?:name|path|wholename)$/.test(a ?? '');
  return args.filter((_, i) => !(isPattern(args[i - 1]) && (/^(?:!|-not)$/.test(args[i - 2] ?? '') || args[i + 1] === '-prune')));
}

/**
 * @param {string[]} args the words after `find`
 * @param {string[]} files absolute paths of the files to protect, which exist
 * @param {(word: string) => string[]} resolve the absolute paths a starting point may be
 * @param {(program: string, words: string[], action: string) => boolean} reads whether a program run by -exec leaves the files alone
 */
export function findReaches(args, files, resolve, reads) {
  let k = 0;
  while (k < args.length && /^-(?:[HLPEXdsx]+|O\d|D)$/.test(args[k])) k += 1;
  const starts = [];
  while (k < args.length && !/^(?:-|!$|\\?\($)/.test(args[k])) { starts.push(args[k]); k += 1; }
  const expression = args.slice(k);
  const acts = (e) => e.test === '-delete' || (RUNS.test(e.test) && !reads(e.value, e.words, e.test));
  const list = branches(expression);
  if (list !== null && !list.some((b) => b.some(acts))) return false;
  if (list === null && !expression.some((a) => a === '-delete' || RUNS.test(a))) return false;
  // `-prune` does nothing where find works depth first, which `-delete` implies.
  const depthFirst = args.some((a) => a === '-delete' || a === '-depth' || /^-[HLPEXsx]*d[HLPEXdsx]*$/.test(a));
  // Depth limits hold for the whole expression, wherever they are written.
  const limits = (list ?? []).flat().filter((e) => /^-(?:max|min)depth$/.test(e.test));

  for (const start of starts.length ? starts : ['.']) {
    for (const root of resolve(start)) {
      const top = root === '/' ? '/' : root.replace(/\/+$/, '');
      for (const file of files) {
        if (file !== top && !file.startsWith(top === '/' ? '/' : `${top}/`)) continue;
        if (list === null) return true;
        const parts = file.slice(top.length).split('/').filter(Boolean);
        // `find .//` shows `.//a`, and some versions `./a`: a pattern must leave the file out in both.
        const shownAs = [`${start.replace(/\/+$/, '')}/`, start.endsWith('/') ? start : `${start}/`];
        const candidates = shownAs.map((prefix) => Array.from({ length: parts.length + 1 }, (_, depth) => {
          const below = parts.slice(0, depth).join('/');
          return { abs: below ? path.posix.join(top, below) : top, shown: below ? prefix + below : start, depth, dir: depth < parts.length };
        }));
        for (const [c, above] of candidates.flatMap((list1) => list1.map((x) => [x, list1.slice(0, x.depth + 1)]))) {
          if (limits.some((e) => holds(e.test, e.value, c) === false)) continue;
          let pruned = false;
          for (const branch of list) {
            const prunes = branch.some((e) => e.test === '-prune');
            const rulesOut = (cand, strict) => branch.some((e) => {
              if (acts(e) || e.test === '-prune') return false;
              const h = holds(e.test, e.value, cand);
              return h === null ? strict : (e.negated ? h : !h);
            });
            if (prunes) { if (!depthFirst && above.some((up) => !rulesOut(up, true))) pruned = true; continue; }
            const action = branch.find(acts);
            if (!action || pruned || rulesOut(c, false)) continue;
            // -delete leaves a directory that is not empty: only the file itself counts.
            if (action.test === '-delete' && c.dir) continue;
            return true;
          }
        }
      }
    }
  }
  return false;
}
