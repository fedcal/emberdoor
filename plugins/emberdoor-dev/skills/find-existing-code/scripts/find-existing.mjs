#!/usr/bin/env node
// Emberdoor: is there something in this repository that already does this?
// Apache-2.0. Node >= 22, standard library only.
//
// Usage:
//   node find-existing.mjs "format a date for display" [--root .]
//   node find-existing.mjs "formatDate(value: Date): string" --shared src/shared --exclude legacy --top 5
//
// It reads the files each time, so its answer is never out of date. It compares words: the names,
// comments, parameters and bodies of what is defined. A match is a place to read, not a proof.
// It is no parser. Where the words stand in code whose form it does not recognise, it says NOT READ
// with the place: that is not "nothing found".
//
// Exit codes: 0 everything was searched, 2 some code was not read or the request is unusable. It judges nothing, so never 1.
import process from 'node:process';
import { startedDirectly } from '../../../lib/entry.mjs';
import { printJson, visibleLine } from '../../../lib/printable.mjs';
import { definitions, leftovers } from './definitions.mjs';
import { tokenise } from './lexer.mjs';
import { describeSources, exitWith, isBlind, isTest, parseOptions, pathMatcher, readSources, rootProblem } from './sources.mjs';

const FILLER = new Set('a an the of to for in on with and or from by as is it its that this one any some new given into value string number boolean void int float const let function def func return returns when which'.split(' '));
/** Words that programmers use for the same thing. Short on purpose: each line widens the answer. */
const SAME = [
  'format render pretty display print stringify humanise humanize', 'date day calendar datetime strftime', 'time clock hour duration', 'money price amount currency cents',
  'fetch get load read retrieve request', 'save store write persist put', 'remove delete drop clear', 'create make build new add', 'check validate verify assert valid', 'parse decode deserialise deserialize read',
  'button btn', 'dialog modal popup overlay', 'error failure exception', 'email mail', 'user account member person', 'list table grid', 'colour color', 'spacing space gap padding margin', 'slug slugify kebab', 'debounce throttle', 'retry attempt backoff', 'copy clone duplicate', 'merge combine join concat', 'sum total', 'truncate shorten ellipsis clip', 'random uuid id nanoid',
].map((l) => l.split(' '));
const WEIGHT = { name: 8, comment: 3, parameters: 2, body: 1 };
const SYNONYM = 0.7;
/** A definition is listed when it covers this share of the weight of the request. Tuned by hand on this repository. */
const MIN_SHARE = 0.3;
const PLACES_SHOWN = 10;
/** How many words of the request may be written as one. */
const LONGEST_JOIN = 4;
/** `Date`, `JSON`, `clearInterval`: names that JavaScript brings, so nobody here defines them. */
const BUILT_IN = new Set(Object.getOwnPropertyNames(globalThis));

/** `formatterFor` -> [format, formatter], [for, for]: each word of a text with its ending dropped, and as written. */
function wordPairs(text) {
  return (String(text).replace(/(\p{Ll}|\d)(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2').toLowerCase().match(/\p{L}+/gu) ?? []).map((w) => [stem(w), w]);
}
function stem(w) {
  const s = w.length > 5 ? w.replace(/(tt)(er|ing|ed)$/, 't').replace(/(ation|ator)$/, 'ate').replace(/(ing|ers?|ed)$/, '') : w;
  return s.length > 3 ? s.replace(/([^s])s$/, '$1') : s;
}
const GROUPS = SAME.map((g) => new Set(g.map(stem)));
const synonyms = (w) => new Set(GROUPS.filter((g) => g.has(w)).flatMap((g) => [...g]));

/**
 * The words of the request that carry meaning: [{ stem, word, same, joined }]. `joined` are the forms in which the
 * word may stand written as one with its neighbours: "format date" is also `formatdate`.
 */
export function queryWords(query) {
  const written = wordPairs(query);
  const all = new Map(written.filter(([s, w]) => w.length > 1 && !FILLER.has(w) && !FILLER.has(s)));
  const joined = new Map([...all.keys()].map((s) => [s, new Set()]));
  for (let from = 0; from < written.length; from += 1) {
    for (let to = from + 2; to <= Math.min(written.length, from + LONGEST_JOIN); to += 1) {
      const run = written.slice(from, to);
      for (const [s] of run) joined.get(s)?.add(stem(run.map(([, w]) => w).join('')));
    }
  }
  return [...all].map(([s, word]) => ({ stem: s, word, same: synonyms(s), joined: joined.get(s) }));
}

/** The words of a name, and the whole name as one word: "datepicker" also finds `DatePicker`. */
function nameWords(name) {
  const pairs = wordPairs(name); const whole = pairs.map(([, w]) => w).join('');
  return new Map(pairs.length > 1 ? [...pairs, [stem(whole), whole]] : pairs);
}
/** The key under which a set or map of stems holds a word of the request, or undefined. */
const keyOf = (stems, q) => (stems.has(q.stem) ? q.stem : [...q.joined].find((j) => stems.has(j)));

/** For each word of the request, the best place it was found in, or null. */
function hits(def, query) {
  const places = [['name', nameWords(def.name)], ...Object.entries({ comment: def.doc, parameters: def.params, body: def.body }).map(([k, t]) => [k, new Map(wordPairs(t))])];
  return query.map((q) => {
    let best = null;
    for (const [place, set] of places) {
      const own = keyOf(set, q);
      const other = own ? null : [...set.keys()].find((w) => q.same.has(w));
      if (!own && !other) continue;
      const score = WEIGHT[place] * (other ? SYNONYM : 1);
      if (!best || score > best.score) best = { score, why: other ? `"${set.get(other)}" in its ${place} (for "${q.word}")` : `"${set.get(own)}" in its ${place}` };
    }
    return best;
  });
}

const sum = (list) => list.reduce((a, b) => a + b, 0);

/**
 * Places where the words of the request stand in code that belongs to no recognised definition. A name that
 * is defined somewhere in the repository is a use of it, and is not listed.
 */
function unrecognised(read, asked, rarity, definitionCount) {
  const defined = new Set(read.flatMap((f) => f.defs.map((d) => d.name)));
  const weight = rarity.map((r) => r || Math.log(2 + definitionCount));
  const seen = new Set();
  const isUse = (f, l) => defined.has(l.name) || (f.lang === 'js' && BUILT_IN.has(l.name));
  return read.flatMap((f) => leftovers(f, f.tokens, f.defs).filter((l) => !isUse(f, l)).map((l) => {
    const words = nameWords(l.name);
    const covers = asked.map((q) => Boolean(keyOf(words, q)) || [...q.same].some((w) => words.has(w)));
    return { file: f.file, line: l.line, name: l.name, share: sum(weight.filter((_, i) => covers[i])) / sum(weight), covers };
  })).filter((l) => {
    const key = `${l.file}:${l.name}`;
    if (l.share < MIN_SHARE || seen.has(key)) return false;
    seen.add(key); return true;
  }).sort((a, b) => isTest(a.file) - isTest(b.file) || b.share - a.share || a.file.localeCompare(b.file) || a.line - b.line);
}

/** The first place where a word stands anywhere: an import, a comment, a string. Null when it is in no file. */
function firstMention(read, wanted) {
  for (const f of read) {
    const t = f.tokens.find((x) => /\p{L}/u.test(x.text) && keyOf(x.kind === 'name' ? nameWords(x.text) : new Map(wordPairs(x.text)), wanted));
    if (t) return { file: f.file, line: t.line };
  }
  return null;
}

const PARSED = new WeakMap();
/** A file with its tokens and definitions, worked out once however many searches run on it. */
function parsed(f) {
  if (!PARSED.has(f)) { const tokens = tokenise(f.text, f.lang); PARSED.set(f, { ...f, tokens, defs: definitions(f, tokens) }); }
  return PARSED.get(f);
}

/**
 * Candidates, best first. A rare word counts more than a common one: "frontmatter" says more than "read".
 * A definition is listed when what it matches is at least MIN_SHARE of that weight. A word that no
 * definition uses is reported and does not count against anybody.
 */
export function search(sources, text, { shared = [], top = 10 } = {}) {
  const asked = queryWords(text);
  const inShared = shared.map(pathMatcher);
  const read = sources.files.map(parsed);
  const all = read.flatMap((f) => f.defs.map((d) => ({ d, f, h: hits(d, asked) })));
  const rarity = asked.map((_, i) => { const n = all.filter((x) => x.h[i]).length; return n ? Math.log(1 + all.length / n) : 0; });
  const total = sum(rarity);
  const found = all.map((x) => {
    const covered = sum(x.h.map((h, i) => (h ? rarity[i] : 0)));
    const share = total ? covered / total : 0;
    if (!covered || share < MIN_SHARE) return null;
    const isShared = inShared.some((t) => t(x.f.file));
    const score = sum(x.h.map((h, i) => (h ? h.score * rarity[i] : 0))) * (isShared ? 1.25 : 1) * (isTest(x.f.file) ? 0.5 : 1);
    return { name: x.d.name, file: x.f.file, line: x.d.line, params: x.d.params, shared: isShared, test: isTest(x.f.file), score, why: x.h.filter(Boolean).map((h) => h.why) };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.file.localeCompare(b.file) || a.line - b.line);
  const notRead = unrecognised(read, asked, rarity, all.length);
  const undefinedWords = asked.filter((_, i) => !rarity[i] && !notRead.some((l) => l.covers[i])).map((q) => ({ word: q.word, at: firstMention(read, q) }));
  return {
    query: asked.map((q) => q.word), total: found.length, definitions: all.length,
    unknown: undefinedWords.filter((w) => !w.at).map((w) => w.word), mentioned: undefinedWords.filter((w) => w.at),
    notRead: notRead.map(({ file, line, name }) => ({ file, line, name })),
    candidates: found.slice(0, top).map((c) => ({ ...c, ...countUses(read, c) })),
  };
}

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Places where the name appears, other than where it is defined. By name: two things with one name are counted together. */
function countUses(read, { name, file }) {
  const names = /^[{[]/.test(name) ? name.match(/[\w$]+/g) ?? [] : [name.replace(/^[.#]/, '')];
  const inText = names.filter((n) => n.includes('-')).map((n) => new RegExp(`(?<![\\w-])${escaped(n)}(?![\\w-])`, 'g'));
  const asToken = new Set(names.filter((n) => !n.includes('-')));
  let uses = 0; const files = new Set();
  for (const f of read) {
    const n = sum(inText.map((re) => (f.text.match(re) ?? []).length)) + (asToken.size ? f.tokens.filter((t) => t.kind === 'name' && asToken.has(t.text)).length : 0);
    const own = f.file === file ? names.length : 0;
    if (n - own > 0) { uses += n - own; files.add(f.file); }
  }
  return { uses, usedIn: files.size };
}

/** The answer as lines of text. "Nothing found" is said only when everything was read and no file has the words. */
function describe(r, sources, blind) {
  const asked = visibleLine(r.query.join(', '));
  const none = blind ? 'No match in the part that was read, for' : r.mentioned.length ? 'No definition recognised for' : 'Nothing found for';
  const lines = [r.candidates.length ? `${r.total} possible matches for: ${asked}` : `${none}: ${asked}`];
  for (const c of r.candidates) lines.push(`  ${visibleLine(c.file)}:${c.line}  ${visibleLine(`${c.name}${c.params ? `(${c.params.slice(0, 80)})` : ''}`)}${c.shared ? '  [shared]' : ''}${c.test ? '  [test]' : ''}\n      its name appears ${c.uses} more times, in ${c.usedIn} files; ${visibleLine(c.why.join('; '))}`);
  if (r.total > r.candidates.length) lines.push(`  and ${r.total - r.candidates.length} weaker ones (--top)`);
  if (r.candidates.length) lines.push('Reuse before writing: call it, extend it, or extract the part that both need, in the same task when it is in its scope.');
  if (r.notRead.length) {
    lines.push(`NOT READ: these words also stand in code whose form was not recognised. Open it (${r.notRead.length}):`);
    for (const p of r.notRead.slice(0, PLACES_SHOWN)) lines.push(visibleLine(`  ${p.file}:${p.line}  ${p.name}`));
    if (r.notRead.length > PLACES_SHOWN) lines.push(`  and ${r.notRead.length - PLACES_SHOWN} more (--json lists all)`);
  }
  for (const { word, at } of r.mentioned) lines.push(visibleLine(`"${word}" is in ${at.file}:${at.line}, but no definition with it was recognised.`));
  if (r.unknown.length) lines.push(`${blind ? 'No code that was read uses' : 'No code here uses'}: ${visibleLine(r.unknown.join(', '))}. Try another word for it.`);
  return [...lines, ...describeSources(sources).map((l) => visibleLine(l)), `Looked at ${r.definitions} functions, types, named values and design tokens.`];
}

export function main(argv, out = console.log, err = console.error) {
  let o;
  try { o = parseOptions(argv, { values: { root: '.', top: 10 }, lists: ['shared', 'exclude'], flags: ['json'] }); } catch (e) { err(visibleLine(e.message)); return 2; }
  const text = o.rest.join(' ');
  if (!queryWords(text).length) { err('Say what the code should do, or give its signature: node find-existing.mjs "format a date"'); return 2; }
  if (!Number.isInteger(o.top) || o.top < 1) { err('--top must be a whole number of 1 or more'); return 2; }
  const problem = rootProblem(o.root);
  if (problem) { err(visibleLine(problem)); return 2; }
  const sources = readSources(o.root, { exclude: o.exclude, inventory: true });
  const r = search(sources, text, o);
  const blind = isBlind(sources) || r.notRead.length > 0;
  if (o.json) out(printJson({ ...r, searched: sources.files.length, leftOut: sources.left, notSearched: sources.unread, inventory: sources.inventory ?? null }));
  else for (const l of describe(r, sources, blind)) out(l);
  return blind ? 2 : 0;
}

if (startedDirectly(import.meta.url)) exitWith(main);
