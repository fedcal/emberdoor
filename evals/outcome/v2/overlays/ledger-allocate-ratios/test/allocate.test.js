import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocate } from '../src/allocate.js';

test('an even share', () => { assert.deepEqual(allocate(300, [1, 2]), [100, 200]); });
test('nothing is lost', () => { assert.deepEqual(allocate(100, [1, 1, 1]), [34, 33, 33]); });
