import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TokenBucket } from '../src/bucket.js';

const clock = () => { let t = 0; const now = () => t; now.advance = (ms) => { t += ms; }; return now; };
test('counts what was refilled, in whole tokens, and starts again from zero', () => {
  const now = clock(); const b = new TokenBucket({ capacity: 5, refillPerSecond: 1, now });
  b.drain(); now.advance(2500); assert.equal(b.drain(), 2); assert.equal(b.available(), 0); now.advance(1000); assert.equal(b.available(), 1);
});
