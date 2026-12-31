import { test } from 'node:test';
import assert from 'node:assert/strict';
import { select, parse } from '../src/index.js';

test('an unknown name is named', () => { assert.throws(() => select([['id']], ['id', 'zip']), (e) => e instanceof RangeError && e.message.includes('zip')); });
test('the input is not changed, and a missing value is an empty field', () => {
  const records = [['a', 'b'], ['1']];
  assert.deepEqual(select(records, ['b', 'a']), [['b', 'a'], ['', '1']]);
  assert.deepEqual(records, [['a', 'b'], ['1']]);
  assert.equal(typeof parse, 'function');
});
