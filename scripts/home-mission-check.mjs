#!/usr/bin/env node
/**
 * The README, both languages, and both home pages open with the mission (ROADMAP M90, D30): their
 * first paragraph, or the hero title of a home page, begins with the mission sentence, and the first
 * heading of a README is the name. Under "Rules applied, not suggested" (D63) stand only gates that
 * are on by default and refuse; one that asks is named as asking. Which gate does what is read from
 * the data the gate pages are generated from.
 * EXIT CODES  0 all of it holds · 1 something else is found · 2 a page could not be read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GATES } from '../site/scripts/gates-prose.mjs';
import { DECISION, SWITCH } from '../site/scripts/lib/gates-table.mjs';

const MISSION = {
  en: 'The departments of a large IT consulting company, working together on your project.',
  it: 'I reparti di una grande società di consulenza informatica, che lavorano insieme sul tuo progetto.',
};
const PAGES = [['README.md', 'en'], ['README.it.md', 'it'], ['site/src/content/docs/en/index.mdx', 'en'], ['site/src/content/docs/it/index.mdx', 'it']];

/** The hero title of a home page, or the first paragraph that is neither a heading nor markup. */
function lead(text) {
  if (text.startsWith('---')) return /^hero:\n {2}title: *(.*)$/m.exec(text)?.[1] ?? '';
  const first = text.split(/\r?\n\r?\n/).map((p) => p.trim()).find((p) => p && !/^(#|<)/.test(p)) ?? '';
  return first.replace(/^\*\*/, '');
}

const PROMISE = /rules applied, not suggested|regole applicate, non suggerite/i;

/** The section that carries the promise: from its heading to the next one of the same level or above. */
function promised(text) {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => PROMISE.test(l) && !l.startsWith('tagline'));
  if (at < 0) return null;
  let head = at;
  while (head > 0 && !/^#{1,6} /.test(lines[head])) head -= 1;
  const level = /^#*/.exec(lines[head])[0].length || 6;
  const end = lines.findIndex((l, i) => i > at && new RegExp(`^#{1,${level}} `).test(l));
  return lines.slice(head, end < 0 ? lines.length : end);
}

/** What stands under the promise and is not a rule applied. Empty when the page makes no promise. */
export function checkPromise(text) {
  const lines = promised(text);
  if (!lines) return [];
  const found = [];
  const start = lines.findIndex((l) => PROMISE.test(l));
  // The paragraph of the promise, or the one under it when the promise is a heading.
  const paragraphs = lines.slice(start).join('\n').split(/\n{2,}/);
  const opening = /^#/.test(paragraphs[0]) ? (paragraphs[1] ?? '') : paragraphs[0];
  if (/memory is governed|memoria è governata/i.test(opening)) found.push('memory is not a gate, and stands under the promise');
  if (/(\{status\.gates\}|\b\d+) gates?\b/i.test(opening)) found.push('the promise counts every gate, those that are off and those that ask included');
  lines.forEach((line, i) => {
    const ids = [...new Set([...line.matchAll(/reference\/gates\/([a-z0-9-]+)\//g)].map((m) => m[1]))];
    const row = /^\|/.test(line) && !/^\|[-| :]+\|?$/.test(line) && !/^\|[-| :]+\|?$/.test(lines[i + 1] ?? '');
    if (row && !ids.length) found.push(`a row names no gate: ${line.slice(0, 60)}`);
    for (const id of ids) {
      if (!Object.hasOwn(GATES, id)) { found.push(`${id} is not a gate`); continue; }
      const decision = DECISION[GATES[id].kind].en;
      if (/\(default\)/.test(SWITCH[id] ?? '')) found.push(`${id} is off by default`);
      else if (/^ask/.test(decision)) { if (!/\bask|chied/i.test(line)) found.push(`${id} asks and is not named as asking`); } else if (!/^(deny|block)/.test(decision)) found.push(`${id} does not refuse`);
    }
  });
  return found;
}

export const checkPages = (root) => PAGES.flatMap(([page, language]) => {
  const text = fs.readFileSync(path.join(root, page), 'utf8');
  const found = lead(text);
  const heading = text.startsWith('---') ? null : /^# +(.+)$/m.exec(text)?.[1] ?? '';
  return [
    ...(found.startsWith(MISSION[language]) ? [] : [`${page}: leads with "${found.slice(0, 80)}"`]),
    ...(heading === null || heading === 'Emberdoor' || heading.startsWith(MISSION[language]) ? [] : [`${page}: its first heading leads with "${heading.slice(0, 80)}"`]),
  ];
});

export const checkPromises = (root) => PAGES.flatMap(([page]) => checkPromise(fs.readFileSync(path.join(root, page), 'utf8')).map((f) => `${page}: ${f}`));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const found = [...checkPages(process.cwd()), ...checkPromises(process.cwd())];
    console.log(found.length ? found.join('\n') : 'The four pages open with the mission, and only rules that refuse stand under the promise.');
    process.exitCode = found.length ? 1 : 0;
  } catch (e) {
    console.error(`could-not-measure: a page cannot be read (${e.code ?? 'error'})`);
    process.exitCode = 2;
  }
}
