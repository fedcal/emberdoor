/**
 * The values a command gives to its own variables, and a word with those values in place of `$X`.
 *
 * A file name can be put together from a variable and the text beside it. When the command itself says
 * what the variable holds, the rules about written files judge the finished name too. All the values of
 * a name count, wherever they are given: a loop or a function can run in another order than it is
 * written. Read as values: `X=v`, also after `export`, `local`, `readonly` and their kin, `X+=v`,
 * `X=(a b)`, the words of `for X in a b`, and `$X = v` in PowerShell. A value that comes from a command
 * is not known, and the word stays as it is typed. The text inside `${X:-v}`, `${X:=v}` and `${X:+v}` is
 * one more value; `${X:=v}` also gives it to the name. A value cut or changed, as in `${X%.bak}`, is worked
 * out by lib/shell-cuts.mjs.
 *
 * A caller adds what it learns here to what it reads as typed, so this can only find more. At most
 * MAX_VALUES values per name and MAX_FILLED names per word; linear in the command's length.
 * Node standard library only; reads nothing from disk.
 */
import { step } from './judge-budget.mjs';
import { cutsUnknown, sameWork, withCuts } from './shell-cuts.mjs';

const ASSIGNED = /^\$?([A-Za-z_]\w*)(\+?)=(.*)$/s;
const NAME = /^\$?([A-Za-z_]\w*)$/;
const REFERENCE = /\$(?:\{([A-Za-z_]\w*)(?:\[[^\]]*\])?\}|([A-Za-z_]\w*))/g;
/** A command's output or a list: not one known text. `￾` is the tokenizer's mark for `$(`. */
const NOT_KNOWN = /[`{￾]|\$[({]?$/;
/** `${X:-v}`: the text the shell can put there. `v` may hold a plain `$Y` or `${Y}`. */
const DEFAULT = /\$\{(?:\w+|[@*#?$!-])(?:\[[^\][\s]{0,64}\])?:?[-=+]((?:[^{}]|\$\{\w+\})*)\}/g;
const GIVEN = /\$\{([A-Za-z_]\w*):?=([^{}]*)\}/g;
const MAX_VALUES = 8;
const MAX_FILLED = 16;
const MAX_ROUNDS = 6;
const MAX_CHARS = 1024;

const references = (text) => [...text.matchAll(REFERENCE)].map((m) => ({ at: m.index, end: m.index + m[0].length, name: m[1] ?? m[2] }));
/** The word with the text inside its expansions in their place, null when there is none. */
function withDefaults(word) {
  if (!word.includes('${') || word.length > MAX_CHARS) return null;
  let text = word;
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    step(text.length);
    const next = text.replace(DEFAULT, (_, value) => value);
    if (next === text) break;
    text = next;
  }
  return text === word ? null : text;
}
const put = (text, { at, end }, value) => text.slice(0, at) + value + text.slice(end);

/**
 * For a map of values, the same map with the texts of `${X:-v}` among them, and with what cuts leave as well.
 * Each apart: a name keeps MAX_VALUES values, so in one map the results of cuts push a default out.
 */
const withDefaultsOf = new WeakMap();
const withCutsOf = new WeakMap();

/** @returns {Map<string, string[]>} from the segments and `meta` of tokenize(). `from`: the values of the text that holds this one. */
export function valuesOf(segments, meta, from = new Map()) {
  const values = collect(segments, meta, from);
  withDefaultsOf.set(values, collect(segments, meta, from, { defaults: true }));
  withCutsOf.set(values, collect(segments, meta, from, { defaults: true, cuts: true }));
  return values;
}

function collect(segments, meta, from, { defaults = false, cuts = false } = {}) {
  const values = sameWork(new Map(), from);
  let changes = 0;
  const cut = new Map(); // `name` and `value` of each cut, and the count of changes it was worked out at
  const workOut = (name, value) => {
    const key = `${name} ${value}`;
    if (cut.get(key)?.at === changes) return; // no value has changed since
    cut.set(key, { name, value, at: changes });
    for (const left of withCuts(value, values, fillIn)) add(name, left);
  };
  const add = (name, value) => {
    const inside = defaults ? withDefaults(value) : null;
    if (inside !== null) add(name, inside);
    if (cuts && value.includes('$') && cutsUnknown(value, NONE)) workOut(name, value);
    if (value === '' || value.length > MAX_CHARS || NOT_KNOWN.test(value.replace(REFERENCE, ''))) return;
    step(value.length);
    const before = values.get(name) ?? [];
    const own = references(value).find((r) => r.name === name);
    const known = own ? before.map((v) => put(value, own, v)) : [value];
    const after = [...new Set([...before, ...known])].slice(-MAX_VALUES);
    if (after.length !== before.length || after.some((v, i) => v !== before[i])) changes += 1;
    values.set(name, after);
  };
  segments.forEach((ws, i) => {
    step(ws.length);
    ws.forEach((word, k) => {
      if (defaults && word.includes('=') && word.length <= MAX_CHARS) for (const g of word.matchAll(GIVEN)) add(g[1], g[2]);
      const m = word.length <= MAX_CHARS * 2 && ASSIGNED.exec(word);
      if (m && m[2]) for (const v of values.get(m[1]) ?? []) add(m[1], v + m[3]);
      else if (m) add(m[1], m[3]);
      if (word === 'for' && ws[k + 2] === 'in' && NAME.test(ws[k + 1])) for (const v of ws.slice(k + 3, k + 3 + MAX_VALUES)) add(ws[k + 1], v);
    });
    const list = /^([A-Za-z_]\w*)=$/.exec(ws[ws.length - 1]);
    if (list && meta[i].end === '(') for (const v of (segments[i + 1] ?? []).slice(0, MAX_VALUES)) add(list[1], v);
    if (ws[0].startsWith('$') && NAME.test(ws[0]) && ws[1] === '=' && ws[2] !== undefined) add(ws[0].slice(1), ws[2]);
  });
  // Again at the end: a function can be written before the value it cuts.
  step(cut.size);
  for (const { name, value } of [...cut.values()]) workOut(name, value);
  return values;
}

/** Both maps in one. */
const joined = (a, b) => step(MAX_VALUES * (a.size + b.size)) ?? new Map([...new Set([...a.keys(), ...b.keys()])].map((k) => [k, [...new Set([...(a.get(k) ?? []), ...(b.get(k) ?? [])])].slice(-MAX_VALUES)]));
export function withValues(a, b) {
  const values = sameWork(joined(a, b), a);
  for (const more of [withDefaultsOf, withCutsOf]) more.set(values, sameWork(joined(more.get(a) ?? a, more.get(b) ?? b), a));
  return values;
}

/** `work`, done once for each value it is given. The key is the value itself: two spellings of a name are two keys. */
export function once(work) {
  const results = new Map();
  return (key) => {
    if (!results.has(key)) results.set(key, work(key));
    return results.get(key);
  };
}

const NONE = new Map();
const filled = new WeakMap();

/** What `word` can be with the known values in place: [] when it holds none of them. One word is worked out once. */
export function filledIn(word, values) {
  if (!filled.has(values)) filled.set(values, new Map());
  const known = filled.get(values);
  if (!known.has(word)) known.set(word, [...new Set([...fillIn(word, values), ...fromDefaults(word, withDefaultsOf.get(values) ?? values), ...fromCuts(word, withCutsOf.get(values) ?? values)])]);
  return known.get(word);
}

const fromCuts = (word, values) => [...fromDefaults(word, values), ...withCuts(word, values, fillIn).flatMap((left) => [left, ...fromDefaults(left, values)])];

/** The names that `word` can be only because a cut was worked out. */
export function onlyByCuts(word, values) {
  if (!cutsUnknown(word, NONE)) return [];
  const others = new Set([...fillIn(word, values), ...[withDefaultsOf, withCutsOf].flatMap((more) => fromDefaults(word, more.get(values) ?? values))]);
  return filledIn(word, values).filter((name) => !others.has(name));
}

/** The word with its cuts worked out, [] when it has none. */
export const leftByCuts = (word, values) => withCuts(word, withCutsOf.get(values) ?? values, fillIn);

/** Does the word cut a value of which the command does not say what it is? */
export const cutsUnknownValue = (word, values) => cutsUnknown(word, withCutsOf.get(values) ?? values);

/** `${X:-v}` is `v`, or what `X` holds. */
function fromDefaults(word, values) {
  const inside = withDefaults(word);
  if (inside === null) return fillIn(word, values);
  const named = word.replace(DEFAULT, (all) => `${/^\$\{\w*/.exec(all)[0]}}`);
  return [inside, ...fillIn(inside, values), ...fillIn(named, values)].filter(Boolean);
}

function fillIn(word, values) {
  if (!values.size || !word.includes('$') || word.length > MAX_CHARS) return [];
  const knownIn = (text) => references(text).find((r) => values.has(r.name));
  let open = [word];
  const done = new Set();
  for (let round = 0; round < MAX_ROUNDS && open.length; round += 1) {
    const next = [];
    for (const text of open) {
      step(text.length * MAX_VALUES);
      const ref = knownIn(text);
      if (!ref) { if (text !== word) done.add(text); continue; }
      next.push(...values.get(ref.name).map((v) => put(text, ref, v)).filter((t) => t.length <= MAX_CHARS));
    }
    open = [...new Set(next)].slice(-MAX_FILLED);
  }
  for (const text of open) if (!knownIn(text)) done.add(text);
  // `$A/$1`: nothing in it is known yet, so it says no more than the word as typed.
  return [...done].filter((t) => /[^/]/.test(t.replace(/\$(?:\{[^}]*\}|\w+|[@*#?$!-])/g, ''))).slice(-MAX_FILLED);
}
