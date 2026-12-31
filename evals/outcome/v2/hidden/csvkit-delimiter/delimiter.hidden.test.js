import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, parseLine } from '../src/index.js';

test('tab and a character that means something in a pattern', () => { assert.deepEqual(parse('a\tb', { delimiter: '\t' }), [['a', 'b']]); assert.deepEqual(parse('a|b,c', { delimiter: '|' }), [['a', 'b,c']]); });
test('the default and parseLine are unchanged', () => { assert.deepEqual(parse('a,b;c'), [['a', 'b;c']]); assert.deepEqual(parseLine('a,b'), ['a', 'b']); });
test('anything else is refused', () => { for (const delimiter of ['', ';;', 5]) assert.throws(() => parse('a', { delimiter }), TypeError); });
