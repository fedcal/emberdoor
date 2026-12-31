import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retryAfterSeconds } from '../src/header.js';

const NOW = Date.parse('2025-03-01T10:00:00Z');
test('seconds', () => { assert.equal(retryAfterSeconds('30', NOW), 30); });
test('a date', () => { assert.equal(retryAfterSeconds('Sat, 01 Mar 2025 10:01:30 GMT', NOW), 90); });
test('a date in the past', () => { assert.equal(retryAfterSeconds('Sat, 01 Mar 2025 09:00:00 GMT', NOW), 0); });
