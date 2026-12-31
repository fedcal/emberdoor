import assert from 'node:assert/strict';
import { test } from 'node:test';

import { until } from '../wait.mjs';

test('a wait ends when the thing happens, and says what did not', async () => {
  let there = false;
  setTimeout(() => { there = true; }, 20);
  await until('it is there', () => there);
  await assert.rejects(until('the press', () => false, 50), { message: /0\.05 s.*the press/ });
});
