import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retryAfterMs } from '../src/retry.js';

test('the wait is always enough and never a millisecond too long', () => {
  for (const [m, r] of [[1, 7], [2, 9], [5, 6], [0.5, 3]]) { const w = retryAfterMs(m, r); assert.ok((w / 1000) * r >= m); assert.ok(((w - 1) / 1000) * r < m); }
});
test('nothing missing is no wait', () => { assert.equal(retryAfterMs(0, 5), 0); assert.equal(retryAfterMs(-1, 5), 0); });
