import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../../src/computer/run.mjs';

test('a program that the system does not even try to start is an answer, never an error', async () => {
  // Node.js refuses this argument before it starts anything, as it refuses a .cmd file on Windows.
  const never = await run(process.execPath, ['a\0b'], { timeoutMs: 1000 });
  assert.deepEqual(never, { code: null, stdout: '', stderr: '', reason: 'ERR_INVALID_ARG_VALUE' });
  assert.deepEqual(await run('/gone/program', [], { timeoutMs: 1000 }), { code: null, stdout: '', stderr: '', reason: 'ENOENT' });
});
