/**
 * What the shell makes of a variable whose value it cuts or changes: `${X%.bak}`, `${X##*\/}`, `${X/a/b}`,
 * `${X:0:4}`, and `${X:r}` of zsh. One rule: with a known value the result is worked out as the shell
 * does; what this file cannot work out leaves the folder of the value and a name that is not known (`$?`).
 *
 * lib/shell-values.mjs adds the results to what it knows, so this can only find more names. Patterns are
 * matched by a table, not by a regular expression, and all of a command, with the
 * texts it gives to another shell, shares one amount of work (`workOf`): past it every result is a name that is not known. Node standard library only; reads nothing from disk.
 */
import { step } from './judge-budget.mjs';

const FLAGS = String.raw`(?:\([^()\s]{0,64}\))?`;
const INDEX = String.raw`(?:\[[^\][\s]{0,64}\])?`;
/** `${NAME`, an operator that cuts or changes, and its text, which may hold a plain `${…}`. `:-` and its kin are defaults. */
const CUT = new RegExp(String.raw`\$\{(${FLAGS})(\w+)${INDEX}((?:[%#/^,@]|:(?![-=?+:#%|*^]))(?:[^{}\\]|\\.|\$\{[^{}]*\})*)\}|\$(\w+)((?::[rhtelu])+)`, 'gs');
const UNKNOWN = '$?';
const MAX_PATTERN = 64;
const MAX_WORDS = 16;
const MAX_ROUNDS = 6;
const MAX_CHARS = 1024;
const MAX_WORK = 4_000_000;

/** The work of one judgement: `steps` of patterns, `texts` for another shell, and `names` they come to. The maps of every inner text share it. */
const newWork = () => ({ steps: 0, texts: 0, names: 0 });
const works = new WeakMap();
export function workOf(values) {
  if (!works.has(values)) works.set(values, newWork());
  return works.get(values);
}
/** `values` belongs to the same judgement as `from`. */
export function sameWork(values, from) {
  works.set(values, workOf(from));
  return values;
}
/** Is there work left for this many steps, in the command that `values` belongs to? */
function spend(values, steps) {
  const work = workOf(values);
  step(steps);
  work.steps += steps;
  return work.steps <= MAX_WORK;
}

const folderOf = (value) => value.slice(0, value.lastIndexOf('/') + 1);
const notWorkedOut = (value) => [...new Set([value, `${folderOf(value)}${UNKNOWN}`])];

/** A shell pattern as a list of steps, each `{ star }` or `{ fits }`; null for what is not modelled. */
function steps(pattern) {
  if (pattern.length > MAX_PATTERN || /[$`(]/.test(pattern)) return null;
  const out = [];
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === "'" || ch === '"') continue;
    if (ch === '*') { if (!out.at(-1)?.star) out.push({ star: true }); continue; }
    if (ch === '?') { out.push({ fits: () => true }); continue; }
    if (ch === '[') {
      const m = /^\[([!^]?)([\w.\- ]+)\]/.exec(pattern.slice(i));
      if (!m) return null;
      const [, not, chars] = m;
      const inside = (c) => [...chars].some((x, k) => x === c || (x === '-' && k > 0 && k < chars.length - 1 && chars[k - 1] <= c && c <= chars[k + 1]));
      out.push({ fits: (c) => inside(c) !== Boolean(not) });
      i += m[0].length - 1;
      continue;
    }
    if (ch === '\\' && i + 1 < pattern.length) i += 1;
    const literal = pattern[i];
    out.push({ fits: (c) => c === literal });
  }
  return out;
}

/** The lengths of the starts of `chars` that the steps match, from the shortest. */
function matches(chars, list) {
  let row = Array.from({ length: chars.length + 1 }, (_, i) => i === 0);
  for (const step of list) {
    const next = new Array(chars.length + 1).fill(false);
    for (let j = 0; j <= chars.length; j += 1) next[j] = step.star ? row[j] || (j > 0 && next[j - 1]) : j > 0 && row[j - 1] && step.fits(chars[j - 1]);
    row = next;
  }
  return row.flatMap((yes, i) => (yes ? [i] : []));
}

/** `${X#p}` and `${X%p}`: the value without its start or its end; null when that cannot be told. */
function trimmed(value, { end, longest, pattern }, values) {
  const list = steps(pattern);
  if (!list || !spend(values, value.length * list.length)) return null;
  const chars = end ? [...value].reverse() : [...value];
  const found = matches(chars, end ? [...list].reverse() : list);
  if (!found.length) return /[*?[]/.test(value) ? null : value; // the files a pattern stands for can match where it does not
  const rest = chars.slice(found[longest ? found.length - 1 : 0]);
  return (end ? rest.reverse() : rest).join('');
}

/** `${X/p/r}`: the first match, `//` every match, `/#` at the start, `/%` at the end; the longest each time. */
function replaced(value, op, values) {
  const [, where, pattern, text = ''] = /^\/([/#%]?)((?:[^\\/]|\\.)*)(?:\/(.*))?$/s.exec(op) ?? [];
  const list = pattern ? steps(pattern) : null;
  if (!list || /[$`&]/.test(text)) return null;
  const by = text.replace(/\\(.)/g, '$1').replace(/['"]/g, '');
  if (where === '#' || where === '%') {
    const rest = trimmed(value, { end: where === '%', longest: true, pattern }, values);
    if (rest === null || rest === value) return rest;
    return where === '#' ? by + rest : rest + by;
  }
  const chars = [...value];
  let out = '';
  let found = false;
  for (let i = 0; i < chars.length;) {
    if (!spend(values, (chars.length - i) * list.length)) return null;
    const length = found && where !== '/' ? 0 : matches(chars.slice(i), list).at(-1) ?? 0;
    out += length ? by : chars[i];
    found ||= length > 0;
    i += length || 1;
  }
  return !found && /[*?[]/.test(value) ? null : out;
}

/** `${X:2}`, `${X:0:4}`, `${X: -4}`, `${X:0:-4}` with plain numbers. */
function sliced(value, op) {
  const m = /^:\s*\(?\s*(-?\d{0,6})\s*\)?\s*(?::\s*\(?\s*(-?\d{0,6})\s*\)?\s*)?$/.exec(op);
  if (!m || !/\d/.test(op) || /[$*?[]/.test(value)) return null;
  const from = Number(m[1] || 0);
  const length = m[2] === undefined ? undefined : Number(m[2] || 0);
  const rest = value.slice(from);
  return length === undefined ? rest : rest.slice(0, length);
}

const MODIFIERS = {
  r: (v) => v.replace(/\.[^./]*$/, ''), h: (v) => v.replace(/\/?[^/]*$/, '') || '.', t: (v) => v.slice(v.lastIndexOf('/') + 1), e: (v) => /\.([^./]*)$/.exec(v)?.[1] ?? '', l: (v) => v.toLowerCase(), u: (v) => v.toUpperCase(),
};

/** The value after the operator, null when it cannot be told. */
function resultOf(value, op, values) {
  if (/^(?::[rhtelu])+$/.test(op)) return op.slice(1).split(':').reduce((v, m) => MODIFIERS[m](v), value);
  if (op[0] === '%' || op[0] === '#') {
    const longest = op[1] === op[0];
    return trimmed(value, { end: op[0] === '%', longest, pattern: op.slice(longest ? 2 : 1) }, values);
  }
  if (op[0] === '/') return replaced(value, op, values);
  if (op[0] === ':') return sliced(value, op);
  if (/^,,?$/.test(op)) return value.toLowerCase();
  return /^\^\^?$/.test(op) ? value.toUpperCase() : null;
}

/** Everything one cut can leave, given what its variable can hold. `fill` puts known values in a text. */
function resultsOf({ flags, op, held }, values, fill) {
  const operators = op.includes('$') ? [op, ...fill(op, values)] : [op];
  return held.flatMap((v) => [v, ...fill(v, values)]).flatMap((v) => operators.flatMap((o) => {
    const left = flags || v.length > MAX_CHARS ? null : resultOf(v, o, values);
    return left === null ? notWorkedOut(v) : [left];
  }));
}

/**
 * The words that `word` can be with its cuts worked out, [] when it has none on a name in `values`.
 * @param {(text: string, values: Map) => string[]} [fill] the other names of a text, with known values in place
 */
export function withCuts(word, values, fill = () => []) {
  if (!word.includes('$') || word.length > MAX_CHARS || !values.size) return [];
  const inner = new Map(); // `${${X%.b}%.a}`: what the inner cut left, by a name of its own
  let open = [word];
  const done = new Set();
  for (let round = 0; round < MAX_ROUNDS && open.length; round += 1) {
    const next = [];
    for (const text of open) {
      step(text.length);
      const m = [...text.matchAll(CUT)].find((x) => inner.has(x[2]) || values.has(x[2] ?? x[4]));
      if (!m) { if (text !== word) done.add(text); continue; }
      const name = m[2] ?? m[4];
      const results = [...new Set(resultsOf({ flags: m[1], op: m[3] ?? m[5], held: inner.get(name) ?? values.get(name) }, values, fill))].slice(0, MAX_WORDS);
      const [before, after] = [text.slice(0, m.index), text.slice(m.index + m[0].length)];
      if (before.endsWith('${')) {
        const own = `cut_${inner.size}_`;
        inner.set(own, results);
        next.push(`${before}${own}${after}`);
      } else next.push(...results.map((r) => before + r + after).filter((t) => t.length <= MAX_CHARS));
    }
    open = [...new Set(next)].slice(0, MAX_WORDS);
  }
  for (const text of open) done.add(text);
  return [...done].filter(Boolean);
}

/** Does the word cut a variable of which the command does not say what it holds? */
export const cutsUnknown = (word, values) => word.includes('$') && word.length <= MAX_CHARS && [...word.matchAll(CUT)].some((m) => !values.has(m[2] ?? m[4]));
