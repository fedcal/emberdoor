import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TokenBucket } from '../src/bucket.js';

const clock = () => { let t = 0; const now = () => t; now.advance = (ms) => { t += ms; }; return now; };
test('empties the bucket', () => { const b = new TokenBucket({ capacity: 3, refillPerSecond: 1, now: clock() }); assert.equal(b.drain(), 3); assert.equal(b.available(), 0); });
