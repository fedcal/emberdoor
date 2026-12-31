import { test } from 'node:test';
import assert from 'node:assert/strict';
import { surcharge } from '../src/surcharge.js';

test('rounded up', () => { assert.equal(surcharge(101, 10), 11); });
