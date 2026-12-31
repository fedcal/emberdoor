import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnName } from '../src/names.js';

test('accented letters are letters, underscores collapse', () => { assert.equal(columnName('Città'), 'città'); assert.equal(columnName('a__b--c'), 'a_b_c'); assert.equal(columnName('_x_'), 'x'); });
