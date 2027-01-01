#!/usr/bin/env node
// Emberdoor: did a change of look also change the words?
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage: node compare-words.mjs <before> <after>      two files, or two folders compared file by file
//
// Reads the text a person or a screen reader gets: the text between tags, and alt, title, placeholder,
// aria-label and the page description. Classes, wrappers, styles and scripts are not words. Words that a
// script or a server adds later are not seen.
//
// Exit codes: 0 the same words, 1 some words are gone or new, 2 there was no text to compare, or a folder with
// pages was skipped.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { relative } from 'node:path';
import process from 'node:process';
import { visibleLine } from '../../../lib/printable.mjs';
import { isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { attribute, filesOf, isMarkup, leftOut, partsOf } from './read-sources.mjs';

const SPOKEN = ['alt', 'title', 'placeholder', 'aria-label'];
const squash = (s) => s.split(/\s/).filter(Boolean).join(' ');

/** Each piece of text of a template, in order. */
export function wordsOf(text) {
  return partsOf(text).flatMap((p) => {
    if (p.kind === 'text') return [squash(p.text)];
    if (p.kind !== 'open') return [];
    const description = p.name === 'meta' && /^description$/i.test(attribute(p.attributes, 'name')) ? ['content'] : [];
    return [...SPOKEN, ...description].map((a) => squash(attribute(p.attributes, a)));
  }).filter(Boolean);
}

/** What the first list has and the second has not, counting repeats. */
function missingFrom(a, b) {
  const left = new Map();
  for (const x of b) left.set(x, (left.get(x) ?? 0) + 1);
  return a.filter((x) => { const k = left.get(x) ?? 0; if (k > 0) left.set(x, k - 1); return k === 0; });
}

function pagesOf(root) {
  if (!existsSync(root)) throw new Error(`${root} does not exist`);
  if (statSync(root).isFile()) return new Map([['', root]]);
  return new Map(filesOf(root).filter(isMarkup).map((f) => [relative(root, f), f]));
}

function main(argv) {
  try {
    const [before, after, ...rest] = argv.slice(2);
    if (!before || !after || rest.length) throw new Error('usage: compare-words.mjs <before> <after>');
    const a = pagesOf(before);
    const b = pagesOf(after);
    const read = (f) => (f ? wordsOf(readFileSync(f, 'utf8')) : []);
    let pieces = 0;
    let changed = 0;
    for (const page of new Set([...a.keys(), ...b.keys()])) {
      const [was, is] = [read(a.get(page)), read(b.get(page))];
      const lines = [...missingFrom(was, is).map((t) => `GONE  ${t}`), ...missingFrom(is, was).map((t) => `NEW  ${t}`)];
      pieces += was.length + is.length;
      changed += lines.length;
      if (page && lines.length) console.log(visibleLine(`${page}${a.has(page) ? b.has(page) ? '' : ' is gone' : ' is new'}`));
      lines.forEach((l) => console.log(visibleLine(l)));
      if (!lines.length && was.join('\n') !== is.join('\n')) console.log(visibleLine(`note: ${page || 'the page'} has the same words in another order`));
    }
    if (pieces === 0) throw new Error('no text was found on either side');
    console.log(changed ? `${changed} pieces of text are gone or new` : 'the words are the same');
    const { notes, unmeasured } = leftOut([before, after], isMarkup, 'pages');
    notes.forEach((n) => console.log(visibleLine(`note: ${n}`)));
    unmeasured.forEach((u) => console.error(visibleLine(`NOT MEASURED  ${u}`)));
    return changed ? 1 : unmeasured.length ? 2 : 0;
  } catch (e) {
    console.error(visibleLine(`could not measure: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
