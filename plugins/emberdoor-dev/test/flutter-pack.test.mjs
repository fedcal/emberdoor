/** The Dart and Flutter review pack (ROADMAP M104), on what dart analyze really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { analysed, plugins, readOptions } from '../scripts/flutter/exclusions.mjs';
import { cleanUp, project } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, readAll, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);

test('errors and warnings are findings, each with its severity', { skip: NO_STAND_IN }, () => {
  const r = replay('flutter', 'faulty');
  assert.deepEqual([r.code, r.findings], [1, [
    ['medium', 'lib/a.dart:1', 'unused_import'], ['medium', 'lib/a.dart:4', 'unused_local_variable'], ['high', 'lib/a.dart:5', 'return_of_invalid_type'],
  ]]);
  assert.deepEqual(replay('flutter', 'warning').findings, [['medium', 'lib/a.dart:1', 'unused_import']]);
});

test('infos are findings too, though the analyzer exits 0', { skip: NO_STAND_IN }, () => {
  const r = replay('flutter', 'infos');
  assert.deepEqual([r.code, r.findings], [1, [['low', 'lib/a.dart:2', 'non_constant_identifier_names'], ['low', 'lib/a.dart:3', 'avoid_print']]]);
});

test('an analyzer plugin is refused before the analyzer starts', { skip: NO_STAND_IN }, () => {
  const r = replay('flutter', 'plugin');
  assert.deepEqual([r.code, r.findings], [2, []]);
  assert.match(r.item('analyze').why, /was not started: analysis_options\.yaml names an analyzer plugin/);
});

test('a plugin is found where it can stand', () => {
  const at = (files, dir = '.') => plugins(path.join(project(typeof files === 'string' ? { 'analysis_options.yaml': files } : files), dir)).unknown.join('; ');
  for (const text of ['plugins:\n  odd: ^1.0.0\n', 'analyzer:\n  plugins:\n    - odd\n', '"plugins" :\n  odd: any\n']) assert.match(at(text), /names an analyzer plugin/, text);
  const named = 'plugins:\n  odd: any\n';
  assert.match(at({ 'analysis_options.yaml': 'include: conf/base.yaml\n', 'conf/base.yaml': named }), /conf\/base\.yaml names an analyzer plugin/);
  assert.match(at({ 'analysis_options.yaml': named, 'pkgs/a/pubspec.yaml': '' }, 'pkgs/a'), /\.\.\/\.\.\/analysis_options\.yaml names/);
  assert.match(at('include: package:lints/all.yaml\n'), /it is not known whether an analyzer plugin is named/);
  const inside = '\n  plugins:\n    - odd\n';
  for (const text of ['analyzer: { plugins: [odd] }\n', '{ plugins: { odd: any } }\n', '"plug\\u0069ns":\n  odd: any\n', `analyzer: &a${inside}`, `analyzer: !!map${inside}`, 'x: &a\n  plugins: [odd]\nanalyzer: *a\n', 'analyzer: {\n  plugins: [odd]\n}\n', 'analyzer:\n  <<: *a\n', '{\n  "plugins": { "odd": "any" }\n}\n', '--- { plugins: { odd: any } }\n', '--- {\n  plugins: { odd: any } }\n']) {
    assert.match(at(text), /not known whether an analyzer plugin/, text);
  }
  assert.equal(at('# plugins:\nanalyzer:\n  errors:\n    todo: ignore\nlinter:\n  rules: [avoid_print]\n'), '');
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

test('a project that excludes every file is not clean, though the analyzer says so', { skip: NO_STAND_IN }, () => {
  const r = replay('flutter', 'all-excluded');
  assert.deepEqual([r.code, r.findings, r.item('analyze').status], [2, [], 'clean']);
  assert.match(r.item('analysed').why, /excludes every Dart file \(1\)/);
});

/** Whether a file is left, for a project with lib/a.dart and lib/src/b.dart. */
const left = (options, more = {}) => {
  const { unknown } = analysed(project({ 'lib/a.dart': '', 'lib/src/b.dart': '', '.dart_tool/c.dart': '', 'analysis_options.yaml': options, ...more }));
  return unknown.length ? unknown.join('; ') : true;
};

test('the exclusions are read as Dart 3.14.5 reads them', () => {
  const none = /excludes every Dart file \(2\)/;
  for (const list of ['[lib]', '[lib/]', '["lib/*"]', '\n    - "**/*.dart"', '\n  - "**.dart" # all', '["**"]', '["lib/{a,src/b}.dart"]', '[\n    lib/a.dart,\n    lib/src/*.dart\n  ]']) {
    assert.match(String(left(`# options\nanalyzer:\n  errors:\n    todo: ignore\n  exclude: ${list}\nlinter:\n  rules: []\n`)), none, list);
  }
  for (const list of ['[./lib/**]', '[lib/a.dart]', '["lib/*.dart"]', '["test/**"]', '[]']) assert.equal(left(`analyzer:\n  exclude: ${list}\n`), true, list);
  assert.equal(left('# analyzer:\n#   exclude: ["**"]\nlinter:\n  rules: []\n'), true);
  assert.equal(left('{}\n', { 'analysis_options.yaml': '' }), true);
});

test('an included file counts, and its patterns start at the folder of the first', () => {
  const base = (pattern) => ({ 'conf/base.yaml': `analyzer:\n  exclude: [${pattern}]\n` });
  assert.match(String(left('include: conf/base.yaml\nanalyzer:\n  exclude: [test/**]\n', base('lib/**'))), /every Dart file/);
  assert.match(String(left('include:\n  - conf/base.yaml\n', base('lib/**'))), /every Dart file/);
  assert.equal(left('include: conf/base.yaml\n', base('../lib/**')), true);
  const lints = { '.dart_tool/package_config.json': { packages: [{ name: 'lints', rootUri: '../deps/lints', packageUri: 'lib/' }] }, 'deps/lints/lib/all.yaml': 'analyzer:\n  exclude: ["lib/**", "deps/**"]\n' };
  assert.match(String(left('include: package:lints/all.yaml\n', lints)), /every Dart file/);
});

test('an exclusion that cannot be read is not taken for none', () => {
  assert.match(String(left('include: package:lints/all.yaml\n')), /package:lints\/all\.yaml is included and was not found/);
  assert.match(String(left('include: base.yaml\n')), /base\.yaml is included and is not there/);
  for (const text of ['analyzer: { exclude: ["lib/**"] }\n', 'analyzer:\n  exclude: &x\n    - lib/**\n', 'analyzer:\n  "exclude" : *x\n']) assert.match(String(left(text)), /has a form this check does not read/, text);
  assert.deepEqual(readOptions('analyzer:\n  exclude: lib/**\n').exclude, ['lib/**']);
});

test('without the Dart SDK the answer is could-not-measure', () => {
  const r = withoutTools('flutter', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('analyze').why, /dart is not on PATH/);
});

test('each recorded output is read the same on every platform', () => {
  assert.deepEqual(readAll('flutter', 'analyze'), [['clean', 0, true, false], ['faulty', 3, true, false], ['warning', 1, true, false], ['missing-package', 0, true, true], ['all-excluded', 0, true, false], ['infos', 2, true, false]]);
});
