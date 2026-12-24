#!/usr/bin/env node
// Generates project/press.md (EN, IT) from brand/source/press.mjs and from figures read in the repository.
// While something only the maintainer can supply is missing, the pages are drafts: a build of the site leaves them out.
//   node site/scripts/gen-press.mjs           write the pages
//   node site/scripts/gen-press.mjs --check   exit 1 if a committed page differs
// Node standard library only.
import { sheet, waiting } from '../../brand/source/press.mjs';
import { emit, repoRoot } from './lib/gen-util.mjs';
import { markdown, readFacts } from './brand/sheet.mjs';

const facts = readFacts(repoRoot);
emit('gen-press', Object.fromEntries(['en', 'it'].map((lang) => [`site/src/content/docs/${lang}/project/press.md`, markdown(sheet(lang, facts), 9)])), process.argv.slice(2));
if (waiting().length > 0) console.log(`gen-press: draft, still waiting for: ${waiting().join(', ')}`);
