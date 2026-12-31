import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile } from '../src/reconcile.js';

const invoices = [{ number: 'A', cents: 100 }, { number: 'B', cents: 50 }];
test('everything paid', () => { assert.deepEqual(reconcile(invoices, [{ number: 'A', cents: 100 }, { number: 'B', cents: 50 }]), { missing: [], difference: 0 }); });
test('one invoice not paid', () => { assert.deepEqual(reconcile(invoices, [{ number: 'A', cents: 90 }]), { missing: ['B'], difference: 60 }); });
