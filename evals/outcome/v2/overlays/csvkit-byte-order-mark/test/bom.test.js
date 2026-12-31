import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index.js';

test('a byte order mark is not part of the first field', () => { assert.deepEqual(parse('\uFEFFid,name\n1,Ada\n'), [['id', 'name'], ['1', 'Ada']]); });
