import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthsLater } from '../src/dates.js';

test('a day that exists', () => { assert.equal(monthsLater('2025-01-15', 1), '2025-02-15'); });
test('the end of a longer month', () => { assert.equal(monthsLater('2025-01-31', 1), '2025-02-28'); });
