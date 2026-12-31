import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskAccount } from '../src/mask.js';

test('a short account shows nothing', () => { assert.deepEqual(['1234', '12', '1 2 3 4', ''].map(maskAccount), ['****', '**', '****', '']); });
test('five characters show four', () => { assert.equal(maskAccount('12345'), '*2345'); });
