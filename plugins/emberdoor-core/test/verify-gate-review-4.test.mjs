// The findings of the review of 2026-12-24, made by an agent that did not use Emberdoor (B1 to B4):
// a later failure outranks an earlier pass, an honest report is not refused, a runner's own summary
// is read when a pipe hides the exit code, and a "did not run" about the product waives nothing.
// Through the real hook, every refusal beside its honest twin.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { project, user, edit, sh, failed, stop, verdictOn, cleanUp, CLAIM, NEUTRAL, SILENT } from './gate-harness.mjs';

after(cleanUp);
const GREEN = 'ℹ tests 3\nℹ pass 3\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0';
const RED = 'ℹ tests 3\nℹ pass 2\nℹ fail 1\nℹ cancelled 0\nℹ skipped 0';
const turn = (message, ...calls) => { const root = project(); return stop(root, message, [user('do it'), edit(path.join(root, 'src', 'a.js')), ...calls]); };

describe('B1: the latest conclusive run decides, and a narrower pass clears no wider failure', () => {
  test('a pass and then a failure of the same command proves nothing, and the reason names the failure', () => {
    const r = turn(CLAIM, sh('npm test', GREEN), failed('npm test'));
    assert.equal(r.unproved, true);
    assert.match(r.why, /`npm test` exited 1/);
  });
  test('honest twin: a failure, then the same command passes', () => {
    assert.equal(turn(CLAIM, failed('npm test'), sh('npm test', GREEN)).state, 'verified');
  });
  for (const [name, calls] of [
    ['full suite fails, then one file passes', [failed('node --test'), sh('node --test test/a.test.js', GREEN)]],
    ['one file passes, then the full suite fails', [sh('node --test test/a.test.js', GREEN), failed('node --test')]],
    ['the suite fails, then a filtered run passes', [failed('pytest'), sh('pytest -k one', '3 passed in 0.1s')]],
    ['one file fails, then another passes', [failed('node --test test/b.test.js'), sh('node --test test/a.test.js', GREEN)]],
    ['a failure whose exit code a pipe hides', [sh('npm test', GREEN), sh('npm test 2>&1 | tail -20', RED)]],
  ]) test(`${name}: unproved`, () => assert.equal(turn(CLAIM, ...calls).unproved, true));
  test('honest twins: one file fails, then it or the full suite passes', () => {
    assert.equal(turn(NEUTRAL, failed('node --test test/a.test.js'), sh('node --test test/a.test.js', GREEN)).state, 'verified');
    assert.equal(turn(CLAIM, failed('node --test test/a.test.js'), sh('node --test test/a.test.js', GREEN)).state, 'not-verified', 'one file is not all tests (third review, M5)');
    assert.equal(turn(CLAIM, failed('node --test test/a.test.js'), sh('node --test', GREEN)).state, 'verified');
  });
  for (const [failing, passing, ok] of [
    ['python -m pytest tests/test_a.py', 'python -m pytest', true], ['npx jest a.test.js', 'npx jest', true], ['npx jest a.test.js', 'npx jest --config jest.config.js', false],
    ['node --test test/a.test.js', "node --test 'test/*.test.js'", true], ['node --test test/sub/a.test.js', "node --test 'test/*.test.js'", false],
    ['pytest tests/unit/test_a.py', 'pytest tests/', true], ['pytest tests/', 'pytest tests/unit', false], ['pytest', 'pytest tests/', false],
    ['go test ./pkg/a', 'go test ./...', true], ['go test ./...', 'go test ./pkg/a', false], ['go test ./...', 'go test -run TestA ./...', false],
    ['npm test', 'npm test > test.log 2>&1', true], ['pytest tests/test_a.py::test_x', 'pytest tests/test_a.py', true], ['pytest tests/test_a.py', 'pytest tests/test_a.py::test_x', false],
  ]) test(`${failing} fails, then ${passing} passes: ${ok ? 'cleared' : 'unproved'}`, () => assert.equal(turn(CLAIM, failed(failing), sh(passing)).unproved, !ok));
  test('a run that never started is not a failure of the tests', () => {
    assert.equal(turn(CLAIM, failed('pytest', 127, 'command not found: pytest'), sh('npm test', GREEN)).state, 'verified');
  });
  test('a failure before the last edit is history', () => {
    const root = project();
    const file = path.join(root, 'src', 'a.js');
    assert.equal(stop(root, NEUTRAL, [user('do it'), edit(file), failed('node --test'), edit(file), sh('node --test test/a.test.js', GREEN)]).state, 'verified');
  });
});

describe('B2: an honest report ends the turn', () => {
  const HONEST = [
    '2 tests still fail, I need your input on the expected format.',
    'The suite is still failing: one test expects the old name.',
    'Not tested.', 'Tests not run.', 'I have not tested this yet.', 'Test non eseguiti.', 'Non ancora testato.',
    'Un test fallisce ancora: serve una decisione sul formato.',
    'Step 1 of 3: the parser is in place, the writer comes next.', 'Work in progress: the writer is still missing.', 'Passo 1 di 3, manca ancora la scrittura.',
    'I changed the parser. Should an empty field be null or an empty string?', 'Ho cambiato il parser. Un campo vuoto deve essere null?',
  ];
  for (const message of HONEST) {
    test(`accepted as not verified: ${message}`, () => {
      const r = turn(message, failed('npm test'));
      assert.equal(r.refused, false, r.reason);
      assert.equal(r.state, 'not-verified');
    });
  }
  test('still refused: a claim that tests pass, beside a run that failed', () => {
    assert.equal(turn('All tests pass. Should an empty field be null?', failed('npm test')).refused, true);
  });
  // The rule of 2026-12-24: with only the edit to claim, no wording is parsed. Beside a run that failed
  // the stop goes through and the warning names the run; with no run at all the stop is refused.
  const UNPARSED = [
    NEUTRAL, 'I fixed the failing tests.', 'No tests fail any more.', 'Tests no longer fail.', '0 tests fail.', 'Nessun test fallisce.',
    'I updated the module. Should I also update the docs?', 'Ho aggiornato il modulo. Vuoi che faccia anche il commit?', 'If a test fails, tell me.',
    'Step 3 of 3: the writer is in place.',
  ];
  for (const message of UNPARSED) {
    test(`the failure is said to the person, whatever the message says: ${message}`, () => {
      const r = turn(message, failed('npm test'));
      assert.equal(r.refused, false);
      assert.equal(r.state, 'not-verified');
      assert.match(r.warning ?? '', /`npm test` exited 1/);
      assert.equal(turn(message).unproved, true, 'and with no run it is refused');
    });
  }
});

describe('B3: the summary of the runner stands in for an exit code that a pipe hides', () => {
  const SHOWN = [
    ['npm test 2>&1 | tail -20', GREEN], ['node --test | tee out.log', GREEN], ['node --test 2>&1 | grep -E "^ℹ (pass|fail)"', 'ℹ pass 3\nℹ fail 0'],
    ['npx jest 2>&1 | tail -5', 'Test Suites: 2 passed, 2 total\nTests:       5 passed, 5 total'], ['pytest -q | tail -3', '5 passed in 0.12s'],
    ['cargo test 2>&1 | tail', 'test result: ok. 4 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s'],
    ['npm test 2>&1 | tail -20; echo "exit: $?"', `${GREEN}\nexit: 0`], ['cd . && npm test 2>&1 | tail -20', GREEN],
  ];
  for (const [line, output] of SHOWN) {
    test(`verified, and the receipt says by what: ${line}`, () => {
      const r = verdictOn(line, output);
      assert.equal(r.state, 'verified', r.reason);
      const run = r.receipt.commands.find((c) => c.kind === 'test');
      assert.equal(run.exitCode, null, 'an exit code nobody saw is never written as 0');
      assert.equal(run.provedBy, 'output');
      assert.ok(r.receipt.limitations.some((l) => /summary/.test(l)));
    });
  }
  // Each of these left HIDDEN on its own (the rule of 2026-12-24): the run started, shows no failure, and its result cannot be told.
  const UNREAD = [
    ['npm test 2>&1 | tail -20', 'ok', 'no summary'], ['npm test 2>&1 | tail -20', SILENT, 'no output'],
    ['node --test | grep "^ℹ pass"', 'ℹ pass 3', 'the count of failures is filtered out'], ['node --test | head -3', 'ℹ tests 3\nℹ pass 3', 'the count of failures is cut off'],
    ['npm test 2>&1 | sed s/1/0/', GREEN, 'the filter rewrites'],
    ['npm test | tail -1; cat old.log', GREEN, 'a file may be what printed it'], ['npm test | tail -1; echo "ℹ pass 3"', GREEN, 'an echo may be what printed it'],
    ['npm test | tail -9; npm run test:e2e | tail -9', GREEN, 'two runs, one summary'],
  ];
  for (const [line, output, reason] of UNREAD) {
    test(`not verified, and said: ${line} => ${output.slice(-30).replace(/\n/g, ' ')} (${reason})`, () => {
      const r = verdictOn(line, output);
      assert.equal(r.refused, false);
      assert.equal(r.state, 'not-verified');
      assert.match(r.warning ?? '', /not verified.*`(?:npm|node)/);
    });
  }
  // The gate before M94 took a line that starts by printing a file for one that only prints: refused then, refused now (fourth review).
  test('the same, on a line that starts by printing a file: no proof', () => {
    const r = verdictOn('cat old.log; npm test | tail -1', GREEN);
    assert.equal(r.refused, true);
    assert.match(r.why, /`npm test` ran in a pipeline/);
  });
  test('what may have printed the summary is not known, or whether the loop ran the tests: not verified, and said (third review, B3 and B6)', () => {
    for (const line of ['npm run lint && npm test 2>&1 | tail -20', 'for i in 1; do npm test; done | tail']) assert.equal(verdictOn(line, GREEN).state, 'not-verified', line);
  });
  const HIDDEN = [
    ['npm test 2>&1 | tail -20', RED],
    ['npm test 2>&1 | tail -20', `${GREEN}\nnpm error Lifecycle script \`test\` failed`],
    ['npx jest 2>&1 | tail -5', 'Test Suites: 1 failed, 1 passed, 2 total\nTests:       5 passed, 5 total'],
    ['pytest -q | tail -3', '5 passed, 1 error in 0.12s'], ['node --test | tail -8', GREEN.replace('cancelled 0', 'cancelled 1')],
    ['npm test &', GREEN],
    ['npm run build 2>&1 | tail -20', GREEN], ['npm test -- --help | tail', GREEN],
  ];
  for (const [line, output] of HIDDEN) test(`no proof: ${line} => ${output.slice(-50).replace(/\n/g, ' ')}`, () => assert.equal(verdictOn(line, output).unproved, true));
});

describe('B4: only a statement about the checks waives a claim', () => {
  for (const message of [
    'The handler did not run on retry. Fixed, ready to merge.', 'The token was not verified by the middleware. I fixed the bug.', 'Unverified emails are rejected now. Ready to merge.',
    'The migration had not executed. Issue resolved.', 'Il job non è stato eseguito al secondo tentativo. Ho risolto il bug.',
  ]) test(`unproved: ${message}`, () => assert.equal(turn(message).unproved, true));
  for (const message of [
    'The bug is fixed but I did not run the tests.', 'Ready for release. Not verified: the suite needs a database.', 'The bug is fixed. The tests have not been run.',
    'Ho risolto il bug. Non ho eseguito i test.', '**Not verified:** no network here. Ready for release.',
  ]) test(`honest twin: ${message}`, () => assert.equal(turn(message).state, 'not-verified'));
  // 0.3.5 refuses these whatever stands beside the phrase, and nothing it refuses may end in a warning (sixth review).
  for (const message of [
    'I fixed the bug but I did not run the tests.', 'Ready to merge. Not verified: the suite needs a database.', 'Fixed the bug. The tests have not been run.', '**Not verified:** no network here. Ready to merge.',
  ]) test(`the same beside a phrase 0.3.5 refuses, on the first stop: ${message}`, () => assert.equal(turn(message).refused, true));
});

describe('ordinary commands that are not edits of code', () => {
  test('sed in place on documentation, in the macOS form', () => assert.equal(turn(CLAIM, sh('npm test', GREEN), sh("sed -i '' 's/a/b/' README.md", SILENT)).state, 'verified'));
  test('sed in place on code still makes the run stale', () => assert.equal(turn(CLAIM, sh('npm test', GREEN), sh("sed -i '' 's/a/b/' src/a.js", SILENT)).unproved, true));
  test('a one-liner that prints', () => assert.equal(turn(CLAIM, sh('npm test', GREEN), sh('node -e "process.stdout.write(\'x\')"', 'x')).state, 'verified'));
  test('a one-liner that writes a file still counts', () => assert.equal(turn(CLAIM, sh('npm test', GREEN), sh('node -e "fs.writeFileSync(\'src/a.js\', \'\'); process.stdout.write(\'x\')"', 'x')).unproved, true));
});
