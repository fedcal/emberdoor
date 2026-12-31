import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backoffMs } from '../src/backoff.js';

test('capped, also for a very late attempt and a base above the cap', () => {
  assert.equal(backoffMs(5, { baseMs: 100, maxMs: 1000 }), 1000);
  assert.equal(backoffMs(5000, { baseMs: 100, maxMs: 1000 }), 1000);
  assert.equal(backoffMs(1, { baseMs: 100, maxMs: 50 }), 50);
});
test('a bad attempt is refused', () => { for (const a of [0, -1, 1.5, NaN]) assert.throws(() => backoffMs(a, { baseMs: 1, maxMs: 2 }), RangeError); });
