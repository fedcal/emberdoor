import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRecord } from '../src/index.js';

test('the new name', () => { assert.deepEqual(parseRecord('a,b'), ['a', 'b']); });
