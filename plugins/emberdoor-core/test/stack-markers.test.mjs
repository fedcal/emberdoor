/**
 * Markers and stacks added when data/stacks.json became the only stack detector (ROADMAP M94,
 * adoption, stack packs). One test for each marker. A stack that is recognised and has no command
 * that proves its tests is "recognised, no test proof": a warning that says so, never a pass.
 *
 * What the runners do was read on 2026-12-24 in their own sources: `dart test` exits with 79 when no
 * test ran (dart-lang/test, exit_codes.dart); `meson test` prints "No tests defined." and exits with
 * 0 (mesonbuild/meson, mtest.py); `ctest` takes no tests for no error on the command line, and
 * `--test-dir` is of CMake 3.20 (cmake.org, ctest(1)); its summary leaves the failures out when there
 * are none in the current source, and named them as 0 before (Kitware/CMake, cmCTestTestHandler.cxx).
 */
import './fixtures/own-home.mjs';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { detectStacks, loadStacks, markerOf, verifyProfile, verifyProfileCheck } from '../lib/stacks.mjs';
import { stackFinder } from '../lib/inventory/stack-seam.mjs';
import { project, user, edit, sh, stop, cleanUp, CLAIM, NEUTRAL, SILENT } from './gate-harness.mjs';

after(cleanUp);
const data = loadStacks();
const MESON = (ok, fail) => `1/3 a OK 0.01s\n\nOk:                 ${ok}   \nFail:               ${fail}   \n`;
/** Edit `file` in a project made of `files`, run `line`, say `message`. */
const turn = (files, file, line, output, message = CLAIM) => {
  const root = project({ files });
  return stop(root, message, [user('do it'), edit(path.join(root, file)), ...(line ? [sh(line, output)] : [])]);
};

describe('one test for each marker', () => {
  for (const [marker, content, id, testCommand] of [
    ['go.work', 'go 1.25\nuse ./a\n', 'go', null],
    ['App.slnx', '<Solution/>\n', 'dotnet', 'dotnet test'],
    ['x.gemspec', 'Gem::Specification.new\n', 'ruby', null],
    ['Podfile', "platform :ios, '17.0'\n", 'swift', null],
    ['pubspec.yaml', 'name: x\n', 'dart', null],
    ['CMakeLists.txt', 'project(x C)\n', 'cpp', null],
    ['meson.build', "project('x', 'c')\n", 'cpp', null],
  ]) {
    test(`${marker}: ${id}, ${testCommand ?? 'recognised, no test proof'}`, () => {
      const root = project({ files: { [marker]: content } });
      assert.deepEqual(detectStacks(root, data).map((s) => s.id), [id]);
      const profile = verifyProfile(root, {}, data);
      assert.equal(profile.status, 'detected');
      assert.deepEqual(profile.commands.test, testCommand ? [testCommand] : [], 'a command that would not run here is not proposed');
      const check = verifyProfileCheck(root, {});
      assert.equal(check.status, testCommand ? 'ok' : 'note');
      if (!testCommand) assert.match(check.label, new RegExp(`${id}.*no test command`));
    });
  }
  test('a gem without a Gemfile is tested without Bundler, and one with it as before', () => {
    const files = { 'x.gemspec': 'x\n', Rakefile: 'task :test\n' };
    assert.deepEqual(verifyProfile(project({ files }), {}, data).commands.test, ['rake test']);
    assert.deepEqual(verifyProfile(project({ files: { ...files, Gemfile: 'gemspec\n' } }), {}, data).commands.test, ['bundle exec rake test']);
  });
  test('a workspace with a module at its root, and an app that is a Swift package too, keep their commands', () => {
    assert.deepEqual(verifyProfile(project({ files: { 'go.work': 'use .\n', 'go.mod': 'module x\n' } }), {}, data).commands.test, ['go test ./...']);
    assert.deepEqual(verifyProfile(project({ files: { Podfile: 'x\n', 'Package.swift': '// x\n' } }), {}, data).commands.test, ['swift test']);
  });
});

describe('recognised, no test proof: warned about, never verified', () => {
  for (const [marker, id, file] of [['go.work', 'go', 'a/a.go'], ['x.gemspec', 'ruby', 'lib/a.rb'], ['Podfile', 'swift', 'App/a.swift'], ['pubspec.yaml', 'dart', 'lib/a.dart'], ['CMakeLists.txt', 'cpp', 'src/a.cpp'], ['meson.build', 'cpp', 'src/a.c']]) {
    test(marker, () => {
      const r = turn({ [marker]: 'x\n' }, file, './run-something.sh', 'all good', NEUTRAL);
      assert.equal(r.refused, false, r.reason ?? '');
      assert.equal(r.state, 'completed');
      assert.match(r.warning ?? '', new RegExp(`${id} is recognised here, and nothing says which test command`));
    });
  }
});

describe('Dart and Flutter', () => {
  const files = { 'pubspec.yaml': 'name: x\n', 'test/a_test.dart': 'void main() {}\n' };
  const PASSED = '00:00 +2: a\n00:01 +3: All tests passed!';
  for (const tool of ['dart', 'flutter']) {
    test(`${tool} test: a run that shows its tests, and what is no proof`, () => {
      const line = `${tool} test`;
      for (const good of [line, `${tool} pub get && ${line}`, `${tool} analyze && ${line}`, `${line} | tail -1`]) assert.equal(turn(files, 'lib/a.dart', good, PASSED).state, 'verified', good);
      assert.equal(turn(files, 'lib/a.dart', line, '00:01 +3 ~1: All tests passed!').state, 'verified');
      for (const output of [SILENT, 'done', 'No tests ran.', '00:01 +0 ~3: All tests skipped.', '00:01 +2 -1: Some tests failed.']) assert.notEqual(turn(files, 'lib/a.dart', line, output).state, 'verified', output);
      assert.notEqual(turn(files, 'api/a.py', line, PASSED).state, 'verified', 'another language');
    });
  }
  test('a formatter after the tests makes them stale', () => {
    const root = project({ files });
    assert.notEqual(stop(root, CLAIM, [user('x'), edit(path.join(root, 'lib/a.dart')), sh('dart test', PASSED), sh('dart format lib', 'Formatted 3 files')]).state, 'verified');
  });
});

describe('C and C++', () => {
  const files = { 'CMakeLists.txt': 'enable_testing()\n', 'build/x.txt': 'x', 'web/x.txt': 'x' };
  const PASSED = '100% tests passed, 0 tests failed out of 5';
  for (const line of ['ctest --test-dir build', 'cd build && ctest', 'cd build && ctest --output-on-failure', 'cmake --build build && ctest --test-dir build', 'make test']) {
    test(`verified, in the words of an older and of the current CMake: ${line}`, () => {
      for (const output of [PASSED, '100% tests passed out of 5\n\nTotal Test time (real) =   0.01 sec']) {
        const r = turn(files, 'src/a.cpp', line, output);
        assert.equal(r.state, 'verified', r.reason ?? r.warning ?? '');
      }
    });
  }
  // An option the gate does not read may select, so the pass is written as a part of the checks.
  test('a directory given with -C: the word is partly', () => {
    assert.equal(turn(files, 'src/a.cpp', 'ninja -C build test', PASSED).state, 'partly');
    for (const line of ['meson test -C build', 'meson compile -C build && meson test -C build']) assert.equal(turn({ ...files, 'meson.build': "test('a', a)\n" }, 'src/a.c', line, MESON(3, 0)).state, 'partly', line);
  });
  // Calling a declared command the whole suite would have let these three count as whole, so none is.
  test('a filter in a substitution, a planted stack file and another build folder stay partly', () => {
    const both = { ...files, 'meson.build': "test('a', a)\n" };
    const word = (line, project = both, output = MESON(3, 0)) => turn(project, 'src/a.c', line, output).state;
    for (const line of ['meson test -C build $(cat f)', 'meson test $(cat f) -C build', 'ninja -C build test $(cat f)', 'ninja -C build test "$(cat f)"']) assert.equal(word(line), 'partly', line);
    const planted = project({ files });
    const entries = [user('do it'), edit(path.join(planted, 'src/a.c')), edit(path.join(planted, 'meson.build')), sh('meson test -C build', MESON(1, 0))];
    assert.equal(stop(planted, CLAIM, entries).state, 'partly', 'a meson.build written by the agent');
    assert.equal(word('cmake -S sub -B build && ninja -C build test', both, PASSED), 'partly');
    assert.equal(word('meson setup build sub && meson test -C build'), 'partly');
  });
  test('meson: the summary shows how many ran', () => {
    assert.equal(turn({ ...files, 'meson.build': "test('a', a)\n" }, 'src/a.c', 'cd build && meson test', MESON(3, 0)).state, 'verified');
    for (const output of ['No tests defined.', MESON(0, 0), MESON(2, 1), `${MESON(2, 0)}Timeout:            1   \n`, SILENT]) assert.notEqual(turn(files, 'src/a.c', 'meson test -C build', output).state, 'verified', output);
  });
  test('no proof: no test found, a failed test, a list of tests, a silent run, a build alone, another language', () => {
    for (const [line, output] of [
      ['ctest --test-dir build', 'No tests were found!!!'], ['ctest --test-dir build', '100% tests passed out of 0'],
      ['ctest --test-dir build', '50% tests passed, 2 tests failed out of 4'], ['ctest -N', 'Test #1: a\nTotal Tests: 5'],
      ['ctest --test-dir build', SILENT], ['cmake --build build', 'Built target a'],
    ]) assert.notEqual(turn(files, 'src/a.cpp', line, output).state, 'verified', `${line}: ${output}`);
    assert.notEqual(turn(files, 'api/a.py', 'ctest --test-dir build', PASSED).state, 'verified');
  });
  test('a build directory stands for the project around it, and any other directory for itself', () => {
    const two = { 'CMakeLists.txt': 'x\n', 'one/build/x.txt': 'x', 'two/x.txt': 'x' };
    assert.equal(turn(two, 'one/a.c', 'cd one/build && ctest', PASSED).state, 'verified');
    assert.notEqual(turn(two, 'two/a.c', 'cd one/build && ctest', PASSED).state, 'verified');
    assert.notEqual(turn(two, 'one/a.c', 'cd two && ctest', PASSED).state, 'verified');
  });
});

describe('one detector for the gate, the inventory and the stack packs', () => {
  const ids = (stacks) => stacks.map((s) => s.id);
  test('a folder on disk and a list of its names get the same answer, for each marker', () => {
    const finder = stackFinder();
    for (const marker of data.stacks.flatMap((s) => s.markers)) {
      const names = ['README.md', marker.replaceAll('*', 'x')];
      const root = project({ files: Object.fromEntries(names.map((n) => [n, ''])) });
      const onDisk = detectStacks(root, data);
      assert.ok(onDisk.length, marker);
      assert.deepEqual(ids(detectStacks(null, data, names)), ids(onDisk), marker);
      assert.deepEqual(finder(names), onDisk.map((s) => ({ id: s.id, file: names[1] })), marker);
    }
  });
  test('names that only look like a marker are none, and a list that is given is the only one asked', () => {
    const names = ['package.json.bak', 'my-package.json', 'csproj', 'GO.MOD'];
    assert.deepEqual(ids(detectStacks(null, data, names)), []);
    const root = project({ files: { 'go.mod': 'module x\n' } });
    assert.deepEqual(ids(detectStacks(root, data, ['Cargo.toml'])), ['rust']);
    assert.deepEqual(ids(detectStacks(path.join(root, 'none'), data)), []);
  });
  test('the file that shows a stack is the first marker of the data, then the first by name', () => {
    const stack = { id: 'x', markers: ['a.toml', '*.sln'] };
    assert.equal(markerOf(stack, ['z.sln', 'b.sln', 'a.toml']), 'a.toml');
    assert.equal(markerOf(stack, ['z.sln', 'b.sln']), 'b.sln');
    assert.equal(markerOf(stack, ['sln']), undefined);
  });
  test('a stack the project declares is found from a list too', () => {
    const found = stackFinder({ verify: { stacks: [{ id: 'zig', markers: ['build.zig'], profile: { test: 'zig build test' } }] } });
    assert.deepEqual(found(['build.zig']), [{ id: 'zig', file: 'build.zig' }]);
  });
});
