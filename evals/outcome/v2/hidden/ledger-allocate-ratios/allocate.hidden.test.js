import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocate } from '../src/allocate.js';

test('the largest fraction gets the cent, not the first share', () => { assert.deepEqual(allocate(10, [1, 5]), [2, 8]); assert.deepEqual(allocate(101, [3, 7]), [30, 71]); });
test('always sums to the total', () => {
  for (const total of [0, 1, 99, 1001]) for (const r of [[1], [1, 2, 3], [5, 0, 5], [7, 11, 13, 17]]) assert.equal(allocate(total, r).reduce((a, b) => a + b, 0), total);
});
test('no ratios is refused', () => { assert.throws(() => allocate(10, [0, 0]), RangeError); });
