import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, when } from '../../src/core/when.mjs';

test('a time is in the language of the person and on the clock of this computer', () => {
  const noon = new Date(2026, 11, 24, 12, 5, 9).toISOString();
  assert.match(when(noon, 'it'), /^24 dic 2026, 12:05$/);
  assert.match(when(noon, 'en'), /^Dec 24, 2026, 12:05\sPM$/);
  assert.match(when(noon, 'it', 'hour'), /^12:05$/);
  assert.match(when(noon, 'it', 'exact'), /12:05:09$/);
});

test('a day is the same one wherever the computer is, and what is not a day is left as it is', () => {
  assert.equal(dayOf('2026-01-01', 'en'), 'Jan 1, 2026');
  assert.equal(dayOf('2026-01-01', 'it'), '1 gen 2026');
  for (const written of ['2026', '2026-13-45', 'spring', '']) assert.equal(dayOf(written, 'en'), written);
});
