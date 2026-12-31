import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnName } from '../../src/names.js';

test('runs, edges, digits and nothing left', () => { assert.equal(columnName('(Net - EUR)'), 'net_eur'); assert.equal(columnName('2024 total'), 'c_2024_total'); assert.throws(() => columnName(' -- '), TypeError); });
