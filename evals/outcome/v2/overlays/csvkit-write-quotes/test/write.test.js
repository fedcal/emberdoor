import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv } from '../src/write.js';

test('a field with a comma is quoted', () => { assert.equal(toCsv([['a,b', 'c']]), '"a,b",c\n'); });
test('a quote is doubled', () => { assert.equal(toCsv([['5" pipe', 'x']]), '"5"" pipe",x\n'); });
