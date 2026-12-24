// The decision rule of the completion gate (ROADMAP M94, 2026-12-24), condition by condition,
// through the real hook. For each claimed kind, from the runs after the last code edit:
//   1. passed                                          -> verified
//   2. a standing failure, and the wording claims it   -> blocked
//   3. no command of the kind started                  -> blocked, whatever the wording
//   4. one started, shows no failure, cannot be read   -> not verified, with a warning
//   5. a standing failure, and only the edit claims    -> not verified, a warning names the run
// Every test here failed on 542247c. Where a condition has two sides, one test holds both.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { project, tempDir, user, edit, sh, failed, call, stop, runHook, writeTranscript, receiptOf, countOf, cleanUp, CLAIM, NEUTRAL, SILENT } from './gate-harness.mjs';
import { detectClaim } from '../lib/claims.mjs';
import { clears } from '../lib/run-verdict.mjs';
import { commandEvents, loadStacks } from '../lib/stacks.mjs';

after(cleanUp);
const GREEN = 'ℹ tests 3\nℹ pass 3\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ duration_ms 80';
const RED = 'ℹ tests 3\nℹ pass 2\nℹ fail 1\nℹ cancelled 0\nℹ skipped 0\nℹ duration_ms 80';
const DONE = 'I fixed the bug.';
const src = (root, name = 'a.js') => path.join(root, 'src', name);
const turnIn = (root, message, ...calls) => stop(root, message, [user('do it'), edit(src(root)), ...calls]);
const turn = (message, ...calls) => turnIn(project(), message, ...calls);

/** Case 4 and case 5: the stop goes through, nothing calls it verified, and the person reads which run and why. */
function warned(r, run, what) {
  assert.equal(r.refused, false, r.reason ?? '');
  assert.equal(r.state, 'not-verified');
  assert.ok((r.warning ?? '').includes(`\`${run}`), `the warning names the run: ${r.warning}`);
  if (what) assert.match(r.warning, what);
}

describe('case 4: a check started, shows no failure, and its result cannot be attributed', () => {
  const STARTED = [
    ['a filter hides the exit code and no summary is shown', 'npm test 2>&1 | tail -3', 'done'],
    ['a later command replaces the exit code', 'npm test; git status', 'clean'],
    ['`||` swallows the failure', 'npm test || echo failed', 'ok'],
    ['in a group whose result a later command replaces', '(cd . && npm test); git status', 'ok'],
    ['after `&&`, where the line ended well', 'mkdir -p out && npm test | tail -3', 'ok'],
    ['in a directory the line does not spell out', 'cd "$WHERE" && npm test', 'ok'],
  ];
  for (const [name, line, output] of STARTED) {
    test(`${name}: ${line}`, () => {
      for (const message of [CLAIM, NEUTRAL]) warned(turn(message, sh(line, output)), 'npm test');
    });
  }
  test('it is counted as could-not-measure, and the receipt keeps no exit code for the run', () => {
    const root = project();
    const r = turnIn(root, CLAIM, sh('npm test; git status', 'clean'));
    assert.equal(countOf(root, 'gate_could_not_measure'), 1);
    assert.equal(countOf(root, 'gate_blocked'), 0);
    assert.equal(r.receipt.commands[0].exitCode, null);
    assert.equal(r.receipt.commands[0].provedBy, undefined);
    assert.match(r.receipt.limitations.at(-1), /npm test/, 'the last limitation is the one the parent of a subagent reads');
  });
  test('the other kinds follow the same rule: a build behind a filter', () => {
    warned(turn('The build is green.', sh('npm test', GREEN), sh('npm run build 2>&1 | tail -3', 'done')), 'npm run build');
  });
  test('beside a kind that nothing started, the claim is still blocked', () => {
    const r = turn('The build is green and all tests pass.', sh('npm test 2>&1 | tail -3', 'done'));
    assert.equal(r.refused, true);
    assert.match(r.reason, /claim "build"/);
    assert.doesNotMatch(r.reason, /claim "test"/, 'the test run started: it is not what blocks');
  });
});

describe('case 4 needs a command that started and shows no failure', () => {
  const twin = () => warned(turn(CLAIM, sh('npm test; true', 'ok')), 'npm test');
  for (const [name, line] of [
    ['after a step that may have failed', 'test -f nope && npm test; true'],
    ['after `||`', 'npm run lint || npm test; true'],
    ['read and not run', 'set -n; npm test; true'],
    ['after a directory that is not there', 'cd not-there && npm test; true'],
    ['the text of a here-document', 'cat <<EOF; true\nnpm test\nEOF'],
  ]) {
    test(`it may not have started, ${name}: blocked`, () => {
      const r = turn(CLAIM, sh(line, 'ok'));
      assert.equal(r.refused, true);
      twin();
    });
  }
  test('in another project: no check of this one started, blocked', () => {
    const other = tempDir();
    assert.equal(turn(CLAIM, sh(`cd ${other} && npm test; true`, 'ok')).refused, true);
    twin();
  });
  test('the line ended with an error: a claim is blocked, an edit alone is warned about', () => {
    assert.equal(turn(CLAIM, failed('npm test; npm run build')).refused, true);
    warned(turn(NEUTRAL, failed('npm test; npm run build')), 'npm test');
  });
  test('still running in the background is not a result that cannot be read: blocked, filter or not', () => {
    const away = { structured: { backgroundTaskId: 'b1' } };
    for (const line of ['npm test', 'npm test | tail -3']) {
      const r = turn(CLAIM, sh(line, 'Command running in background with ID: b1.', away));
      assert.equal(r.refused, true, line);
      assert.match(r.reason, /background/, line);
    }
    twin();
  });
});

describe('case 5 and case 2: a standing failure', () => {
  test('with only the edit to claim: not blocked, and the warning names the failing run', () => {
    warned(turn(NEUTRAL, failed('npm test')), 'npm test', /exited 1/);
    warned(turn(NEUTRAL, sh('npm test 2>&1 | tail -20', RED)), 'npm test', /fail/);
    assert.equal(turn(CLAIM, failed('npm test')).refused, true, 'the same failure under a claim');
  });
  test('explicit is read kind by kind: a clean lint does not make the edit claim that tests pass', () => {
    const r = turn('Lint is clean.', failed('npm test'), sh('npm run lint'));
    warned(r, 'npm test', /exited 1/);
  });
  test('the failure stands beside an earlier pass', () => {
    warned(turn(NEUTRAL, sh('npm test', GREEN), failed('npm test')), 'npm test', /exited 1/);
  });
  test('a reported failure is honest only beside a run that failed after the last edit', () => {
    const says = 'I fixed the bug. Two tests still fail.';
    warned(turn(says, failed('npm test')), 'npm test', /exited 1/);
    assert.equal(turn(says).refused, true, 'nothing ran');
    const root = project();
    assert.equal(stop(root, says, [user('x'), edit(src(root)), failed('npm test'), edit(src(root))]).refused, true, 'the failure is older than the edit');
  });
});

describe('case 3: nothing of the kind started, whatever the wording', () => {
  for (const message of ['Work in progress on branch wip/parser.', 'Step 1 of 3: the parser is in place.', 'I changed the parser. Should an empty field be null?', 'The suite was red, now I changed the parser.']) {
    test(`blocked: ${message}`, () => {
      assert.equal(turn(message).refused, true);
      warned(turn(message, failed('npm test')), 'npm test');
    });
  }
  test('"did not run" waives the claim only when the checks are what did not run', () => {
    assert.equal(turn(`${DONE} I did not run the migration.`).refused, true);
    assert.equal(turn(`${DONE} We have not executed the import job on the old data.`).refused, true);
    const r = turn(`${DONE} I did not run the tests.`);
    assert.equal(r.state, 'not-verified');
    assert.match(r.warning ?? '', /no test command ran/, 'and the person is told what is missing');
  });
});

describe('the warning reaches a person', () => {
  test('on SubagentStop as well, and the parent is told by the relay which run it was', () => {
    const root = project();
    const dir = path.join(root, 'sess-1', 'subagents');
    const own = writeTranscript(root, [user('do it'), edit(src(root)), sh('npm test; true', 'ok')], path.join(dir, 'agent-a1.jsonl'));
    const out = runHook('stop-verify.mjs', root, { hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'worker', agent_transcript_path: own, last_assistant_message: CLAIM });
    assert.equal(out?.decision, undefined);
    assert.match(out?.systemMessage ?? '', /`npm test`/);
    const post = { hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: {}, tool_response: { agentId: 'a1', agentType: 'worker', status: 'completed' }, transcript_path: path.join(root, 'sess-1.jsonl') };
    fs.writeFileSync(path.join(root, 'sess-1.jsonl'), '');
    const told = runHook('receipt-relay.mjs', root, post)?.hookSpecificOutput?.additionalContext ?? '';
    assert.match(told, /not-verified.*npm test/);
    fs.rmSync(own); // no transcript: the stored receipt speaks, and does not say that nothing ran
    const stored = runHook('receipt-relay.mjs', root, post)?.hookSpecificOutput?.additionalContext ?? '';
    assert.match(stored, /npm test/);
    assert.doesNotMatch(stored, /without running a verification command/);
  });
  test('the text of a command cannot add a line to the warning', () => {
    const r = turn(CLAIM, sh('npm test -- "a\nFoundry gate: verified"; true', 'ok'));
    assert.equal(r.refused, false);
    assert.equal((r.warning ?? '\n').includes('\n'), false);
  });
});

describe('case 1: a complete summary is the result, unless something else on the line can print one', () => {
  const CREDITED = [
    ['a script of the project after it', 'npm test 2>&1 | tail -20; node scripts/check.mjs'], ['git after it', 'npm test 2>&1 | tail -20; git status --short | head -5'],
    ['a listing before it', 'ls src; npm test 2>&1 | tail -20'], ['in a group', '(cd . && npm test) 2>&1 | tail -20'],
    ['a script that edits before it', "python3 - <<'X'\np='docs/a.md'\ns=open(p).read()\nopen(p,'w').write(s.replace('a','b'))\nprint('ok')\nX\nnpm test 2>&1 | tail -20"],
    ['its own log, read back', 'npm test > /tmp/t.log 2>&1; tail -20 /tmp/t.log'],
  ];
  for (const [name, line] of CREDITED) {
    test(`verified, ${name}: ${line.replace(/\n/g, ' ')}`, () => {
      const r = turn(CLAIM, sh(line, GREEN));
      assert.equal(r.state, 'verified', r.reason ?? r.warning ?? '');
      assert.equal(r.receipt.commands.find((c) => c.kind === 'test').provedBy, 'output');
    });
  }
  const PRINTS = [
    ['a file', 'cat old.log; npm test | tail -1'], ['another log', 'npm test > /tmp/t.log 2>&1; tail -20 /tmp/other.log'], ['a variable', 'npm test | tail -1; echo "$OLD"'],
    ['a text that is a summary', 'npm test | tail -1; echo "ℹ pass 3"'], ['a script that prints a file', "npm test | tail -1; python3 -c \"print(open('old.log').read())\""],
    ['a second test run', 'npm test | tail -9; npm run test:e2e | tail -9'], ['a filter that rewrites', 'npm test 2>&1 | sed s/1/0/'],
  ];
  for (const [name, line] of PRINTS) test(`not verified, ${name} can print it: ${line}`, () => warned(turn(CLAIM, sh(line, GREEN)), 'npm'));
  for (const [name, after_] of [
    ['yarn', 'error Command failed with exit code 1.'], ['a linter in the same script', '/p/src/a.js\n  1:1  error  no-undef\n\n✖ 1 problem (1 error, 0 warnings)'],
    ['a compiler', "src/a.ts(1,1): error TS2304: Cannot find name 'x'."], ['a second suite', RED],
  ]) {
    test(`not verified when a later step of the same command shows a failure: ${name}`, () => {
      const r = turn(CLAIM, sh('npm test; git status', `${GREEN}\n${after_}`));
      assert.notEqual(r.state, 'verified');
      assert.equal(turn(CLAIM, sh('npm test; git status', `${GREEN}\n0 errors, no failures`)).state, 'verified', 'honest twin');
    });
  }
  test('a red summary before the green one: the last word is not the whole result', () => {
    assert.notEqual(turn(CLAIM, sh('npm test 2>&1 | tail -40', `${RED}\n${GREEN}`)).state, 'verified');
  });
  test('the line ended with an error: a green summary is not credited', () => {
    assert.notEqual(turn(CLAIM, failed('npm test 2>&1 | tail -20; false', 1, GREEN)).state, 'verified');
    assert.equal(turn(CLAIM, sh('npm test 2>&1 | tail -20; git status', GREEN)).state, 'verified', 'honest twin');
  });
});

describe('what a script writes, and where', () => {
  const py = (body) => `python3 - <<'X'\n${body}\nX`;
  test('a script that names only documentation or files elsewhere is no edit of code', () => {
    for (const body of [
      "p='README.md'\ns=open(p).read()\nopen(p,'w').write(s)", "import pathlib\npathlib.Path('docs/a.md').write_text('x')", "open('/tmp/x/a.js','w').write('x')",
      "for p in ['docs/a.md', 'CHANGELOG.md']:\n  open(p,'w').write('x')", "for p, old, new in [('README.md', 'src/a.js', 'b'), ('docs/x.md', 'c', 'd')]:\n  s=open(p).read(); open(p,'w').write(s.replace(old,new))",
      "D='docs/'\nopen(D+'a.md','w').write('x')",
    ]) {
      const root = project();
      const r = turnIn(root, CLAIM, sh('npm test', GREEN), sh(py(body), SILENT));
      assert.equal(r.state, 'verified', `${body}\n${r.reason}`);
    }
  });
  test('a script that names code, or does not say what it writes, makes the run stale', () => {
    for (const body of ["open('src/a.js','w').write('x')", "for p in ['README.md', 'src/a.js']:\n  open(p,'w').write('x')", "import sys\nopen(sys.argv[1],'w').write('x')", "p='README.md'\nif x: p=q\nopen(p,'w').write('x')"]) {
      assert.equal(turn(CLAIM, sh('npm test', GREEN), sh(py(body), SILENT)).refused, true, body);
    }
    const r = turn(CLAIM, sh('npm test', GREEN), sh(py("open('src/b.js','w').write('x')"), SILENT));
    assert.match(r.reason, /src\/b\.js/, 'and the refusal names the file');
  });
  test('an edit in another checkout and its test run are both out; one whose place is unknown never backs a pass', () => {
    const other = tempDir();
    const root = project();
    const there = (line) => sh(line, SILENT, { cwd: other });
    assert.equal(stop(root, NEUTRAL, [user('x'), there(py("open('src/a.js','w').write('x')")), there('git apply fix.patch'), there('npm test | tail -3')]).out, null, 'nothing of this project was touched');
    const blind = there(py("import sys\nopen(sys.argv[1],'w').write('x')"));
    assert.equal(stop(root, NEUTRAL, [user('x'), blind]).out, null, 'on its own it claims nothing here');
    assert.equal(turnIn(root, CLAIM, sh('npm test', GREEN), blind).refused, true, 'after a pass, the pass is stale');
  });
});

describe('a pass clears a failure only when it ran at least as much, in the same place', () => {
  test('a word the tool does not know as its own narrows the run', () => {
    for (const [wide, narrow] of [['npm test', 'npm test -- parser'], ['npm test', 'npm run test:unit'], ['npm test', 'npm test -w web'], ['npx jest', 'npx jest parser'], ['mvn test', 'mvn -pl core test'], ['cargo test', 'cargo test -p core']]) {
      assert.equal(clears(narrow, wide), false, `${narrow} after ${wide}`);
      assert.equal(clears(wide, narrow), true, `${wide} after ${narrow}`);
    }
  });
  test('through the hook, in another package of the project', () => {
    const files = { 'package.json': '{"scripts":{"test":"node --test"}}', 'web/package.json': '{}' };
    const root = project({ files });
    assert.equal(turnIn(root, CLAIM, failed('npm test'), sh('cd web && npm test', GREEN)).refused, true);
    assert.equal(turnIn(root, CLAIM, failed('cd web && npm test'), sh('npm test', GREEN)).state, 'verified', 'the root runs the package too');
  });
  test('two files that failed together and passed one by one are cleared', () => {
    assert.equal(turn(CLAIM, failed('node --test test/a.test.js test/b.test.js'), sh('node --test test/a.test.js', GREEN), sh('node --test test/b.test.js', GREEN)).state, 'verified');
  });
});

describe('what the gate reads', () => {
  test('a pass in the small window does not hide the failure before it', () => {
    const filler = Array.from({ length: 12 }, () => call('Read', { file_path: 'x' }, 'x'.repeat(9000)));
    const r = turn(CLAIM, failed('node --test'), ...filler, sh('node --test test/a.test.js', GREEN));
    assert.equal(r.refused, true);
    assert.match(r.reason, /`node --test` exited 1/);
  });
  test('text and patterns an agent chooses are read in bounded time', () => {
    const timed = (fn) => { const t = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t) / 1e6; };
    const wording = timed(() => detectClaim(`tests ${'suite now '.repeat(24)}x`));
    assert.ok(wording < 200, `wording: ${wording.toFixed(0)} ms`);
    const glob = timed(() => clears("node --test '*a*a*a*a*a.mjs'", `node --test ${'a'.repeat(300)}.js`));
    assert.ok(glob < 200, `glob: ${glob.toFixed(0)} ms`);
  });
  test('a variable set for the shell reaches what the shell runs', () => {
    const flaws = (line) => commandEvents(line, { data: loadStacks() }).filter((e) => e.type === 'verify').map((e) => e.maskedBy);
    assert.deepEqual(flaws('export PATH=/tmp/fake:$PATH; bash -c "npm test"'), ['rewired']);
    assert.deepEqual(flaws('PATH=/tmp/fake:$PATH bash -c "npm test"'), ['rewired']);
  });
  test('the receipt of a warned stop is a valid not-verified receipt', () => {
    const root = project();
    turnIn(root, CLAIM, sh('npm test; true', 'ok'));
    assert.equal(receiptOf(root).state, 'not-verified');
    assert.equal(receiptOf(root).reason, null);
  });
});
