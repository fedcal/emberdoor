import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index.js';

test('only at the start of the document', () => { assert.deepEqual(parse('a,\uFEFFb\n\uFEFFc,d'), [['a', '\uFEFFb'], ['\uFEFFc', 'd']]); });
test('a file with nothing but the mark is empty', () => { assert.deepEqual(parse('\uFEFF'), []); });
