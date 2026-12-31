import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vatForCustomer } from '../src/customers.js';
import { vatFor } from '../src/vat.js';

test('only true is exempt, and a bad amount is still refused', () => {
  assert.equal(vatForCustomer(333, { exempt: false }), vatFor(333));
  assert.throws(() => vatForCustomer(1.5, { exempt: false }), TypeError);
});
test('no negative zero for an exempt credit note', () => { assert.ok(Object.is(vatForCustomer(-100, { exempt: true }), 0)); });
