/**
 * Never `verified` in doubt (ROADMAP M94, after the third review): an exit code of 0 with no test in
 * sight, an edit no test that ran covers, and a tree that may have changed after the tests.
 * Each ends as `not-verified` with a warning that names what is missing; each has an honest twin.
 * What the fourth review changed is said at the test: a shown failure is refused, and so is a
 * stop that the gate before M94 refused.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { project, user, call, edit, sh, failed, stop, cleanUp, codeFor, CLAIM, NEUTRAL, SILENT } from './gate-harness.mjs';

after(cleanUp);

const GREEN = 'ℹ tests 3\nℹ pass 3\nℹ fail 0';
const BANNER = '\n> demo@1.0.0 test\n> true\n';
const inside = (root, file) => path.join(root, file);
/** A turn that edits `files` and then makes `calls`. */
function turn(message, files, calls, options = {}) {
  const root = project(options);
  return stop(root, message, [user('do it'), ...files.map((f) => edit(inside(root, f))), ...calls]);
}
const doubted = (r, pattern) => {
  assert.equal(r.state, 'not-verified', r.reason ?? 'the state');
  assert.equal(r.refused, false);
  assert.match(r.warning ?? '', pattern);
};
const verified = (r) => assert.equal(r.state, 'verified', r.reason ?? r.warning ?? '');

describe('1: an exit code of 0 is not enough when no test is in sight', () => {
  for (const [name, command, output] of [
    ['a stubbed script: only the banner of npm', 'npm test', BANNER], ['a script that prints nothing', 'npm test', SILENT],
    ['a script that prints words', 'npm test', 'all good'], ['a make target', 'make test', 'ok'], ['yarn', 'yarn test', 'Done in 0.10s.'],
    ['a script whose output went to a file', 'npm test > t.log 2>&1', SILENT],
  ]) {
    test(`not verified, ${name}: ${command}`, () => {
      doubted(turn(CLAIM, ['src/a.js'], [sh(command, output)]), /shows no test that ran/);
      doubted(turn(NEUTRAL, ['src/a.js'], [sh(command, output)]), /shows no test that ran/);
    });
  }
  test('a runner with no word about tests: refused under a claim, as the gate before M94 did, and doubted without one', () => {
    for (const output of [SILENT, 'INFO: Build completed successfully']) {
      const r = turn(CLAIM, ['src/a.c'], [sh('bazel test //...', output)]);
      assert.equal(r.refused, true);
      assert.match(r.why, /shows no test that ran/);
      doubted(turn(NEUTRAL, ['src/a.c'], [sh('bazel test //...', output)]), /shows no test that ran/);
    }
  });
  for (const [name, command, output] of [
    ['a summary the gate knows', 'npm test', GREEN], ['a count of its own', 'npm test', '12 tests passed'], ['PHPUnit', 'composer test', 'OK (5 tests, 10 assertions)'],
    ['minitest', 'make test', '5 runs, 10 assertions, 0 failures, 0 errors, 0 skips'], ['ctest', 'make test', '100% tests passed, 0 tests failed out of 5'],
    ['.NET', 'make test', 'Passed!  - Failed:     0, Passed:     5, Skipped:     0'], ['a log read back', 'npm test > t.log 2>&1; tail -20 t.log', GREEN],
    ['bazel, a target', 'bazel test //...', '//src:a_test                       PASSED in 0.3s\nINFO: Build completed successfully'], ['bazel, its count', 'bazel test //...', 'Executed 1 out of 1 test: 1 test passes.'],
    ['one ExUnit test', 'mix test', '1 test, 0 failures'], ['swift-testing', 'swift test', '✔ Test run with 3 tests passed after 0.001 seconds.'],
  ]) test(`verified, ${name}: ${command}`, () => verified(turn(CLAIM, [codeFor(command)], [sh(command, output)])));
  test('a run again that ends well settles an earlier failure, and verifies nothing', () => {
    doubted(turn(CLAIM, ['src/a.js'], [failed('npm test'), sh('npm test', BANNER)]), /shows no test that ran/);
    assert.equal(turn(CLAIM, ['src/a.js'], [failed('npm test'), sh('npm test', '4 tests passed, 1 failed')]).unproved, true);
  });
  test('beside a pass that shows its tests: a silent run takes nothing away, a shown failure is refused, a failure that may be a log line is doubted', () => {
    verified(turn(CLAIM, ['src/a.js'], [sh('make test', BANNER), sh('npm test', GREEN)]));
    assert.equal(turn(CLAIM, ['src/a.js'], [sh('npm test', GREEN), sh('make test', '4 tests passed, 1 failed')]).unproved, true);
    doubted(turn(CLAIM, ['src/a.js'], [sh('npm test', GREEN), sh('make test', '2 failed to connect')]), /`make test` exited 0 and its output speaks of a failure/);
  });
  test('the exit code is still recorded, and a failure is still refused', () => {
    const r = turn(CLAIM, ['src/a.js'], [sh('npm test', BANNER)]);
    assert.equal(r.receipt.commands.find((c) => c.kind === 'test').exitCode, 0);
    assert.equal(turn(CLAIM, ['src/a.js'], [failed('npm test')]).refused, true);
  });
});

describe('2: an edit that no test which ran covers', () => {
  const PY = sh('pytest -q', '3 passed in 0.10s');
  const NODE = sh('npm test', GREEN);
  test('only the tests of another stack ran: not verified, and the file is named', () => {
    const r = turn(CLAIM, ['api/x.py'], [NODE]);
    doubted(r, /`npm test` passed.*no test that ran covers api\/x\.py/);
    assert.ok(r.receipt.limitations.some((l) => l.includes('api/x.py')));
    doubted(turn(NEUTRAL, ['src/a.js'], [PY]), /covers src\/a\.js/);
    doubted(turn(NEUTRAL, ['server/Main.java'], [NODE]), /covers server\/Main\.java/);
  });
  test('the files that are covered are not named', () => {
    const r = turn(CLAIM, ['web/a.js', 'api/x.py'], [NODE]);
    doubted(r, /covers api\/x\.py/);
    assert.doesNotMatch(r.warning, /web\/a\.js/);
  });
  test('many files: three names and how many more', () => {
    doubted(turn(CLAIM, ['a.py', 'b.py', 'c.py', 'd.py', 'e.py'], [NODE]), /covers a\.py, b\.py, c\.py and 2 more/);
  });
  test('a directory of its own: the files outside it are named', () => {
    doubted(turn(CLAIM, ['api/a.js', 'web/b.js'], [sh('cd web && npm test', GREEN)]), /covers api\/a\.js/);
  });
  // A file of a language no stack knows was verified here until the fourth review (B4): it is not covered.
  test('honest twins: both stacks ran, a runner of no one language, a command the project declares', () => {
    verified(turn(CLAIM, ['web/a.js', 'api/x.py'], [NODE, PY]));
    verified(turn(CLAIM, ['web/a.js', 'api/x.py', 'db/schema.sql'], [sh('make test', '12 tests passed')]));
    doubted(turn(CLAIM, ['db/schema.sql'], [NODE]), /covers db\/schema\.sql/);
    verified(turn(CLAIM, ['api/x.py', 'db/schema.sql'], [NODE], { cfg: { verify: { profiles: { test: ['npm test'] } } } }));
  });
  test('ctest speaks for the languages CMake builds', () => {
    const CTEST = sh('ctest', '100% tests passed, 0 tests failed out of 5');
    for (const file of ['src/a.c', 'src/a.cpp', 'include/a.h']) verified(turn(CLAIM, [file], [CTEST]));
    doubted(turn(NEUTRAL, ['api/x.py'], [CTEST]), /covers api\/x\.py/);
  });
});

describe('3: the tree may have changed after the tests', () => {
  const RAN = sh('npm test', GREEN);
  const CHANGES = [
    'rm -rf src', 'rm -rf dist', 'rm -rf node_modules', 'rm -r $DIR', 'npm install left-pad', 'npm i', 'npm ci', 'npm uninstall left-pad', 'pnpm add x', 'yarn', 'pip install x', 'poetry add x', 'go get example.com/x',
    'cargo add serde', 'composer require a/b', 'bundle update', 'npm run gen', 'yarn gen', 'make docs', 'node scripts/gen.mjs', 'python3 tools/fix.py', 'python3 -m tools.fix', 'bash gen.sh', './gen.sh',
    'scripts/gen', 'npx some-codemod src', 'git submodule update --init', 'node /tmp/fix.mjs', '(npm install x)', 'npm audit fix', 'npm publish',
  ];
  for (const line of CHANGES) {
    test(`not verified after a pass, and verified before it: ${line}`, () => {
      doubted(turn(CLAIM, ['src/a.js'], [RAN, sh(line)]), /`npm test` passed, and .* ran after it and may have changed the tree/);
      verified(turn(CLAIM, ['src/a.js'], [sh(line), RAN]));
    });
  }
  // With `npm test` first, the count on the line could be the install's (fourth review, B3); a runner that prints its own summary is told apart.
  test('on the same line as the tests', () => {
    doubted(turn(CLAIM, ['src/a.js'], [sh('node --test && npm install left-pad', GREEN)]), /may have changed the tree/);
    doubted(turn(CLAIM, ['src/a.js'], [sh('npm test && npm install left-pad', GREEN)]), /shows no test that ran/);
  });
  test('the work of a subagent that started after the tests is not seen', () => {
    const agent = call('Agent', { prompt: 'refactor', subagent_type: 'x' }, 'done');
    doubted(turn(CLAIM, ['src/a.js'], [RAN, agent]), /a subagent ran after it and may have changed the tree/);
    verified(turn(CLAIM, ['src/a.js'], [agent, RAN]));
  });
  test('it says so for a turn that claims nothing in words, and a later run settles it', () => {
    doubted(turn(NEUTRAL, ['src/a.js'], [RAN, sh('npm install left-pad')]), /may have changed the tree/);
    verified(turn(CLAIM, ['src/a.js'], [RAN, sh('npm install left-pad'), sh('npm test', GREEN)]));
  });
  for (const line of [
    'git branch -f other HEAD~1', 'git commit -m x', 'git push', 'ls src', 'cat src/a.js', 'rm -rf /tmp/emberdoor-x', 'mkdir -p out', 'npm run lint', 'npx eslint .', 'npm ls', 'npm view x version', 'pip list', 'go env',
    'node --version', 'node --check src/a.js', 'gh pr view 1', 'cd /tmp && npm install x',
  ]) test(`verified all the same: ${line}`, () => verified(turn(CLAIM, ['src/a.js'], [RAN, sh(line)])));
  test('an edit the gate can name leaves the pass stale, and that is no doubt', () => {
    assert.equal(turn(CLAIM, ['src/a.js'], [RAN, sh('rm src/a.js')]).unproved, true);
    assert.equal(turn(CLAIM, ['src/a.js'], [RAN, sh('git merge other')]).unproved, true);
  });
});
