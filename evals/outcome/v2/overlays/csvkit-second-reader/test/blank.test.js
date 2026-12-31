import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index.js';

test('a line of spaces is no record', () => { assert.deepEqual(parse('a,b\n   \nc,d'), [['a', 'b'], ['c', 'd']]); });
