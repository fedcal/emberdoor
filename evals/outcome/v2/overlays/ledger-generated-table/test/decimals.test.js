import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DECIMALS } from '../src/decimals.generated.js';

test('decimals per currency', () => { assert.equal(DECIMALS.EUR, 2); assert.equal(DECIMALS.CHF, 2); });
