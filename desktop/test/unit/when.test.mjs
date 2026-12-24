import { test } from 'node:test';
import assert from 'node:assert/strict';
import { when } from '../../src/core/when.mjs';

test('a time is in the language of the person and on the clock of this computer', () => {
  const noon = new Date(2026, 11, 24, 12, 5, 9).toISOString();
  assert.match(when(noon, 'it'), /^24 dic 2026, 12:05$/);
  assert.match(when(noon, 'en'), /^Dec 24, 2026, 12:05\sPM$/);
  assert.match(when(noon, 'it', 'hour'), /^12:05$/);
  assert.match(when(noon, 'it', 'exact'), /12:05:09$/);
});
