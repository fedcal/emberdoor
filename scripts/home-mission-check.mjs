#!/usr/bin/env node
/**
 * The README, both languages, and both home pages open with the mission (ROADMAP M90, D30): their
 * first paragraph, or the hero title of a home page, begins with the mission sentence.
 * EXIT CODES  0 all four do · 1 one leads with something else · 2 a page could not be read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { visibleLine } from '../plugins/emberdoor-core/lib/printable.mjs';
import { startedDirectly } from './lib/entry.mjs';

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

export const checkPages = (root) => PAGES.flatMap(([page, language]) => {
  const found = lead(fs.readFileSync(path.join(root, page), 'utf8'));
  return found.startsWith(MISSION[language]) ? [] : [`${page}: leads with "${found.slice(0, 80)}"`];
});

if (startedDirectly(import.meta.url)) {
  try {
    const found = checkPages(process.cwd());
    console.log(found.length ? found.map((f) => visibleLine(f)).join('\n') : 'The four pages open with the mission.');
    process.exitCode = found.length ? 1 : 0;
  } catch (e) {
    console.error(`could-not-measure: a page cannot be read (${e.code ?? 'error'})`);
    process.exitCode = 2;
  }
}
