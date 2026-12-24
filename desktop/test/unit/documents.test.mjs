/** A document that names a test as its proof must name one that is there. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const DOCS = new URL('../../docs/', import.meta.url);
const TESTS = new URL('../', import.meta.url);
const NAME = /[a-z0-9-]+\.test\.mjs/g;

/** The tests that a text names and that are not here. */
const missingIn = (text, present) => [...new Set(text.match(NAME) ?? [])].filter((name) => !present.has(name));

test('every test that a document names is there', () => {
  const present = new Set(readdirSync(TESTS, { recursive: true }).map((file) => file.split(/[\\/]/).at(-1)));
  const documents = readdirSync(DOCS).filter((file) => file.endsWith('.md'));
  assert.ok(documents.length > 0);
  for (const file of documents) assert.deepEqual(missingIn(readFileSync(new URL(file, DOCS), 'utf8'), present), [], file);
  assert.deepEqual(missingIn('`gone.test.mjs`; `documents.test.mjs`', present), ['gone.test.mjs'], 'and one that went away is noticed');
});
