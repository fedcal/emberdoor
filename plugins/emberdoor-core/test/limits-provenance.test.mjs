// The limits page says what provenance does not show, in both languages.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const DOCS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'site', 'src', 'content', 'docs');

for (const [locale, said] of [['en', /does \*\*not\*\* show that the published code is correct/], ['it', /\*\*Non\*\* dimostrano che il codice pubblicato sia\s+corretto/]]) {
  test(`provenance, ${locale}`, () => assert.match(fs.readFileSync(path.join(DOCS, locale, 'start', 'limits.md'), 'utf8'), said));
}
