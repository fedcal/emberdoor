#!/usr/bin/env node
// Guards the site's header and footer against the cuts of issue #308. It runs without a browser, so it
// cannot see a cut: it pins the rules that prevent one and the text that was glued together.
//   node scripts/check-header.mjs [distDir] [siteDir]
// Runs as part of `postbuild`. Exit 0 clean, 1 on a problem, 2 when a file it reads is missing.
// After changing a rule below, look at the header in a browser at 800, 1279 and 1280 px, in Italian.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteDir = resolve(process.argv[3] ?? join(dirname(fileURLToPath(import.meta.url)), '..'));
const dist = resolve(process.argv[2] ?? join(siteDir, 'dist'));

// The width from which title, links, search and selectors share one row. Italian needed about 1166 px when
// it was set, in Chrome on macOS; the rest is margin for wider fonts.
const ONE_ROW_FROM = '80rem';
// Characters of the header link labels, all together, that fit in that one row (46 in Italian today).
const LABEL_BUDGET = 56;

const read = (file) => {
  if (!existsSync(file)) {
    console.error(`check-header: ${file} does not exist`);
    process.exit(2);
  }
  return readFileSync(file, 'utf8');
};
const header = read(join(siteDir, 'src/components/Header.astro'));
const links = read(join(siteDir, 'src/components/NavLinks.astro'));
const nav = JSON.parse(read(join(siteDir, 'src/data/nav.json')));
const problems = [];

const rules = [
  [header, `@media (min-width: ${ONE_ROW_FROM})`, `Header.astro: the one-row header must start at ${ONE_ROW_FROM}`],
  [header, "grid-template-areas: 'title search right' 'nav nav nav'", 'Header.astro: below that width the links need a row of their own'],
  [header, 'grid-area: nav;', 'Header.astro: the links must be placed in their row, or they push the selectors out'],
  [header, '--sl-nav-height: 6rem;', 'Header.astro: the two-row header must be 6rem high, or both rows are cut'],
  [header, 'grid-template-columns: max-content max-content 1fr auto', 'Header.astro: the title and the links must not shrink in the one-row header'],
  [links, '.site-nav--bar ul {\n    flex-wrap: nowrap;', 'NavLinks.astro: the header links must not wrap inside a bar of fixed height'],
];
for (const [source, text, message] of rules) if (!source.includes(text)) problems.push(message);

for (const lang of ['en', 'it']) {
  const length = nav.items.reduce((sum, item) => sum + item.label[lang].length, 0);
  if (length > LABEL_BUDGET) problems.push(`nav.json: the ${lang} labels are ${length} characters, over the ${LABEL_BUDGET} that fit in one row`);

  // The compiler drops a line break between text and an element, so words and links end up joined.
  const page = read(join(dist, lang, 'index.html'));
  const line = page.match(/<p class="emberdoor-footer__main"[^>]*>([\s\S]*?)<\/p>/)?.[1];
  if (line === undefined) problems.push(`${lang}: the footer line is not in the built home page`);
  else if (/[^\s>]<(a|span)\b|<\/(a|span)>(?=[^\s])/.test(line)) problems.push(`${lang}: words in the footer line are joined with no space`);
}

// One entry of the main menu is lit on each page: the page's own, or else the one of its section.
for (const lang of ['en', 'it']) {
  for (const [path, expected] of [['project/roadmap/', 'project/roadmap/'], ['project/changelog/', 'project/changelog/'], ['project/mission/', 'project/'], ['project/', 'project/'], ['start/quickstart/', 'start/']]) {
    const page = read(join(dist, lang, path, 'index.html'));
    for (const [menu] of page.matchAll(/<nav class="site-nav[\s\S]*?<\/nav>/g)) {
      const lit = [...menu.matchAll(/<a\b[^>]*>/g)].map(([tag]) => tag).filter((tag) => tag.includes('aria-current=')).map((tag) => tag.match(/href="([^"]*)"/)?.[1]);
      if (lit.join() !== `/${lang}/${expected}`) problems.push(`/${lang}/${path}: the menu lights ${lit.join(', ') || 'nothing'} instead of /${lang}/${expected}`);
    }
  }
}

if (problems.length) {
  console.error(`check-header: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log('check-header: header rules and footer spacing in place');
