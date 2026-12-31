import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index.js';

test('comment lines are left out', () => { assert.deepEqual(parse('# made by job 7\na,b\n#x\nc,d', { comment: '#' }), [['a', 'b'], ['c', 'd']]); });
