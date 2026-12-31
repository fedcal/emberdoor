import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index.js';

test('without the option they are data', () => { assert.deepEqual(parse('#a,b'), [['#a', 'b']]); assert.deepEqual(parse('#a,b', {}), [['#a', 'b']]); });
test('only at the start of the line', () => { assert.deepEqual(parse('a,#b\n #c,d', { comment: '#' }), [['a', '#b'], [' #c', 'd']]); });
