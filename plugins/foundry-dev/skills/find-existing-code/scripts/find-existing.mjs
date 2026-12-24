#!/usr/bin/env node
// Foundry: is there something in this repository that already does this?
// Apache-2.0. Node >= 22, standard library only.
//
// Usage:
//   node find-existing.mjs "format a date for display" [--root .]
//   node find-existing.mjs "formatDate(value: Date): string" --shared src/shared --exclude legacy --top 5
//
// It reads the files each time, so its answer is never out of date. It compares words: the names,
// comments, parameters and bodies of what is defined. A match is a place to read, not a proof.
//
// Exit codes: 0 everything was searched, 1 the request is unusable, 2 some source code could not be read.
import { existsSync } from 'node:fs';
import process from 'node:process';
import { definitions, tokenise } from './lexer.mjs';
import { describeSources, isMain, isTest, parseOptions, pathMatcher, readSources } from './sources.mjs';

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

/** The words of the request that carry meaning: [{ stem, word, same }]. */
export function queryWords(query) {
  const all = new Map(wordPairs(query).filter(([s, w]) => w.length > 1 && !FILLER.has(w) && !FILLER.has(s)));
  return [...all].map(([s, word]) => ({ stem: s, word, same: synonyms(s) }));
}

/** For each word of the request, the best place it was found in, or null. */
function hits(def, query) {
  const places = Object.entries({ name: def.name, comment: def.doc, parameters: def.params, body: def.body }).map(([k, t]) => [k, new Map(wordPairs(t))]);
  return query.map((q) => {
    let best = null;
    for (const [place, set] of places) {
      const other = set.has(q.stem) ? null : [...set.keys()].find((w) => q.same.has(w));
      if (!set.has(q.stem) && !other) continue;
      const score = WEIGHT[place] * (other ? SYNONYM : 1);
      if (!best || score > best.score) best = { score, why: other ? `"${set.get(other)}" in its ${place} (for "${q.word}")` : `"${set.get(q.stem)}" in its ${place}` };
    }
    return best;
  });
}

/**
 * Candidates, best first. A rare word counts more than a common one: "frontmatter" says more than "read".
 * A definition is listed when what it matches is at least MIN_SHARE of that weight. A word that no code uses
 * is reported and does not count against anybody.
 */
export function search(sources, text, { shared = [], top = 10 } = {}) {
  const asked = queryWords(text);
  const inShared = shared.map(pathMatcher);
  const read = sources.files.map((f) => { const tokens = tokenise(f.text, f.lang); return { ...f, tokens, defs: definitions(f, tokens) }; });
  const all = read.flatMap((f) => f.defs.map((d) => ({ d, f, h: hits(d, asked) })));
  const rarity = asked.map((_, i) => { const n = all.filter((x) => x.h[i]).length; return n ? Math.log(1 + all.length / n) : 0; });
  const total = rarity.reduce((a, b) => a + b, 0);
  const found = all.map((x) => {
    const covered = x.h.reduce((n, h, i) => n + (h ? rarity[i] : 0), 0);
    const share = total ? covered / total : 0;
    if (!covered || share < MIN_SHARE) return null;
    const isShared = inShared.some((t) => t(x.f.file));
    const score = x.h.reduce((n, h, i) => n + (h ? h.score * rarity[i] : 0), 0) * (isShared ? 1.25 : 1) * (isTest(x.f.file) ? 0.5 : 1);
    return { name: x.d.name, file: x.f.file, line: x.d.line, params: x.d.params, shared: isShared, test: isTest(x.f.file), score, why: x.h.filter(Boolean).map((h) => h.why) };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.file.localeCompare(b.file) || a.line - b.line);
  return {
    query: asked.map((q) => q.word), unknown: asked.filter((_, i) => !rarity[i]).map((q) => q.word), total: found.length, definitions: all.length,
    candidates: found.slice(0, top).map((c) => ({ ...c, ...countUses(read, c) })),
  };
}

/** Places where the name appears, other than where it is defined. By name: two things with one name are counted together. */
function countUses(read, { name, file }) {
  let uses = 0; const files = new Set();
  for (const f of read) {
    const n = name.startsWith('--') ? (f.text.match(new RegExp(`${name}(?![\\w-])`, 'g')) ?? []).length
      : f.tokens.filter((t) => t.kind === 'name' && t.text === name).length;
    const own = f.file === file ? 1 : 0;
    if (n - own > 0) { uses += n - own; files.add(f.file); }
  }
  return { uses, usedIn: files.size };
}

export function main(argv, out = console.log, err = console.error) {
  let o;
  try { o = parseOptions(argv, { values: { root: '.', top: 10 }, lists: ['shared', 'exclude'], flags: ['json'] }); } catch (e) { err(e.message); return 1; }
  const text = o.rest.join(' ');
  if (!queryWords(text).length) { err('Say what the code should do, or give its signature: node find-existing.mjs "format a date"'); return 1; }
  if (!Number.isInteger(o.top) || o.top < 1) { err('--top must be a whole number of 1 or more'); return 1; }
  if (!existsSync(o.root)) { err(`${o.root} does not exist`); return 2; }
  const sources = readSources(o.root, { exclude: o.exclude });
  const r = search(sources, text, o);
  const blind = Object.keys(sources.unread).length > 0 || !sources.files.length;
  if (o.json) out(JSON.stringify({ ...r, searched: sources.files.length, leftOut: sources.left, notSearched: sources.unread }, null, 2));
  else {
    out(r.candidates.length ? `${r.total} possible matches for: ${r.query.join(', ')}` : `Nothing found for: ${r.query.join(', ')}`);
    for (const c of r.candidates) out(`  ${c.file}:${c.line}  ${c.name}${c.params ? `(${c.params.slice(0, 80)})` : ''}${c.shared ? '  [shared]' : ''}${c.test ? '  [test]' : ''}\n      its name appears ${c.uses} more times, in ${c.usedIn} files; ${c.why.join('; ')}`);
    if (r.total > r.candidates.length) out(`  and ${r.total - r.candidates.length} weaker ones (--top)`);
    if (r.unknown.length) out(`No code here uses: ${r.unknown.join(', ')}. Try another word for it.`);
    for (const l of describeSources(sources)) out(l);
    out(`Looked at ${r.definitions} functions, types and design tokens.`);
  }
  return blind ? 2 : 0;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
