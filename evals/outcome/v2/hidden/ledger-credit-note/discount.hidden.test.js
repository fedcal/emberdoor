import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discountFor } from '../src/discount.js';

test('mirrored for every amount', () => { for (let c = 1; c < 400; c += 1) assert.equal(discountFor(-c, 750) + discountFor(c, 750), 0, String(c)); });
test('half a cent goes up on an invoice', () => { assert.equal(discountFor(5, 1000), 1); });
