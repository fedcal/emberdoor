#!/usr/bin/env node
// Every built page, in both languages, says at its foot who created the project, with the link (ROADMAP
// M174). Reads the built site (site/dist); runs as part of the `postbuild` step.
// Exit 0 every page has it, 1 at least one does not, 2 no built pages to read.
//   node scripts/check-footer.mjs [distDir]
// Node standard library only.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const LINES = {
  en: { words: 'Created by', href: 'https://federicocalo.dev/en/' },
  it: { words: 'Creata da|Creato da', href: 'https://federicocalo.dev/it/' },
};

const escape = (s) => s.replace(/[.*+?^${}()[\]\\/]/g, '\\$&');

/** Is the line, with its link, inside a footer of this page? */
export function hasLine(html, lang) {
  const { words, href } = LINES[lang];
  const line = new RegExp(`(?:${words})\\s*(?:<!--[\\s\\S]*?-->\\s*)*<a\\b[^>]*\\bhref=["']${escape(href)}["'][^>]*>\\s*federicocalo\\.dev\\s*</a>`);
  return (html.match(/<footer\b[\s\S]*?<\/footer>/g) ?? []).some((footer) => line.test(footer));
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) walk(file, out);
    else if (name.endsWith('.html')) out.push(file);
  }
  return out;
}

/** { pages: { en, it }, missing: [relative path] }. Redirect stubs are not pages. */
export function checkFooter(dist) {
  const pages = { en: 0, it: 0 };
  const missing = [];
  for (const file of walk(dist)) {
    const name = relative(dist, file).split('\\').join('/');
    const lang = /^(en|it)\//.exec(name)?.[1];
    const html = lang ? readFileSync(file, 'utf8') : '';
    if (!lang || /http-equiv="refresh"/i.test(html)) continue;
    pages[lang] += 1;
    if (!hasLine(html, lang)) missing.push(name);
  }
  return { pages, missing };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const dist = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'dist'));
  const { pages, missing } = existsSync(dist) ? checkFooter(dist) : { pages: { en: 0, it: 0 }, missing: [] };
  if (!pages.en || !pages.it) {
    console.error(`check-footer: no built pages in both languages under ${dist}; run \`npm run build\` first`);
    process.exitCode = 2;
  } else if (missing.length) {
    console.error(`check-footer: ${missing.length} page(s) without the line and its link`);
    for (const page of missing) console.error(`  ${page}`);
    process.exitCode = 1;
  } else console.log(`check-footer: ${pages.en} English and ${pages.it} Italian pages, each with the line and its link (404.html is not read)`);
}
