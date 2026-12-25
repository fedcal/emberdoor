#!/usr/bin/env node
// Generates project/contributors (EN + IT) from scripts/data/contributors.json. No pictures are
// loaded from other sites: they would tell GitHub who visits the page.
//   node site/scripts/gen-contributors.mjs           write the pages
//   node site/scripts/gen-contributors.mjs --check   exit 1 on drift
import { emit, readRepo } from './lib/gen-util.mjs';
import { validate } from '../../scripts/lib/contributors.mjs';
import { pageEn, pageIt } from './lib/contributors-pages.mjs';

const data = JSON.parse(readRepo('scripts/data/contributors.json'));
const errors = validate(data);
if (errors.length) {
  console.error(`gen-contributors: ${errors.join('; ')}`);
  process.exit(2);
}

emit('gen-contributors', {
  'site/src/content/docs/en/project/contributors.md': pageEn(data),
  'site/src/content/docs/it/project/contributors.md': pageIt(data),
}, process.argv.slice(2));
