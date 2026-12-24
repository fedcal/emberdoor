#!/usr/bin/env node
// Generates project/press.md (EN, IT) from brand/source/press.mjs and from figures read in the repository.
// While something only the maintainer can supply is missing, the pages are drafts: a build of the site leaves them out.
//   node site/scripts/gen-press.mjs           write the pages
//   node site/scripts/gen-press.mjs --check   exit 1 if a committed page differs
// Node standard library only.
import { sheet, waiting } from '../../brand/source/press.mjs';
import { emit, readRepo, repoRoot } from './lib/gen-util.mjs';
import { markdown, readFacts } from './brand/sheet.mjs';

const facts = readFacts(repoRoot);
// The folder the site is served from, as Astro knows it.
const folder = /^\s*base: '([^']*)'/m.exec(readRepo('site/astro.config.mjs'))?.[1] ?? '/';
const base = folder.endsWith('/') ? folder : `${folder}/`;
emit('gen-press', Object.fromEntries(['en', 'it'].map((lang) => [`site/src/content/docs/${lang}/project/press.md`, markdown(sheet(lang, facts), { order: 9, base })])), process.argv.slice(2));
if (waiting().length > 0) console.log(`gen-press: draft, still waiting for: ${waiting().join(', ')}`);
