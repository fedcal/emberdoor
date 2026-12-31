import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCents } from '../src/parse.js';

test('whole and two-decimal amounts', () => { assert.equal(parseCents('12'), 1200); assert.equal(parseCents('12.30'), 1230); });
test('one decimal is tenths', () => { assert.equal(parseCents('12.3'), 1230); });
