/** The C and C++ review pack (ROADMAP M104), on what Cppcheck really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, readAll, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);

const DEFECTS = [['high', 'src/a.c:7', 'arrayIndexOutOfBounds'], ['high', 'src/a.c:8', 'memleak']];

test('a read out of bounds and a leak are findings', { skip: NO_STAND_IN }, () => {
  const r = replay('cpp', 'faulty');
  assert.deepEqual([r.code, r.findings], [1, DEFECTS]);
});

test('clean code is 0, though a third_party folder holds the same defects', { skip: NO_STAND_IN }, () => {
  const r = replay('cpp', 'clean');
  assert.deepEqual([r.code, r.item('cppcheck').status, r.unchanged], [0, 'clean', true]);
});

test('with a file Cppcheck could not parse, what it did find still makes the answer 1, and the file is named', { skip: NO_STAND_IN }, () => {
  const r = replay('cpp', 'unknown-macro');
  assert.deepEqual([r.code, r.findings], [1, DEFECTS]);
  assert.match(r.item('cppcheck').why, /src\/b\.cpp:1:12: error: There is an unknown macro/);
});

test('no C or C++ file, or no Cppcheck, cannot be told', () => {
  if (!NO_STAND_IN) assert.equal(replay('cpp', 'no-source').code, 2);
  const r = withoutTools('cpp', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('cppcheck').why, /cppcheck is not on PATH/);
});

test('each recorded output is read the same on every platform', () => {
  assert.deepEqual(readAll('cpp', 'cppcheck'), [['clean', 0, true, false], ['faulty', 2, true, false], ['unknown-macro', 2, true, true], ['no-source', 0, false, false]]);
});
