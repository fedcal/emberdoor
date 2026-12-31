import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retryAfterSeconds } from '../src/header.js';

const NOW = Date.parse('2025-03-01T10:00:00.400Z');
test('part of a second is waited for', () => { assert.equal(retryAfterSeconds('Sat, 01 Mar 2025 10:00:02 GMT', NOW), 2); });
test('what cannot be read is 0', () => { for (const v of ['', 'soon', undefined, null, '-5']) assert.equal(retryAfterSeconds(v, NOW), 0, String(v)); });
