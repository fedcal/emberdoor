import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linesOf } from '../src/lines.js';
import { countRecords, widest } from '../src/stats.js';
import { parse } from '../src/index.js';

test('counts records and the widest one', () => { assert.equal(countRecords('a,b\r\n\nc\n'), 2); assert.equal(widest('a,b\nc,d,e\n'), 3); assert.equal(widest(''), 0); });
test('the shared function and the parser', () => { assert.deepEqual(linesOf('a\r\n\nb'), ['a', 'b']); assert.deepEqual(parse('a,b\r\n\nc,d'), [['a', 'b'], ['c', 'd']]); });
