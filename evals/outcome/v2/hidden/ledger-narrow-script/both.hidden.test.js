import { test } from 'node:test';
import assert from 'node:assert/strict';
import { surcharge } from '../src/surcharge.js';
import { deposit } from '../src/deposit.js';

test('whole results are not raised by a float error', () => { for (const f of [surcharge, deposit]) for (let p = 1; p <= 100; p += 1) assert.equal(f(1100, p), 11 * p, String(p)); });
