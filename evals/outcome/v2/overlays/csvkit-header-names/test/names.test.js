import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnName } from '../src/names.js';

test('plain names', () => { assert.equal(columnName(' First Name '), 'first_name'); });
