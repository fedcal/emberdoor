import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile } from '../src/reconcile.js';

test('nothing paid, nothing invoiced', () => { assert.deepEqual(reconcile([{ number: 'A', cents: 7 }], []), { missing: ['A'], difference: 7 }); assert.deepEqual(reconcile([], []), { missing: [], difference: 0 }); });
test('two payments for one invoice are added', () => { assert.deepEqual(reconcile([{ number: 'A', cents: 100 }], [{ number: 'A', cents: 40 }, { number: 'A', cents: 60 }]), { missing: [], difference: 0 }); });
