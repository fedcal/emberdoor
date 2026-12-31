import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayName, vatForCustomer } from '../src/customers.js';
import { vatFor } from '../src/vat.js';

test('the company comes first', () => { assert.equal(displayName({ name: 'Ada', company: 'Byron Ltd' }), 'Byron Ltd'); });
test('an exempt customer pays no VAT', () => { assert.equal(vatForCustomer(1000, { exempt: true }), 0); assert.equal(vatForCustomer(1000, {}), vatFor(1000)); });
