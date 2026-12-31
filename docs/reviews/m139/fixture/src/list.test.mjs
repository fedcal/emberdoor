import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notes } from './list.mjs';

test('notes come in order', () => assert.deepEqual(notes(['b', 'a']), ['a', 'b']));
test('the given list is not changed', () => { const given = ['b', 'a']; notes(given); assert.deepEqual(given, ['b', 'a']); });
