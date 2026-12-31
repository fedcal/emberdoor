import { test } from 'node:test';
import assert from 'node:assert/strict';
import { select } from '../src/index.js';

test('two columns in the order asked', () => { assert.deepEqual(select([['id', 'name', 'city'], ['1', 'Ada', 'London']], ['city', 'id']), [['city', 'id'], ['London', '1']]); });
