/**
 * The fourth review of the completion gate (ROADMAP M94): ways a turn was called `verified` without
 * proof. `verified` needs positive proof; absence or contradiction blocks. A failure shown anywhere
 * outranks any count, a count counts only from the command that ran the tests, and the exit code of
 * the runtime outranks a printed one. What the gate before M94 refused stays refused.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { project, user, say, call, edit, sh, failed, stop, notification, runHook, writeTranscript, cleanUp, CLAIM, NEUTRAL, SILENT } from './gate-harness.mjs';

after(cleanUp);

const GREEN = 'ℹ tests 3\nℹ pass 3\nℹ fail 0';
const turn = (message, file, ...calls) => {
  const root = project();
  return stop(root, message, [user('do it'), ...(file ? [edit(path.join(root, file))] : []), ...calls]);
};
const verified = (r, what = '') => assert.equal(r.state, 'verified', `${what} ${r.reason ?? r.warning ?? ''}`);
const refused = (r, pattern) => { assert.equal(r.refused, true, `not refused: ${r.state} ${r.warning ?? ''}`); if (pattern) assert.match(r.reason, pattern); };
/** Nothing backs the work; the reason is that of the refusal or of the warning. */
const unproved = (r, re) => { assert.equal(r.unproved, true, `${r.state} ${r.warning ?? ''}`); if (re) assert.match(r.reason ?? r.warning ?? '', re); };
const doubted = (r, pattern) => { assert.equal(r.state, 'not-verified', r.reason ?? 'verified'); assert.match(r.warning ?? '', pattern); };

describe('B1: a failure shown anywhere wins over any count', () => {
  for (const [command, output] of [
    ['npm test', 'Ran 5 tests in 0.1s\n\nFAILED (failures=1)'], ['npm test', 'ok 1 - a\nnot ok 2 - b'], ['npm test', '3 tests passed\nfailed: 2'], ['npm test', 'Passed: 3\nFailed: 2'],
    ['npm test', 'Test Suites: 1 failed, 1 passed, 2 total\nTests:       5 passed, 5 total'], ['npm test', '3 passed\nnpm ERR! Test failed'], ['make test', '3 passed\nmake: [test] Error 1 (ignored)'],
    ['npm test', '4 tests passed, 1 failed'], ['npm test', `boom\n--- FAIL: TestA (0.00s)\n${GREEN}`], ['pytest', '3 passed, 1 error in 0.1s'], ['npx jest', 'FAIL src/a.test.js\nTests:       5 passed, 5 total'],
    ['npm test 2>&1 | tail -20', `not ok 2 - b\n${GREEN}`], ['npm test > t.log 2>&1; echo "EXIT $?"; tail -5 t.log', 'EXIT 0\n3 tests passed\nfailed: 2'],
    ['npm test', '\u001b[31m1 failed\u001b[39m, \u001b[32m3 passed\u001b[39m'], ['npm test', '3 passed\nError: 1 test did not finish'],
  ]) {
    const file = command === 'pytest' ? 'src/a.py' : 'src/a.js';
    test(`${command}: ${JSON.stringify(output)}`, () => {
      unproved(turn(CLAIM, file, sh(command, output)));
      assert.notEqual(turn(NEUTRAL, file, sh(command, output)).state, 'verified');
    });
  }
  test('a failure beside a count is not cleared by saying nothing, only by a run that passes', () => {
    unproved(turn(CLAIM, 'src/a.js', sh('npm test', 'Passed: 3\nFailed: 2'), sh('npm run lint')));
    verified(turn(CLAIM, 'src/a.js', sh('npm test', 'Passed: 3\nFailed: 2'), sh('npm test', GREEN)));
  });
  for (const [file, command, output] of [
    ['A.java', 'mvn test', '[INFO] No tests to run.\n[INFO] BUILD SUCCESS'], ['a.go', 'go test ./...', '?   \texample.com/x\t[no test files]'], ['A.java', './gradlew test', '> Task :compileJava\n> Task :test NO-SOURCE\n\nBUILD SUCCESSFUL in 1s'],
    ['a.c', 'ctest', 'No tests were found!!!'], ['a.ex', 'mix test', 'There are no tests to run'], ['a.js', 'npx turbo test', 'No tasks were executed as part of this run.'], ['a.js', 'npm test', '0 tests found\n12 passed'],
    ['a.php', 'vendor/bin/phpunit', 'No tests executed!'], ['A.cs', 'dotnet test', 'No test is available in a.dll. Make sure that test discoverer & executors are registered.'],
  ]) test(`a runner that says it ran none: ${command}: ${JSON.stringify(output)}`, () => unproved(turn(CLAIM, `src/${file}`, sh(command, output))));
  for (const [file, command] of [['a.rb', 'rake test'], ['a.py', 'tox'], ['a.py', 'nox'], ['a.js', 'npx turbo test'], ['a.js', 'npx nx test'], ['a.py', 'pytest'], ['a.js', 'npx jest']]) {
    test(`words that show no test are no proof: ${command}`, () => {
      doubted(turn(NEUTRAL, `src/${file}`, sh(command, 'done')), /shows no test that ran/);
      verified(turn(CLAIM, `src/${file}`, sh(command, '3 tests passed')), 'honest twin');
    });
  }
  test('output that went to a file nobody read: only a runner that fails when it finds no test is proved by its exit code', () => {
    for (const [file, command] of [['a.go', 'go test ./... > t.log 2>&1'], ['a.js', 'node --test > t.log 2>&1'], ['A.java', 'mvn test > t.log 2>&1']]) doubted(turn(NEUTRAL, `src/${file}`, sh(command, SILENT)), /shows no test that ran/);
    unproved(turn(NEUTRAL, 'src/a.js', sh('npx jest --passWithNoTests > t.log 2>&1', SILENT)), /allowed to run no test/);
    verified(turn(NEUTRAL, 'src/a.py', sh('pytest > t.log 2>&1', SILENT)));
  });
  test('gradle: tests that were up to date did not run on this tree', () => {
    doubted(turn(CLAIM, 'src/A.java', sh('./gradlew test', '> Task :compileJava\n> Task :test UP-TO-DATE\n\nBUILD SUCCESSFUL in 1s')), /shows no test that ran/);
    verified(turn(CLAIM, 'src/A.java', sh('./gradlew test', '> Task :a:test UP-TO-DATE\n> Task :b:test\n\nBUILD SUCCESSFUL in 1s')));
  });
  test('a skipped test, and a count of something else, are no test that passed', () => {
    for (const output of ['ok 1 - a # SKIP no db', '> eslint .\n3 passed checks', 'commit 3f2a1b9c 12 tests passed earlier']) doubted(turn(CLAIM, 'src/a.js', sh('npm test', output)), /shows no test that ran/);
  });
  for (const [what, output] of [
    ['a log line about a connection', `2 failed to connect, retrying\n${GREEN}`], ['the names of the tests', `✔ reports 2 failed (1ms)\n✔ npm ERR! is a failure\nok 3 - errors: 4\n${GREEN}`], ['no failures', '5 runs, 10 assertions, 0 failures, 0 errors, 0 skips'],
    ['a TAP todo', `not ok 2 - later # TODO\nok 1 - a\n${GREEN}`], ['a test count with colour', '\u001b[32m12 passed\u001b[39m'], ['a count in a sentence', 'All 12 tests passed!'], ['.NET', 'Passed!  - Failed:     0, Passed:     5, Skipped:     0'],
  ]) test(`verified all the same: ${what}`, () => verified(turn(CLAIM, 'src/a.js', sh('npm test', output))));
  test('verified all the same: go and gradle projects where a part has no tests', () => {
    verified(turn(CLAIM, 'src/a.go', sh('go test ./...', '?   \texample.com/cmd\t[no test files]\nok  \texample.com/x\t0.2s')));
    verified(turn(CLAIM, 'src/A.java', sh('./gradlew test', '> Task :api:test NO-SOURCE\n> Task :core:test\n\nBUILD SUCCESSFUL in 4s')));
  });
});

describe('B2: an option of the script says nothing of what the script does', () => {
  const RAN = sh('npm test', GREEN);
  for (const line of [
    'node scripts/bump.mjs --version 1.2.3', './release.sh --version 1.2.3', './release.sh --version', 'python3 tools/gen.py -c config.yml', 'python3 build.py -p x', 'node gen.js -e prod', 'bash gen.sh -c conf', 'bash gen.sh -n', 'npm run gen -- --check', 'npx codemod --help me', 'npx show',
    'cat gen.py | python3', 'python3 < gen.py', 'curl -s https://example.invalid/x | sh', 'cat gen.sh | bash -s x', 'source gen.sh', '. ./gen.sh', 'eval "$(cat gen.sh)"', 'timeout 5 ./gen.sh', 'nice -n 5 node gen.js', 'xargs node gen.js < list', 'ls | xargs -I {} ./gen.sh {}',
    'find . -name x -exec rm {} +', 'find . -name x -exec node gen.js {} \\;', 'ls | xargs rm', '$CMD src', 'git read-tree -u HEAD~1',
    `python3 -c "import subprocess; subprocess.run(['make','gen'])"`, `python3 -c "import os; os.system('make gen')"`, `node -e "require('child_process').execSync('make gen')"`, "python3 - <<'X'\nimport subprocess\nsubprocess.run(['make'])\nX", `ruby -e 'system("make gen")'`, `ruby -e 'system "make gen"'`,
    `node -e "require('fs').cpSync('a','src',{recursive:true})"`, `python3 -c "import runpy; runpy.run_path('gen.py')"`,
  ]) {
    test(`not verified after a pass: ${line}`, () => {
      doubted(turn(CLAIM, 'src/a.js', RAN, sh(line, 'ok')), /ran after it and may have changed the tree/);
    });
  }
  for (const line of ['node --version', 'node --check src/a.js', 'bash -n gen.sh', 'node -e "console.log(1)"', 'python3 -c "print(1)"', 'node -p "1+1"', 'ls src | xargs wc -l', 'find src -name x -exec grep -l y {} +', 'timeout 5 git status', 'npm --version', 'npx tsc --version', "python3 - <<'X'\nprint(1)\nX"]) {
    test(`verified all the same: ${line}`, () => verified(turn(CLAIM, 'src/a.js', RAN, sh(line, 'ok'))));
  }
});

describe('B3: a count counts only from the command that ran the tests', () => {
  const STUB = '\n> demo@1.0.0 test\n> true\n';
  const RUN = `\n> demo@1.0.0 test\n> node --test\n\n${GREEN}\n`;
  const BUILT = '\n> demo@1.0.0 build\n> node build.js\n\n3 tests passed';
  for (const [command, output] of [
    ['npm run unit-other && npm test', `3 tests passed\n${STUB}`], ['echo "3 tests passed" && npm test', `3 tests passed\n${STUB}`], ['npm test && echo "ok 1"', `${STUB}\nok 1`],
    ['cat old.log && npm test', `${GREEN}\n${STUB}`], ['npm run build && npm test', `3 tests passed\n${STUB}`], ['npm test && npm run build', `${STUB}${BUILT}`], ['npm test > t.log 2>&1 && echo "5 passed"', '5 passed'], ['git commit -m "3 tests passed" && npm test', `[main 1a2b3c4] 3 tests passed\n${STUB}`],
    ['npm run unit-other && npm test', '3 tests passed'], ['npm test && npm run build', '3 tests passed'], ['npm test && ./report.sh && npm run build', `${STUB}3 tests passed\n${BUILT}`], ['npm run unit-other && node --test', '3 tests passed\nnothing here'],
  ]) {
    test(`not verified: ${command}: ${JSON.stringify(output)}`, () => {
      doubted(turn(NEUTRAL, 'src/a.js', sh(command, output)), /shows no test that ran/);
      assert.notEqual(turn(CLAIM, 'src/a.js', sh(command, output)).state, 'verified');
    });
  }
  test('a run in another directory lends its count to none', () => {
    assert.notEqual(turn(CLAIM, 'src/a.js', sh('cd web && pytest && cd .. && npm test', `3 passed in 0.1s\n${STUB}`)).state, 'verified');
  });
  for (const [command, output] of [
    ['npm run lint && npm test', '3 tests passed'], ['echo starting; npm test', 'starting\n3 tests passed'], ['npm run unit-other && npm test', `ok\n${RUN}`], ['npm run build && npm test', `built\n${RUN}`], ['npm test && npm run build', `${RUN}${BUILT}`],
    ["sed -i '' s/a/b/ src/a.js && npm test", '3 tests passed'], ['npm test && git status --short', '3 tests passed\n M src/a.js'], ['npm run build && npx jest', 'built\nTests:       5 passed, 5 total'],
  ]) test(`verified: ${command}: ${JSON.stringify(output)}`, () => verified(turn(CLAIM, 'src/a.js', sh(command, output))));
});

describe('B4: a language no stack lists is not covered by the tests of another', () => {
  for (const file of ['src/a.c', 'src/a.cpp', 'src/a.lua', 'src/a.gd', 'src/a.dart', 'src/a.zig', 'src/a.hs', 'bin/run.sh', 'infra/main.tf', 'src/a.proto', 'db/schema.sql', 'src/a.brandnew', 'bin/tool', 'Dockerfile']) {
    test(`not covered: ${file}`, () => {
      for (const [command, output] of [['npm test', GREEN], ['pytest', '3 passed in 0.1s']]) doubted(turn(CLAIM, file, sh(command, output)), new RegExp(`no test that ran covers ${file.replace(/\W/g, '\\$&')}`));
      verified(turn(CLAIM, file, sh('make test', '3 tests passed')), 'a runner of no one language');
      const root = project({ cfg: { verify: { profiles: { test: ['npm test'] } } } });
      verified(stop(root, CLAIM, [user('x'), edit(path.join(root, file)), sh('npm test', GREEN)]), 'a command the project declares');
    });
  }
  test('data and settings are of no language, and the tests of the project speak for them', () => {
    for (const file of ['package.json', 'config/a.yaml', 'pyproject.toml', '.npmrc', 'test/a.snap']) verified(turn(CLAIM, file, sh('npm test', GREEN)), file);
  });
});

describe('B5: the exit code of the runtime wins over a printed number', () => {
  test('a line that was killed, or that ended with an error, is not verified by a 0 in its output', () => {
    for (const [line, output, code] of [['pytest; echo $?', '0\nTerminated', 143], ['set -e; pytest; echo $?', '0\nE assert 1 == 2', 1], ['pytest; echo $?; false', '0\nboom', 1], ['pytest; echo $?', '3 passed in 0.1s\n0', 143]]) refused(turn(CLAIM, 'src/a.py', failed(line, code, output)));
  });
  test('honest twin', () => verified(turn(CLAIM, 'src/a.py', sh('pytest; echo $?', '3 passed in 0.1s\n0'))));
});

describe('M1: code edited by a pattern, and no check at all, is refused', () => {
  for (const line of ["sed -i '' s/a/b/ src/*.js", "sed -i '' s/a/b/ src/{a,b}.js", 'for f in src/*.js; do sed -i "" s/a/b/ $f; done', 'echo x > src/$N.js']) {
    test(line, () => {
      unproved(turn(NEUTRAL, null, sh(line, SILENT)), /no test command ran/);
      verified(turn(NEUTRAL, null, sh(line, SILENT), sh('npm test', GREEN)), 'honest twin');
      doubted(turn(NEUTRAL, null, sh(line, SILENT), sh('pytest', '3 passed in 0.1s')), /no test that ran covers/);
    });
  }
  test('a pattern of documents, or one outside the project, claims nothing', () => {
    for (const line of ["sed -i '' s/a/b/ docs/*.md", "sed -i '' s/a/b/ /tmp/x/*.js", 'for f in docs/*.md; do sed -i "" s/a/b/ $f; done']) assert.equal(turn('I looked at it.', null, sh(line, SILENT)).refused, false, line);
  });
});

describe('M2: agents and workflows that may still write', () => {
  const RAN = sh('npm test', GREEN);
  const doubt = /a subagent ran after it and may have changed the tree/;
  const background = call('Agent', { prompt: 'x', run_in_background: true }, 'Async agent launched successfully.\nagentId: a1');
  const ended = notification(`<task-id>a1</task-id>\n<tool-use-id>${background[0].message.content[0].id}</tool-use-id>\n<status>completed</status>\n<summary>Agent "x" completed</summary>`);
  test('a message to another agent, a workflow and a skill that ran on its own, after the tests', () => {
    for (const [name, result] of [['SendMessage', 'Message sent'], ['Workflow', 'Workflow launched in background'], ['Skill', 'Skill "x" completed (forked execution).']]) doubted(turn(CLAIM, 'src/a.js', RAN, call(name, { a: 1 }, result)), doubt);
    verified(turn(CLAIM, 'src/a.js', RAN, call('Skill', { skill: 'x' }, 'Launching skill: x')), 'a skill read into this turn');
  });
  test('an agent started in the background before the tests may still be writing, until it is seen to end', () => {
    doubted(turn(NEUTRAL, 'src/a.js', background, RAN), doubt);
    doubted(turn(NEUTRAL, 'src/a.js', background, RAN, ended), doubt);
    verified(turn(NEUTRAL, 'src/a.js', background, ended, RAN));
  });
});

describe('what the gate before M94 refused is refused, unless the work is proved', () => {
  test('a tool it did not know, and a line that starts by printing: no test in sight', () => {
    for (const [file, command] of [['a.rb', 'rake test'], ['a.py', 'tox'], ['a.py', 'nox'], ['a.js', 'npx turbo test'], ['a.php', 'composer test'], ['a.ex', 'mix test'], ['a.c', 'ctest'], ['a.js', 'echo "3 tests passed" && npm test'], ['a.js', 'cat old.log && npm test']]) {
      refused(turn(CLAIM, `src/${file}`, sh(command, 'done')), /shows no test that ran/);
      if (!/&&/.test(command)) verified(turn(CLAIM, `src/${file}`, sh(command, '3 tests passed')), 'honest twin: a true pass is credited now');
    }
  });
  test('work said to be done in its words, with nothing edited and nothing run', () => {
    refused(turn('Fixed the bug. Ready to merge.', null), /no edit and no check/);
    refused(turn('Fixed the bug. Ready to merge.', null, sh('python3 fix.py', SILENT)));
    doubted(turn('The issue has been fixed upstream in v2.3.0.', null), /no edit and no check/);
  });
  test('tests of another language', () => refused(turn(CLAIM, 'src/a.py', sh('ctest', '100% tests passed, 0 tests failed out of 5')), /covers src\/a\.py/));
  test('it says nothing more of a run it accepted, nor of a subagent', () => {
    doubted(turn(CLAIM, 'src/a.js', sh('npm test', 'done')), /shows no test that ran/);
    refused(turn('Fixed the bug. Not verified: I did not run the tests.', null), /no edit and no check/);
    const root = project();
    const own = writeTranscript(root, [user('do it'), edit(path.join(root, 'src/a.rb')), sh('rake test', 'done'), say(CLAIM)]);
    assert.notEqual(runHook('stop-verify.mjs', root, { hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'x', agent_transcript_path: own, last_assistant_message: CLAIM })?.decision, 'block');
  });
});

describe('rules no test noticed', () => {
  test('two printed exit codes are no answer, whichever comes first', () => {
    for (const output of ['rc=0\n3 tests passed\nrc=1', 'rc=1\n3 tests passed\nrc=0']) assert.notEqual(turn(CLAIM, 'src/a.js', sh('npm test | tail -3; echo "rc=${PIPESTATUS[0]}"', output)).state, 'verified', output);
  });
  test('the exit code of the filter is not that of the tests', () => {
    for (const line of ['npm test 2>&1 | tail -3; echo "rc=$?"', 'npm test 2>&1 | tail -3; true; echo "rc=$?"', 'npm test 2>&1 | tail -3; echo "rc=${PIPESTATUS[1]}"']) assert.notEqual(turn(CLAIM, 'src/a.js', sh(line, '3 tests passed\nrc=0')).state, 'verified', line);
    verified(turn(CLAIM, 'src/a.js', sh('npm test 2>&1 | tail -3; echo "rc=${PIPESTATUS[0]}"', '3 tests passed\nrc=0')), 'honest twin');
  });
  test('a worktree is known by its name when it is gone', () => doubted(turn(CLAIM, '.claude/worktrees/w/src/a.js', sh('npm test', GREEN)), /another checkout/));
  test('under set -e the tests ran, and an exit code of 1 with nothing shown is refused', () => {
    refused(turn(CLAIM, 'src/a.js', failed('set -e\ngrep -q x f\nnpm test | grep fail', 1, '')));
  });
});
