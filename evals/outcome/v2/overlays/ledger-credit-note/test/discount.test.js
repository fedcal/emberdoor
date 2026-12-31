import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discountFor } from '../src/discount.js';

test('a plain discount', () => { assert.equal(discountFor(1000, 1000), 100); });
test('a credit note mirrors its invoice', () => { assert.equal(discountFor(-5, 1000), -1); });
