import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index.js';
import { reader } from '../src/stream.js';

test('the last piece too, tabs too, and spaces in a field stay', () => {
  const r = reader(); assert.deepEqual([...r.push('a\n'), ...r.push('  '), ...r.end()], [['a']]);
  assert.deepEqual(parse('\t\n a , b '), [[' a ', ' b ']]);
});
