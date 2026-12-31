import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Quota } from '../src/quota.js';

const clock = () => { let t = 0; const now = () => t; now.advance = (ms) => { t += ms; }; return now; };
test('takes up to the limit and frees with time', () => {
  const now = clock(); const q = new Quota({ limit: 2, windowMs: 100, now });
  assert.deepEqual([q.take(), q.take(), q.take()], [true, true, false]); assert.equal(q.left(), 0);
  now.advance(100); assert.equal(q.left(), 2); assert.equal(q.take(), true); assert.equal(q.left(), 1);
});
test('asking what is left records nothing', () => { const q = new Quota({ limit: 1, windowMs: 10, now: clock() }); q.left(); q.left(); assert.equal(q.take(), true); });
