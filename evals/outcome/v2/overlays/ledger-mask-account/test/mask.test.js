import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskAccount } from '../src/mask.js';

test('keeps the last four', () => { assert.equal(maskAccount('1234 5678 9012'), '********9012'); });
