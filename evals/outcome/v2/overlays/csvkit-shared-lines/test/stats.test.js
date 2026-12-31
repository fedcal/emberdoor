import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countRecords, widest } from '../src/stats.js';

test('counts records and the widest one', () => { assert.equal(countRecords('a,b\r\n\nc\n'), 2); assert.equal(widest('a,b\nc,d,e\n'), 3); assert.equal(widest(''), 0); });
