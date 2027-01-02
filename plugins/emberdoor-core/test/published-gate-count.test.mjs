/** The number of gates written by hand in the READMEs and in the principles is the number of rows of the generated gates index. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { countGateRows } from '../../../site/scripts/lib/status-counts.mjs';

const read = (rel) => fs.readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8');
const DOCS = 'site/src/content/docs';
const PLACES = [
  ['README.md', (n) => `${n.figure} gates are listed under [Gates]`],
  ['README.it.md', (n) => `${n.figure} gate sono elencati in [Gate]`],
  [`${DOCS}/en/project/principles.md`, (n) => `The ${n.en} gates listed under`],
  [`${DOCS}/it/project/principles.md`, (n) => `I ${n.it} gate elencati in`],
];
const WORDS = { 28: { en: 'twenty-eight', it: 'ventotto' } };

test('each hand-written count of gates is the number of rows of the gates index', () => {
  const figure = countGateRows(read(`${DOCS}/en/reference/gates/index.md`));
  assert.ok(WORDS[figure], `${figure} gates now: write the number in words here and on the four pages`);
  for (const [rel, sentence] of PLACES) assert.ok(read(rel).includes(sentence({ figure, ...WORDS[figure] })), `${rel} does not say ${figure}`);
});
