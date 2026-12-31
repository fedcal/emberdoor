import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS } from '../src/limits.js';
import { TokenBucket } from '../src/bucket.js';

test('the limits make a valid bucket', () => { assert.equal(new TokenBucket(LIMITS).available(), LIMITS.capacity); });
