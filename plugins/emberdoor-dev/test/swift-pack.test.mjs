/** The Swift review pack (ROADMAP M104), on what SwiftLint really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, answerOf, readAll, replay, withoutTools } from './review-pack-helpers.mjs';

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

test('a rule with a dash is read, and a finding that cannot be read is counted as lost', { skip: NO_STAND_IN }, () => {
  assert.deepEqual(replay('swift', 'odd-rule').findings.map((f) => f[2]), ['no-first', 'no-first']);
  const lost = replay('swift', 'lost-line');
  assert.equal(lost.code, 2);
  assert.match(lost.item('swiftlint').why, /it counted 1 and 0 could be read/);
});

test('a configuration that writes a baseline is refused before SwiftLint starts', { skip: NO_STAND_IN }, () => {
  const r = replay('swift', 'baseline');
  assert.deepEqual([r.code, r.unchanged], [2, true]);
  assert.match(r.item('swiftlint').why, /was not started: \.swiftlint\.yml sets write_baseline/);
});

test('the configurations that use the network or write a file', () => {
  const at = (files) => answerOf('swift/check.mjs', ['settings'], typeof files === 'string' ? { '.swiftlint.yml': files } : files);
  for (const text of ['parent_config: https://example.test/a.yml\n', 'child_config: "https://example.test/a.yml" # ours\n', "parent_config:\n  'https://example.test/a.yml'\n", 'child_config:\n  - conf/a.yml\n  - https://example.test/a.yml\n']) {
    assert.match(String(at(text)), /which uses the network|has a form this check does not read/, text);
  }
  assert.match(String(at('check_for_updates: true\n')), /check_for_updates, which uses the network/);
  assert.match(String(at('{ write_baseline: b.json }\n')), /cannot be read here/);
  for (const text of ['  write_baseline: b.json\n', '!!str write_baseline: b.json\n', '&x write_baseline: b.json\n', '? write_baseline\n: b.json\n']) assert.match(String(at(text)), /cannot be read here/, text);
  for (const text of ['\ufeffwrite_baseline: b.json\n', 'disabled_rules: []\r\nwrite_baseline: b.json\r\n', "'write_baseline' : b.json\n"]) assert.match(String(at(text)), /sets write_baseline/, text);
  assert.match(String(at({ '.swiftlint.yml': 'parent_config: conf/p.yml\n', 'conf/p.yml': 'child_config: https://example.test/b.yml\n' })), /conf\/p\.yml takes its child_config from an address/);
  assert.match(String(at({ 'Pods/A/.swiftlint.yml': 'write_baseline: b.json\n' })), /Pods\/A\/\.swiftlint\.yml sets write_baseline/);
  assert.equal(at('# write_baseline: b.json\ndisabled_rules:\n  - todo\ncheck_for_updates: false\nbaseline: known.json\n'), true);
  assert.equal(at({ '.swiftlint.yml': 'parent_config: conf/p.yml\n', 'conf/p.yml': 'opt_in_rules:\n  - force_unwrapping\n' }), true);
  assert.match(String(at('parent_config: conf/none.yml\n')), /names conf\/none\.yml, which is not there/);
  for (const text of ['parent_config: ${WHERE}\n', 'child_config: "http\\u0073://example.test/a.yml"\n', 'child_config: conf\\a.yml\n', 'parent_config: *a\n', '--- { write_baseline: b.json }\n', '{\n  "write_baseline": "b.json"\n}\n']) assert.match(String(at(text)), /cannot be read here|a form this check does not read/, text);
});

test('no Swift file, or no SwiftLint, cannot be told', () => {
  if (!NO_STAND_IN) assert.match(replay('swift', 'no-source').item('swiftlint').why, /No lintable files found/);
  const r = withoutTools('swift', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('swiftlint').why, /swiftlint is not on PATH/);
});

test('each recorded output is read the same on every platform', () => {
  assert.deepEqual(readAll('swift', 'swiftlint'), [['clean', 0, true, false], ['faulty', 2, true, false], ['warning', 1, true, false], ['no-source', 0, false, false], ['odd-rule', 2, true, false], ['lost-line', 0, true, false]]);
});
