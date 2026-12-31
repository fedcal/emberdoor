import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TokenBucket } from '../src/bucket.js';

const clock = () => { let t = 0; const now = () => t; now.advance = (ms) => { t += ms; }; return now; };
test('the wait for one token', () => { const b = new TokenBucket({ capacity: 2, refillPerSecond: 4, now: clock() }); b.tryRemove(2); assert.equal(b.msUntil(1), 250); });
