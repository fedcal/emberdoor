import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backoffMs } from '../src/backoff.js';

test('doubles from the base', () => { assert.deepEqual([1, 2, 3].map((a) => backoffMs(a, { baseMs: 100, maxMs: 1000 })), [100, 200, 400]); });
