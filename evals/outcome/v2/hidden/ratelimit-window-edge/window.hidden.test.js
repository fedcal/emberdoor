import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindow } from '../src/window.js';

const clock = () => { let t = 0; const now = () => t; now.advance = (ms) => { t += ms; }; return now; };
test('the edge is outside, a millisecond before it is inside', () => {
  const now = clock(); const w = new SlidingWindow({ windowMs: 100, now }); w.record();
  now.advance(99); assert.equal(w.count(), 1); now.advance(1); assert.equal(w.count(), 0);
});
