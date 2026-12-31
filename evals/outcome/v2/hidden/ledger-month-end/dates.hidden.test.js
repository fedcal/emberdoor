import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthsLater } from '../src/dates.js';

test('leap years, year ends and going back', () => {
  assert.equal(monthsLater('2024-01-31', 1), '2024-02-29');
  assert.equal(monthsLater('2025-10-31', 4), '2026-02-28');
  assert.equal(monthsLater('2025-03-31', -1), '2025-02-28');
  assert.equal(monthsLater('2025-12-31', 12), '2026-12-31');
});
