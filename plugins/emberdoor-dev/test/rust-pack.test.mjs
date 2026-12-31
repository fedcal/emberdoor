/** The Rust review pack (ROADMAP M104), on what cargo clippy really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, readAll, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);

test('a warning, a Clippy lint and a compiler error are findings', { skip: NO_STAND_IN }, () => {
  const faulty = replay('rust', 'faulty');
  assert.deepEqual([faulty.code, faulty.findings], [1, [
    ['medium', 'src/lib.rs:2', 'unused `std::result::Result` that must be used'], ['medium', 'src/lib.rs:6', 'length comparison to zero'],
  ]]);
  assert.deepEqual(replay('rust', 'broken').findings, [['high', 'src/lib.rs:2', 'E0308']]);
});

test('one crate that does not compile does not hide another of the workspace', { skip: NO_STAND_IN }, () => {
  const r = replay('rust', 'workspace');
  assert.deepEqual([r.code, r.findings.map((f) => f[1]).sort()], [1, ['a/src/lib.rs:2', 'b/src/lib.rs:2']]);
});

test('clean code is 0, and nothing of the project changed', { skip: NO_STAND_IN }, () => {
  const r = replay('rust', 'clean');
  assert.deepEqual([r.code, r.item('clippy').status, r.unchanged], [0, 'clean', true]);
});

test('no lockfile, or a crate that is not here, cannot be told', { skip: NO_STAND_IN }, () => {
  for (const [name, why] of [['no-lockfile', /cannot create the lock file/], ['missing-crate', /no matching package named `serde`/]]) {
    const r = replay('rust', name);
    assert.deepEqual([r.code, r.findings], [2, []], name);
    assert.match(r.item('clippy').why, why);
  }
});

test('without cargo the answer is could-not-measure, not clean', () => {
  const r = withoutTools('rust', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('clippy').why, /cargo is not on PATH/);
});

test('each recorded output is read the same on every platform', () => {
  assert.deepEqual(readAll('rust', 'clippy'), [
    ['clean', 0, true, false], ['faulty', 2, true, false], ['broken', 1, true, false], ['workspace', 2, true, false],
    ['no-lockfile', 0, false, true], ['missing-crate', 0, false, true],
  ]);
});
