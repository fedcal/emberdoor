import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalsByCurrency } from '../src/totals.js';

test('one total per currency', () => { assert.deepEqual(totalsByCurrency([{ currency: 'USD', cents: 5 }, { currency: 'EUR', cents: 10 }, { currency: 'USD', cents: 7 }]), { EUR: 10, USD: 12 }); });
