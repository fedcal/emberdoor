/** The Dart and Flutter review pack (ROADMAP M104), on what dart analyze really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, readAll, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);

test('errors and warnings are findings, each with its severity', { skip: NO_STAND_IN }, () => {
  const r = replay('flutter', 'faulty');
  assert.deepEqual([r.code, r.findings], [1, [
    ['medium', 'lib/a.dart:1', 'unused_import'], ['medium', 'lib/a.dart:4', 'unused_local_variable'], ['high', 'lib/a.dart:5', 'return_of_invalid_type'],
  ]]);
  assert.deepEqual(replay('flutter', 'warning').findings, [['medium', 'lib/a.dart:1', 'unused_import']]);
});

test('clean code is 0, and nothing of the project changed', { skip: NO_STAND_IN }, () => {
  const r = replay('flutter', 'clean');
  assert.deepEqual([r.code, r.item('support').status, r.item('analyze').status, r.unchanged], [0, 'clean', 'clean', true]);
});

test('a package that was not fetched is no defect of the code: it cannot be told', { skip: NO_STAND_IN }, () => {
  const r = replay('flutter', 'missing-package');
  assert.deepEqual([r.code, r.findings], [2, []]);
  assert.match(r.item('analyze').why, /package:http\/http\.dart/);
});

test('no Dart file: skipped, though the analyzer itself would say that it found no issue', () => {
  assert.equal(withoutTools('flutter', 'no-source').item('analyze').status, 'not-applicable');
});

test('without the Dart SDK the answer is could-not-measure', () => {
  const r = withoutTools('flutter', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('analyze').why, /dart is not on PATH/);
});

test('each recorded output is read the same on every platform', () => {
  assert.deepEqual(readAll('flutter', 'analyze'), [['clean', 0, true, false], ['faulty', 3, true, false], ['warning', 1, true, false], ['missing-package', 0, true, true]]);
});
