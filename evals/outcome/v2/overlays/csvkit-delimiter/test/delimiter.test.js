import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index.js';

test('semicolons', () => { assert.deepEqual(parse('a;b\nc;d', { delimiter: ';' }), [['a', 'b'], ['c', 'd']]); });
