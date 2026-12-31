import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCents } from '../src/parse.js';

test('tenths, hundredths and signs', () => {
  assert.deepEqual(['0.5', '0.05', '-1.2', '-0.07', ' 3.1 '].map(parseCents), [50, 5, -120, -7, 310]);
});
test('bad input still throws', () => { for (const t of ['', '1.', '1.234', 'x', '1,20']) assert.throws(() => parseCents(t), TypeError); });
