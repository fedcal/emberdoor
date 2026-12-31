import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PIPE_SAFE_BYTES, execFileSync, spawnSync, viaFile } from './bounded-spawn.mjs';

const ECHO_LENGTH = ['-e', 'process.stdout.write(String(require("node:fs").readFileSync(0).length))'];

test('a large input reaches the child whole, through a file on macOS and a pipe elsewhere', () => {
  const input = 'x'.repeat(200_000);
  assert.equal(viaFile(input, undefined, 'darwin'), true);
  assert.equal(viaFile(input, undefined, 'linux'), false);
  assert.equal(viaFile('x'.repeat(PIPE_SAFE_BYTES), undefined, 'darwin'), false);
  assert.equal(viaFile(input, 'inherit', 'darwin'), false, 'a caller that names its stdio keeps it');
  assert.equal(viaFile('è'.repeat(PIPE_SAFE_BYTES), undefined, 'darwin'), true, 'bytes are counted, not characters');
  const r = spawnSync('node', ECHO_LENGTH, { input, encoding: 'utf8' });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '200000', '']);
  assert.equal(execFileSync('node', ECHO_LENGTH, { input: Buffer.from(input), encoding: 'utf8' }), '200000');
});
