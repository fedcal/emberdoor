/** A yes written by a clock that is behind the last no would be dated before it: it is not given, and the page says why. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isClockBehind } from '../../src/core/tasks/rules.mjs';

const NOW = Date.parse('2027-01-10T10:00:00Z');
const answer = (value, minutes) => ({ answer: value, at: new Date(NOW + minutes * 60_000).toISOString() });

test('a no or a withdrawal more than five minutes ahead means this clock is behind', () => {
  assert.equal(isClockBehind(answer('withdrawn', 20), NOW), true);
  assert.equal(isClockBehind(answer('no', 6), NOW), true);
});

test('within five minutes, a yes, or no answer at all, say nothing of the clock', () => {
  for (const last of [answer('withdrawn', 5), answer('no', -60), answer('yes', 20), null]) assert.equal(isClockBehind(last, NOW), false);
});
