import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retryAfterMs } from '../src/retry.js';

test('a whole wait', () => { assert.equal(retryAfterMs(1, 2), 500); });
test('a wait that does not divide evenly', () => { assert.equal(retryAfterMs(1, 3), 334); });
