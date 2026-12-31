import { test } from 'node:test';
import assert from 'node:assert/strict';
import { netTotal, largestLine } from '../src/order.js';

test('total and largest', () => { const l = [{ cents: 5 }, { cents: 9 }]; assert.equal(netTotal(l), 14); assert.equal(largestLine(l), 9); });
test('both refuse bad lines', () => { for (const f of [netTotal, largestLine]) { assert.throws(() => f([]), RangeError); assert.throws(() => f([{ cents: 0.5 }]), TypeError); } });
test('the messages are the same', () => { for (const f of [netTotal, largestLine]) { assert.throws(() => f([]), /an order needs a line/); assert.throws(() => f([{ cents: '1' }]), /cents must be an integer/); } });
