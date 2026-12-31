import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from '../src/index.js';

test('spaces in a code are part of the code', () => {
  assert.deepEqual(parse(fs.readFileSync(new URL('./fixtures/codes.csv', import.meta.url), 'utf8')), [['code', 'label'], [' A1', 'first'], ['B2 ', 'second']]);
});
