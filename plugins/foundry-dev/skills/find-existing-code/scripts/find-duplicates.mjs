#!/usr/bin/env node
// Foundry: code that was copied, also when its names or values were changed.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage:
//   node find-duplicates.mjs [--root .] [--min-tokens 80] [--exclude legacy] [--json]
//
// Two stretches match when their symbols and keywords are the same and their names correspond one to
// one: `total + tax` matches `sum + vat`, and does not match `total + total`. Comments, blank lines and
// imports do not count. A list of plain values is not reported: see MIN_KINDS.
//
// Exit codes: 0 no copies, 1 copies found, 2 none found but some source code could not be read.
import { existsSync } from 'node:fs';
import process from 'node:process';
import { tokenise } from './lexer.mjs';
import { describeSources, isMain, isTest, parseOptions, readSources } from './sources.mjs';

export const MIN_TOKENS = 80;
/** A stretch needs this many different symbols and keywords, or it is a table of data and not logic. */
const MIN_KINDS = 10;
const IMPORT = /^\s*(import\b|from\s+\S+\s+import\b|using\s+[\w.]+\s*;|use\s+[\w\\:]+|package\b|export\s+(\*|\{[^}]*\})\s+from\b|(const|let|var)\s+[^=]+=\s*require\()/;

/** The code tokens of a file without comments and imports. */
function codeTokens({ file, lang, text }) {
  if (lang === 'css') return []; // equal declarations are normal in CSS; design-tokens looks after values
  const lines = text.split('\n');
  let inImport = 0; // a bracketed import that spans lines
  const skip = new Set();
  lines.forEach((l, i) => {
    if (inImport || IMPORT.test(l)) {
      skip.add(i + 1);
      inImport += (l.match(/[({]/g) ?? []).length - (l.match(/[)}]/g) ?? []).length;
      if (inImport < 0) inImport = 0;
    }
  });
  return tokenise(text, lang).filter((t) => t.kind !== 'comment' && !skip.has(t.line)).map((t) => ({ ...t, file, lang }));
}

/** One text for a window: names become "how far back this name was last seen", values become their kind. */
function shape(tokens, from, size) {
  const seen = new Map(); const parts = [tokens[from].lang]; const kinds = new Set();
  for (let i = 0; i < size; i += 1) {
    const t = tokens[from + i];
    if (t.kind === 'name') { parts.push(seen.has(t.text) ? `~${i - seen.get(t.text)}` : '~'); seen.set(t.text, i); }
    else if (t.kind === 'string' || t.kind === 'number') parts.push(t.kind);
    else { parts.push(t.text); kinds.add(t.text); }
  }
  return kinds.size >= MIN_KINDS ? parts.join(' ') : null;
}

/** [{ kind: exact | changed, tokens, lines, tests, places: [{ file, from, to }] }], the most repeated code first and test code last. */
export function findDuplicates(files, { minTokens = MIN_TOKENS } = {}) {
  const all = files.flatMap(codeTokens);
  const windows = new Map();
  for (let i = 0; i + minTokens <= all.length; i += 1) {
    if (all[i].file !== all[i + minTokens - 1].file) continue;
    const s = shape(all, i, minTokens);
    if (s) { const at = windows.get(s); if (at) at.push(i); else windows.set(s, [i]); }
  }
  // Each window is linked to its next copy; links that move together are one longer copy.
  const links = [];
  for (const at of windows.values()) for (let k = 1; k < at.length; k += 1) if (at[k] - at[k - 1] >= minTokens) links.push([at[k - 1], at[k]]);
  links.sort((a, b) => (a[1] - a[0]) - (b[1] - b[0]) || a[0] - b[0]);
  const runs = [];
  for (const [p, q] of links) {
    const last = runs.at(-1);
    if (last && q - p === last.q - last.p && p === last.p + last.n && all[p].file === all[last.p].file && all[q].file === all[last.q].file && last.p + last.n + minTokens <= last.q) last.n += 1;
    else runs.push({ p, q, n: 1 });
  }
  return group(runs.map((r) => ({ a: r.p, b: r.q, size: r.n + minTokens - 1 })), all);
}

/** Copies of the same stretch become one finding with all its places. */
function group(pairs, all) {
  const groups = [];
  const near = (x, y) => Math.min(x.from + x.size, y.from + y.size) - Math.max(x.from, y.from) >= 0.8 * Math.max(x.size, y.size);
  for (const { a, b, size } of [...pairs].sort((x, y) => y.size - x.size || x.a - y.a)) {
    const spans = [{ from: a, size }, { from: b, size }];
    const g = groups.find((x) => x.some((s) => spans.some((t) => near(s, t))));
    if (!g) groups.push(spans);
    else for (const s of spans) if (!g.some((t) => near(s, t) || (t.from <= s.from && t.from + t.size >= s.from + s.size))) g.push(s);
  }
  const text = (s) => all.slice(s.from, s.from + s.size).map((t) => t.text).join(' ');
  return groups.map((g) => {
    const places = g.map((s) => ({ file: all[s.from].file, from: all[s.from].line, to: all[s.from + s.size - 1].line })).sort((x, y) => x.file.localeCompare(y.file) || x.from - y.from);
    return { kind: g.every((s) => text(s) === text(g[0])) ? 'exact' : 'changed', tokens: g[0].size, lines: Math.max(...places.map((p) => p.to - p.from + 1)), tests: places.every((p) => isTest(p.file)), places };
  }).filter((g) => g.places.length > 1).sort((x, y) => x.tests - y.tests || y.tokens * y.places.length - x.tokens * x.places.length);
}

export function main(argv, out = console.log, err = console.error) {
  let o;
  try { o = parseOptions(argv, { values: { root: '.', 'min-tokens': MIN_TOKENS, top: 20 }, lists: ['exclude'], flags: ['json'] }); } catch (e) { err(e.message); return 2; }
  if (!Number.isInteger(o['min-tokens']) || o['min-tokens'] < 20) { err('--min-tokens must be a whole number of 20 or more: below that, ordinary code matches by chance'); return 2; }
  if (o.rest.length || !existsSync(o.root)) { err(o.rest.length ? `unexpected "${o.rest[0]}"; use --root for the folder` : `${o.root} does not exist`); return 2; }
  const sources = readSources(o.root, { exclude: o.exclude });
  const found = findDuplicates(sources.files, { minTokens: o['min-tokens'] });
  if (o.json) out(JSON.stringify({ duplicates: found, searched: sources.files.length, leftOut: sources.left, notSearched: sources.unread }, null, 2));
  else {
    out(found.length ? `${found.length} stretches of code exist more than once (${o['min-tokens']} tokens or longer); ${found.filter((g) => g.tests).length} of them only in tests, listed last.` : `No copies of ${o['min-tokens']} tokens or longer.`);
    for (const g of found.slice(0, o.top)) out(`  ${g.places.length} places, ${g.lines} lines, ${g.kind === 'exact' ? 'the same' : 'the same with other names or values'}\n${g.places.map((p) => `      ${p.file}:${p.from}-${p.to}`).join('\n')}`);
    if (found.length > o.top) out(`  and ${found.length - o.top} more (--top)`);
    for (const l of describeSources(sources)) out(l);
  }
  return found.length ? 1 : Object.keys(sources.unread).length || !sources.files.length ? 2 : 0;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
