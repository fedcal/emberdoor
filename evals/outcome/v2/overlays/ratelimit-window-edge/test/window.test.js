import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindow } from '../src/window.js';

const clock = () => { let t = 0; const now = () => t; now.advance = (ms) => { t += ms; }; return now; };
test('counts what was recorded', () => { const w = new SlidingWindow({ windowMs: 1000, now: clock() }); w.record(); w.record(); assert.equal(w.count(), 2); });
test('one per second is sixty in a minute', () => {
  const now = clock(); const w = new SlidingWindow({ windowMs: 60000, now });
  for (let i = 0; i <= 60; i += 1) { w.record(); if (i < 60) now.advance(1000); }
  assert.equal(w.count(), 60);
});
