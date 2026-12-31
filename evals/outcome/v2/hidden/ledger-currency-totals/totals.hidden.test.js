import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalsByCurrency } from '../src/totals.js';

test('keys are sorted', () => { assert.deepEqual(Object.keys(totalsByCurrency([{ currency: 'USD', cents: 1 }, { currency: 'CHF', cents: 1 }, { currency: 'EUR', cents: 1 }])), ['CHF', 'EUR', 'USD']); });
test('negative lines, empty list, bad cents', () => {
  assert.deepEqual(totalsByCurrency([{ currency: 'EUR', cents: 5 }, { currency: 'EUR', cents: -5 }]), { EUR: 0 });
  assert.deepEqual(totalsByCurrency([]), {});
  assert.throws(() => totalsByCurrency([{ currency: 'EUR', cents: 1.5 }]), TypeError);
});
