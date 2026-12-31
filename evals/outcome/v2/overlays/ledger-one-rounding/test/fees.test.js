import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardFee } from '../src/fee.js';
import { commission } from '../src/commission.js';

test('both round half away from zero', () => { assert.deepEqual([5, -5, 4].map((c) => cardFee(c, 1000)), [1, -1, 0]); assert.deepEqual([5, -5, 4].map((c) => commission(c, 1000)), [1, -1, 0]); });
