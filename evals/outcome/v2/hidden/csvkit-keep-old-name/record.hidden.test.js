import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../src/index.js';

test('the old name still works and is the same function', () => { assert.equal(api.parseLine, api.parseRecord); assert.deepEqual(api.parse('a,b'), [['a', 'b']]); });
