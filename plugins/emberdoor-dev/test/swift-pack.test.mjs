/** The Swift review pack (ROADMAP M104), on what SwiftLint really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, readAll, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);

test('a serious violation and a warning are findings, also when SwiftLint exits 0', { skip: NO_STAND_IN }, () => {
  const faulty = replay('swift', 'faulty');
  assert.deepEqual([faulty.code, faulty.findings], [1, [['medium', 'Sources/Sample/Load.swift:4', 'force_try'], ['low', 'Sources/Sample/Load.swift:5', 'trailing_whitespace']]]);
  const warning = replay('swift', 'warning');
  assert.deepEqual([warning.code, warning.findings], [1, [['low', 'Sources/Sample/Load.swift:2', 'trailing_whitespace']]]);
});

test('clean code is 0: the files it read are named on the other stream', { skip: NO_STAND_IN }, () => {
  const r = replay('swift', 'clean');
  assert.deepEqual([r.code, r.item('swiftlint').status, r.unchanged], [0, 'clean', true]);
});

test('no Swift file, or no SwiftLint, cannot be told', () => {
  if (!NO_STAND_IN) assert.match(replay('swift', 'no-source').item('swiftlint').why, /No lintable files found/);
  const r = withoutTools('swift', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('swiftlint').why, /swiftlint is not on PATH/);
});

test('each recorded output is read the same on every platform', () => {
  assert.deepEqual(readAll('swift', 'swiftlint'), [['clean', 0, true, false], ['faulty', 2, true, false], ['warning', 1, true, false], ['no-source', 0, false, false]]);
});
