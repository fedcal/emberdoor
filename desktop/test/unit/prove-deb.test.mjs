/** `prove:deb` says that it could not measure, and never that all is well, when there is no package it can open. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../../scripts/prove-deb.mjs', import.meta.url));

test('no file, or one that is not a package of the app: 2, with the reason', () => {
  for (const args of [[], ['no-such-file.deb'], [SCRIPT]]) {
    const run = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', timeout: 30_000 });
    assert.equal(run.status, 2, run.stdout + run.stderr);
    assert.match(run.stdout, /^could not measure: /m);
  }
});
