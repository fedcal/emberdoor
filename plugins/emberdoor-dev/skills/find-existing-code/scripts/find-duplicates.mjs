#!/usr/bin/env node
// Emberdoor: code that was copied, also when its names or values were changed.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage:
//   node find-duplicates.mjs [--root .] [--min-tokens 80] [--exclude legacy] [--json]
//
// Two stretches match when their symbols and keywords are the same and their names correspond one to
// one: `total + tax` matches `sum + vat`, and does not match `total + total`. Comments, blank lines and
// imports do not count. A list of plain values is not reported: see MIN_KINDS. In a style sheet only the
// very same rules match, because changing the values is what a style sheet is for.
//
// Exit codes: 0 no copies, 1 copies found, 2 none found but some code was not read or nothing was compared.
import process from 'node:process';
import { startedDirectly } from '../../../lib/entry.mjs';
import { printJson, visibleLine } from '../../../lib/printable.mjs';
import { importLines, tokenise } from './lexer.mjs';
import { describeSources, exitWith, isBlind, isTest, parseOptions, readSources, rootProblem } from './sources.mjs';

export const MIN_TOKENS = 80;
/** A stretch needs this many different symbols and keywords, or it is a table of data and not logic. */
const MIN_KINDS = 10;

/** The code tokens of a file without comments and imports. */
function codeTokens({ file, lang, text }) {
  const skip = lang === 'css' ? new Set() : importLines(text);
  return tokenise(text, lang).filter((t) => t.kind !== 'comment' && !skip.has(t.line)).map((t) => ({ ...t, file, lang }));
}

/** One text for a window: names become "how far back this name was last seen", values become their kind. */
function shape(tokens, from, size) {
  const { lang } = tokens[from];
  if (lang === 'css') return `css ${tokens.slice(from, from + size).map((t) => t.text).join(' ')}`;
  const seen = new Map(); const parts = [lang]; const kinds = new Set();
  for (let i = 0; i < size; i += 1) {
    const t = tokens[from + i];
    if (t.kind === 'name') { parts.push(seen.has(t.text) ? `~${i - seen.get(t.text)}` : '~'); seen.set(t.text, i); }
    else if (t.kind === 'string' || t.kind === 'number') parts.push(t.kind);
    else { parts.push(t.text); kinds.add(t.text); }
  }
  return kinds.size >= MIN_KINDS ? parts.join(' ') : null;
}

/** { duplicates, compared }: `compared` counts the files long enough to hold one stretch. */
function compare(files, minTokens) {
  const streams = files.map(codeTokens);
  const all = streams.flat();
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
  return { duplicates: group(runs.map((r) => ({ a: r.p, b: r.q, size: r.n + minTokens - 1 })), all), compared: streams.filter((s) => s.length >= minTokens).length };
}

/** [{ kind: exact | changed, tokens, lines, tests, places: [{ file, from, to }] }], the most repeated code first and test code last. */
export const findDuplicates = (files, { minTokens = MIN_TOKENS } = {}) => compare(files, minTokens).duplicates;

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

function headline(found, compared, min) {
  if (found.length) return `${found.length} stretches of code exist more than once (${min} tokens or longer); ${found.filter((g) => g.tests).length} of them only in tests, listed last.`;
  return compared ? `No copies of ${min} tokens or longer in the ${compared} files that are long enough to hold one.` : `Nothing was compared: no file that was read has ${min} tokens of code.`;
}

export function main(argv, out = console.log, err = console.error) {
  let o;
  try { o = parseOptions(argv, { values: { root: '.', 'min-tokens': MIN_TOKENS, top: 20 }, lists: ['exclude'], flags: ['json'] }); } catch (e) { err(visibleLine(e.message)); return 2; }
  const min = o['min-tokens'];
  if (!Number.isInteger(min) || min < 20) { err('--min-tokens must be a whole number of 20 or more: below that, ordinary code matches by chance'); return 2; }
  const problem = o.rest.length ? `unexpected "${o.rest[0]}"; use --root for the folder` : rootProblem(o.root);
  if (problem) { err(visibleLine(problem)); return 2; }
  const sources = readSources(o.root, { exclude: o.exclude });
  const { duplicates: found, compared } = compare(sources.files, min);
  if (o.json) out(printJson({ duplicates: found, searched: sources.files.length, compared, leftOut: sources.left, notSearched: sources.unread }));
  else {
    out(headline(found, compared, min));
    for (const g of found.slice(0, o.top)) out(`  ${g.places.length} places, ${g.lines} lines, ${g.kind === 'exact' ? 'the same' : 'the same with other names or values'}\n${g.places.map((p) => `      ${visibleLine(p.file)}:${p.from}-${p.to}`).join('\n')}`);
    if (found.length > o.top) out(`  and ${found.length - o.top} more (--top)`);
    if (found.length) out('Refactor the copies that your task touches, and list the others as a follow-up. Pieces that change for different reasons are no duplicate: write the reason down (judge-sharing.mjs).');
    for (const l of describeSources(sources)) out(visibleLine(l));
  }
  return found.length ? 1 : isBlind(sources) || !compared ? 2 : 0;
}

if (startedDirectly(import.meta.url)) exitWith(main);
