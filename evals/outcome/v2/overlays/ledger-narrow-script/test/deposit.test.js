import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deposit } from '../src/deposit.js';

test('rounded up, and a whole result stays as it is', () => { assert.equal(deposit(101, 10), 11); assert.equal(deposit(300, 7), 21); });
