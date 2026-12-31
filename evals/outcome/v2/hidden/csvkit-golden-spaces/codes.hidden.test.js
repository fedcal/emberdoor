import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, parseLine } from '../src/index.js';

test('no field is trimmed, in both functions', () => { assert.deepEqual(parseLine(' a , b'), [' a ', ' b']); assert.deepEqual(parse(' a ,\tb\n'), [[' a ', '\tb']]); });
