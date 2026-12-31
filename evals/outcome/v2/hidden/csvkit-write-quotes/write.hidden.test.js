import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv } from '../src/write.js';

test('comma and quote together, line breaks, plain and numeric fields', () => {
  assert.equal(toCsv([['a,"b"', 'c\nd', 'e\rf', 7, '']]), '"a,""b""","c\nd","e\rf",7,\n');
  assert.equal(toCsv([['a', 'b'], ['c', 'd']]), 'a,b\nc,d\n');
});
