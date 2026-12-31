import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TokenBucket } from '../src/bucket.js';

const clock = () => { let t = 0; const now = () => t; now.advance = (ms) => { t += ms; }; return now; };
test('available now, partly refilled, rounded up, too many', () => {
  const now = clock(); const b = new TokenBucket({ capacity: 3, refillPerSecond: 3, now });
  assert.equal(b.msUntil(3), 0); b.tryRemove(3);
  assert.equal(b.msUntil(1), 334); now.advance(100); assert.equal(b.msUntil(1), 234);
  assert.throws(() => b.msUntil(4), RangeError);
});
test('asking takes nothing', () => { const b = new TokenBucket({ capacity: 2, refillPerSecond: 1, now: clock() }); b.msUntil(2); assert.equal(b.available(), 2); });
