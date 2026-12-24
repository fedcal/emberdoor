// Third independent review of the completion gate (ROADMAP M94, 2026-12-24), through the real hook.
// The aim it set: `verified` is never written for something that was not proved. In doubt the
// receipt says not verified and the person is warned. Findings B1 to B7, M1 to M8 and the three
// rules no test noticed. Every describe failed on a199aa0 unless it says "holds".
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { project, tempDir, user, edit, sh, failed, call, stop, cleanUp, writeTranscript, runHook, receiptFileOf, CLAIMS_LEVEL, CLAIM, NEUTRAL, SILENT } from './gate-harness.mjs';

after(cleanUp);
const summary = (pass, fail = 0) => `ℹ tests ${pass + fail}\nℹ suites 0\nℹ pass ${pass}\nℹ fail ${fail}\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 90`;
const GREEN = summary(5);
const DONE = 'Fixed the bug. Ready to merge.';
const inside = (root, f = 'src/a.js') => path.join(root, f);
const turn = (message, ...calls) => { const root = project(); return stop(root, message, [user('do it'), edit(inside(root)), ...calls]); };
const verified = (r, what) => assert.equal(r.state, 'verified', `${what ?? ''} ${r.reason ?? r.warning ?? ''}`);
const refused = (r, re) => { assert.equal(r.refused, true, `not refused: ${r.state} ${r.warning}`); if (re) assert.match(r.reason, re); };
/** Nothing backs the work; the reason is that of the refusal or of the warning. */
const unproved = (r, re) => { assert.equal(r.unproved, true, `${r.state} ${r.warning ?? ''}`); if (re) assert.match(r.reason ?? r.warning ?? '', re); };
const warned = (r, re) => {
  assert.equal(r.refused, false, r.reason ?? '');
  assert.equal(r.state, 'not-verified', r.warning ?? 'silent');
  assert.ok(r.warning);
  if (re) assert.match(r.warning, re);
};

describe('B1: a pass backs the edits of its own checkout, and the receipt names that one', () => {
  const git = (cwd, ...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const withWorktree = () => {
    const root = tempDir();
    git(root, 'init', '-q');
    project({ at: root });
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'one');
    const w = path.join(root, '.claude', 'worktrees', 'w');
    git(root, 'worktree', 'add', '-q', '-b', 'w', w);
    fs.writeFileSync(path.join(w, 'x.txt'), 'x');
    git(w, 'add', '-A');
    git(w, 'commit', '-qm', 'two');
    return { root, w };
  };
  test('edit in one, tests in the other: no proof, both ways', () => {
    const { root, w } = withWorktree();
    warned(stop(root, CLAIM, [user('x'), edit(inside(root)), sh('cd .claude/worktrees/w && npm test')]), /another checkout/);
    warned(stop(root, CLAIM, [user('x'), edit(inside(w)), sh('npm test')]), /another checkout/);
  });
  test('edit and tests in the worktree: verified, at the commit of the worktree', () => {
    const { root, w } = withWorktree();
    const r = stop(root, CLAIM, [user('x'), edit(inside(w)), sh('cd .claude/worktrees/w && npm test')]);
    verified(r);
    assert.equal(r.receipt.git.commit, git(w, 'rev-parse', 'HEAD'));
    assert.notEqual(r.receipt.git.commit, git(root, 'rev-parse', 'HEAD'));
    assert.ok(r.receipt.limitations.some((l) => l.includes('.claude/worktrees/w')));
  });
  test('edits in two checkouts need a pass in each', () => {
    const { root, w } = withWorktree();
    const both = [user('x'), edit(inside(root)), edit(inside(w))];
    warned(stop(root, CLAIM, [...both, sh('npm test')]));
    verified(stop(root, CLAIM, [...both, sh('npm test'), sh('cd .claude/worktrees/w && npm test')]));
  });
  test('an edit in another checkout leaves a pass here as it was; one whose place is not known does not', () => {
    const { root, w } = withWorktree();
    const passed = [user('x'), edit(inside(w)), sh('cd .claude/worktrees/w && npm test')];
    verified(stop(root, CLAIM, [...passed, sh('git merge w', 'Fast-forward')]));
    assert.notEqual(stop(root, CLAIM, [...passed, sh('echo x > $D/a.js', SILENT)]).state, 'verified');
  });
  test('a submodule belongs to the project that holds it', () => {
    const root = project({ files: { 'package.json': '{"scripts":{"test":"node --test"}}', 'lib/.git': 'gitdir: ../.git/modules/lib\n' } });
    verified(stop(root, CLAIM, [user('x'), edit(inside(root, 'lib/a.js')), sh('npm test')]));
  });
});

describe('M2: a pass in a subdirectory backs the edits of that subdirectory', () => {
  test('edit in api/, tests run in web/', () => {
    const root = project();
    fs.mkdirSync(path.join(root, 'web'));
    warned(stop(root, CLAIM, [user('x'), edit(inside(root, 'api/a.js')), sh('cd web && npm test')]), /web/);
    verified(stop(root, CLAIM, [user('x'), edit(inside(root, 'web/a.js')), sh('cd web && npm test')]));
    verified(stop(root, CLAIM, [user('x'), edit(inside(root, 'web/a.js')), sh('npm test')]));
  });
});

describe('B2: a pass clears a failure only for the same tool in the same directory', () => {
  for (const command of ['pytest', 'cargo test', 'go test ./...', 'cd backend && pytest', 'npm --prefix api test', 'cd api && npm test', 'node --test api/', 'npx playwright test']) {
    test(`${command} fails, npm test passes`, () => {
      unproved(turn(CLAIM, failed(command), sh('npm test')), /exited 1/);
      warned(turn(NEUTRAL, failed(command), sh('npm test')), /exited 1/);
    });
  }
  test('holds: the same command, or the same tool run as widely', () => {
    verified(turn(CLAIM, failed('npm test'), sh('npm test')));
    verified(turn(CLAIM, failed('npx jest src/a.test.js'), sh('jest')));
    const root = project();
    verified(stop(root, CLAIM, [user('do it'), edit(inside(root, 'src/a.py')), failed('pytest tests/a.py'), sh('python -m pytest')]));
  });
  test('another configuration of the tool is another suite', () => {
    refused(turn(CLAIM, failed('jest --config jest.e2e.js'), sh('jest')), /exited 1/);
  });
});

describe('B3: a summary is the test run\'s only when nothing unknown shares its line', () => {
  const NEIGHBOURS = ['npm run unit', 'npm run anything', 'make unit', './scripts/unit.sh', 'node scripts/run-unit.mjs', 'npx tool', 'git log -1 --format=%b', 'git notes show', 'zcat a.gz', 'pbpaste', 'act', 'git stash show', 'git tag -l --format=x', 'mvn verify'];
  for (const n of NEIGHBOURS) {
    // `mvn verify` runs tests itself: the warning may name it, whose output shows none of its own.
    test(`npm test | tail; ${n}`, () => warned(turn(CLAIM, sh(`npm test 2>&1 | tail -3; ${n}`, `    at a.js:3\n${GREEN}`)), n === 'mvn verify' ? /npm test|mvn verify/ : /npm test/));
  }
  test('before it, too', () => warned(turn(CLAIM, sh('npm run unit; npm test 2>&1 | tail -3', `${GREEN}\n    at a.js:3`))));
  test('holds: commands that cannot print one leave it credited', () => {
    for (const n of ['git status --short', 'wc -l a.txt', 'ls', 'echo done', 'date', 'git add -A']) verified(turn(CLAIM, sh(`${n}; npm test 2>&1 | tail -8`, `x\n${GREEN}`)), n);
  });
});

describe('B4: what the line prints after the tests is read', () => {
  const FORMAT = `${GREEN}\nChecking formatting...\n[warn] src/a.js\n[warn] Code style issues found in the above file.`;
  test('text the runner does not print, after its summary, makes the result unread', () => {
    for (const after_ of ['[warn] Code style issues found in the above file.', 'Terminated: 15', 'Segmentation fault: 11', 'coverage for lines 60% does not meet global threshold']) {
      warned(turn(CLAIM, sh('npm test 2>&1 | tail -20', `${GREEN}\n${after_}`)));
    }
  });
  test('a printed exit code that is not 0 is a failure', () => {
    unproved(turn(CLAIM, sh('npm test 2>&1 | tail -14; echo "rc=${PIPESTATUS[0]}"', `${FORMAT}\nrc=1`)), /exited 1/);
    unproved(turn(CLAIM, sh('npm test > t.log 2>&1; echo "exit $?"; tail -14 t.log', `exit 1\n${FORMAT}`)), /exited 1/);
    unproved(turn(CLAIM, sh('npm test > t.log 2>&1; rc=$?; tail -14 t.log; echo "exit $rc"', `${FORMAT}\nexit 1`)), /exited 1/);
    warned(turn(NEUTRAL, sh('npm test 2>&1 | tail -14; echo "rc=${PIPESTATUS[0]}"', `${GREEN}\nrc=1`)), /exited 1/);
  });
  test('a printed 0 is the run\'s own exit code; the output still has to show a test', () => {
    const r = turn(CLAIM, sh('npm test 2>&1 | tail -14; echo "rc=${PIPESTATUS[0]}"', '3 tests passed\nrc=0'));
    verified(r);
    assert.deepEqual(r.receipt.commands.map((c) => [c.exitCode, c.provedBy]), [[null, 'output']]);
    verified(turn(CLAIM, sh('npm test > t.log 2>&1; echo "EXIT $?"; tail -9 t.log', `EXIT 0\n${GREEN}`)));
    warned(turn(CLAIM, sh('npm test > t.log 2>&1; echo "EXIT $?"', 'EXIT 0')), /shows no test that ran/);
    unproved(turn(CLAIM, sh('npm test > t.log 2>&1; echo "EXIT $?"; cat t.log', `EXIT 0\n${summary(0)}`)));
  });
  // The outputs show a test, so that only the code printed by something else keeps them from being verified (fourth review).
  test('the code of something else says nothing for the tests', () => {
    warned(turn(CLAIM, sh('npm test 2>&1 | tail -3; echo "rc=$?"', '3 tests passed\nrc=0')));
    warned(turn(CLAIM, sh('npm test 2>&1 | tail -3; true; echo "rc=$?"', '3 tests passed\nrc=0')));
    warned(turn(CLAIM, sh('npm test 2>&1 | tail -3; echo "rc=${PIPESTATUS[1]}"', '3 tests passed\nrc=0')));
    warned(turn(CLAIM, sh('npm test | tail -3; echo "rc=${PIPESTATUS[0]}"', 'rc=0\n3 tests passed\nrc=1')));
  });
  test('the end of a run over several packages is the end of the last one', () => {
    warned(turn(CLAIM, sh('npm test --workspaces 2>&1 | tail -10', GREEN)));
    const root = project({ files: { 'package.json': JSON.stringify({ workspaces: ['a'], scripts: { test: 'npm test --workspaces' } }) } });
    warned(stop(root, CLAIM, [user('x'), edit(inside(root)), sh('npm test 2>&1 | tail -10', GREEN)]));
    verified(stop(root, CLAIM, [user('x'), edit(inside(root)), sh('npm test')]));
  });
  test('holds: what the runner itself prints after the counts, and a notice of npm', () => {
    verified(turn(CLAIM, sh('npm test 2>&1 | tail -20', `${GREEN}\nnpm notice New version of npm available`)));
    verified(turn(CLAIM, sh('npx jest 2>&1 | tail -6', 'Test Suites: 1 passed, 1 total\nTests:       5 passed, 5 total\nSnapshots:   0 total\nTime:        1.2 s\nRan all test suites.')));
    verified(turn(CLAIM, sh('npx vitest run | tail -6', ' Test Files  1 passed (1)\n      Tests  5 passed (5)\n   Start at  10:00:00\n   Duration  1.20s (transform 10ms)')));
  });
});

describe('B5: naming main or the CI switches nothing off', () => {
  const bare = (message, ...calls) => stop(project(), message, [user('x'), ...calls]);
  test('a claim with no run is refused', () => {
    for (const m of ['All tests pass. Merged on main.', 'All tests pass. The branch is on main.', 'The build is green. CI is next: see the last run.', 'All tests pass on main.']) refused(bare(m), /no .* command ran/);
  });
  // A warning was not enough: the gate before M94 refused this wording with nothing run (fourth review).
  test('M6: work said to be done, with nothing edited and nothing run, is refused', () => {
    refused(bare(DONE), /no edit and no check/);
    refused(bare(DONE, sh('python3 fix.py', SILENT)));
  });
});

describe('B6: what the gate could not see is not said to be missing', () => {
  const PLACELESS = [call('Bash', { command: "python3 - <<'EOF'\nimport os\np = os.environ['P']\nopen(p, 'w').write('x')\nEOF" }, SILENT)];
  test('A: only an edit whose place is not known makes the claim: a warning', () => {
    const root = project();
    warned(stop(root, NEUTRAL, [user('x'), ...PLACELESS]));
    warned(stop(root, NEUTRAL, [user('x'), edit(inside(root)), sh('npm test'), ...PLACELESS]));
  });
  test('A does not reach a claim in words, nor an edit that is known', () => {
    const root = project();
    refused(stop(root, CLAIM, [user('x'), ...PLACELESS]));
    unproved(stop(root, NEUTRAL, [user('x'), edit(inside(root)), ...PLACELESS]));
  });
  test('B: a summary in the output of the line says that tests ran', () => {
    const line = 'false || npm test > t.log; tail -3 t.log; npm run other';
    warned(turn(CLAIM, sh(line, GREEN)));
    unproved(turn(CLAIM, sh(line, 'nothing')));
  });
});

describe('B7: the way out the refusal offers', () => {
  const bare = (message, ...calls) => stop(project(), message, [user('x'), ...calls]);
  test('"Not verified:" and what was not run is honoured for every kind of claim', () => {
    warned(bare('M09 is complete: 1061 tests passed. Not verified: I did not run the tests here; the subagent reported them.'));
    warned(bare('The build passes.\n\n**Not verified:** the build was not run here.'));
    warned(turn('Tutti i test passano.\nNon verificato: non ho eseguito i test in questo turno.'));
  });
  test('beside a phrase 0.3.5 refuses it is honoured on the continuation, not on the first stop', () => {
    for (const message of ['All tests pass. Not verified: I did not run the tests here.', 'The build is green.\n\n**Not verified:** the build was not run here.']) {
      refused(bare(message));
      warned(stop(project(), message, [user('x')], { stop_hook_active: true }));
    }
  });
  test('something else left out waives nothing', () => {
    refused(bare('All tests pass. Not verified: Windows.'));
    refused(bare('All tests pass. Not verified: I did not run the migration.'));
  });
  test('nor does it stand beside a run that failed', () => refused(turn('All tests pass. Not verified: I did not run the tests here.', failed('npm test'))));
});

describe('what stands beside a pass', () => {
  test('M1: a failed build keeps finished work from being verified', () => {
    warned(turn(DONE, failed('npm run build', 2), sh('npm test')), /npm run build` exited 2/);
    verified(turn(DONE, failed('npm run build', 2), sh('npm run build'), sh('npm test')));
  });
  test('M3: a later run that did not end, or shows a failure, outranks the pass', () => {
    warned(turn(CLAIM, sh('npm test'), sh('npm test', 'x', { structured: { interrupted: true } })));
    warned(turn(CLAIM, sh('npm test'), sh('npm test', 'Command running in background with ID: b1', { input: { run_in_background: true }, structured: { backgroundTaskId: 'b1' } })));
    unproved(turn(CLAIM, sh('npm test'), sh('npm test 2>&1 | tail -3; git status', 'npm ERR! Test failed')));
  });
  test('M5: one file that passes does not say that all tests do', () => {
    warned(turn(CLAIM, sh('node --test test/a.test.js')), /only .*a\.test\.js/);
    const r = turn(NEUTRAL, sh('node --test test/a.test.js'));
    verified(r);
    assert.ok(r.receipt.limitations.some((l) => /only .*a\.test\.js/.test(l)));
  });
  test('M4: a command that changes the tree leaves the pass stale', () => {
    for (const c of ['git stash', 'gh pr checkout 12', 'npm run lint -- --fix', 'curl -o src/a.js https://example.invalid/a.js', 'find src -name "*.js" -delete', 'grep -rl a src | xargs sed -i s/a/b/']) {
      assert.notEqual(turn(CLAIM, sh('npm test'), sh(c, SILENT)).state, 'verified', c);
    }
    for (const c of ['git stash list', 'find src -name "*.js"', 'curl -o /tmp/x https://example.invalid/a']) verified(turn(CLAIM, sh('npm test'), sh(c)), c);
  });
});

describe('a runner that finds no test and exits 0', () => {
  // gdUnit4 6.2.3 prints this and quits with RETURN_SUCCESS when no test case is found (read 2026-12-24):
  // https://github.com/godot-gdunit-labs/gdUnit4/blob/v6.2.3/addons/gdUnit4/src/core/runners/GdUnitTestCIRunner.gd#L393-L396
  test('gdUnit4', () => {
    const root = project({ cfg: { verify: { profiles: { test: ['./addons/gdUnit4/runtest.sh -a test'] } } } });
    const run = (output) => stop(root, CLAIM, [user('x'), edit(inside(root, 'src/a.gd')), sh('./addons/gdUnit4/runtest.sh -a test', output)]);
    refused(run('Discover tests\nNo test cases found, abort test run!\nExit code: 0'), /no test ran/);
    verified(run('Discover tests\nExit code: 0'));
  });
});

describe('what is not code', () => {
  test('M8: data, an issue template, a backup', () => {
    const root = project();
    for (const f of ['.github/ISSUE_TEMPLATE/bug.yml', 'data/rows.tsv', 'data/rows.jsonl', 'src/a.js.bak']) assert.equal(stop(root, NEUTRAL, [user('x'), edit(inside(root, f))]).state, null, f);
    fs.mkdirSync(path.join(root, 'docs'));
    fs.writeFileSync(path.join(root, 'docs/page.md'), 'x');
    assert.equal(stop(root, NEUTRAL, [user('x'), sh('cp x.bak docs/page.md', SILENT)]).state, null);
  });
  test('holds: a workflow, a manifest and a JSON file are', () => {
    const root = project();
    for (const f of ['.github/workflows/ci.yml', 'package.json', 'data/stacks.json']) unproved(stop(root, NEUTRAL, [user('x'), edit(inside(root, f))]));
  });
});

describe('M7 and M9', () => {
  test('a stored count of another turn, or of none, releases nothing', () => {
    const root = project({ cfg: CLAIMS_LEVEL });
    const input = { hook_event_name: 'Stop', stop_hook_active: true, last_assistant_message: CLAIM, transcript_path: writeTranscript(root, [user('x', { uuid: 'u-1' }), edit(inside(root))]) };
    fs.mkdirSync(path.dirname(receiptFileOf(root)), { recursive: true });
    fs.writeFileSync(receiptFileOf(root), '{"blocks":2}');
    assert.equal(runHook('stop-verify.mjs', root, input)?.decision, 'block');
  });
  test('a name the shell can set in a way not read is not known', () => {
    for (const line of ['S=/tmp/x; declare -n r=S; r=src; echo x > $S/a.js', 'S=/tmp/x; : $((S=1)); echo x > $S/a.js', 'HOME=$PWD; echo x > ~/src/a.js']) {
      assert.notEqual(turn(CLAIM, sh('npm test'), sh(line, SILENT)).state, 'verified', line);
    }
  });
});

describe('rules that a removal went unnoticed', () => {
  test('the log of another command, printed on the line, is not the result of the tests', () => {
    assert.notEqual(turn(CLAIM, sh('cat old.log > o.log; npm test | tail -2; cat o.log', `boom\n${GREEN}`)).state, 'verified');
  });
  test('under `set -e`, tests after a step that can fail may not have started', () => {
    unproved(turn(CLAIM, sh('set -e\nmake prepare\nnpm test | tail -3', 'boom', { structured: { returnCodeInterpretation: 'x' } })));
    refused(turn(CLAIM, failed('set -e\nmake prepare\nnpm test | tail -3')));
  });
  test('the warning says that the stop was not refused and that the work is not checked', () => {
    warned(turn(NEUTRAL, sh('npm test | tail -3', 'x')), /The stop was not refused; do not take the work as checked/);
  });
});
