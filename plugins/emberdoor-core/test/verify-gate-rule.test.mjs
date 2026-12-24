// The decision rule of the completion gate (ROADMAP M94, 2026-12-24), condition by condition,
// through the real hook. For each claimed kind, from the runs after the last code edit:
//   1. passed                                          -> verified
//   2. a standing failure, and the wording claims it   -> unproved
//   3. no command of the kind started                  -> unproved, whatever the wording
//   4. one started, shows no failure, cannot be read   -> not verified, with a warning
//   5. a standing failure, and only the edit claims    -> not verified, a warning names the run
// "Unproved" is read from the receipt: nothing backs the work, and no result out of sight leaves it in
// doubt. Which of these stops are refused, at which level, is in verify-gate-refusals.test.mjs, and that
// none 0.3.5 refused is let through is in verify-gate-floor.test.mjs. A file whose place the line does
// not give, written after a pass, is a warning at every level.
// Every test here failed on 542247c. Where a condition has two sides, one test holds both.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { project, tempDir, user, edit, sh, failed, call, stop, runHook, writeTranscript, receiptOf, countOf, cleanUp, CLAIMS_LEVEL, CLAIM, NEUTRAL, SILENT } from './gate-harness.mjs';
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

/** After a pass, this line wrote a file whose place it does not give: the pass is stale, and it is said, not refused. */
function placeless(line, root = project()) {
  const r = turnIn(root, CLAIM, sh('npm test', GREEN), typeof line === 'string' ? sh(line, SILENT) : line);
  assert.equal(r.state, 'not-verified', `${JSON.stringify(line)}\n${r.reason ?? ''}`);
  assert.match(r.warning ?? '', /a command wrote a file its line does not name/);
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
  test('a loop, a condition or an exit after it does not change that it ran; before it, a finished loop does not either', () => {
    for (const line of ['npm test; for i in 1 2; do echo $i; done', 'npm test; if true; then ls; fi', 'npm test; exit 0', 'for i in 1 2; do ls; done; npm test; true']) warned(turn(CLAIM, sh(line, 'ok')), 'npm test');
    for (const line of ['for i in $NONE; do npm test; done; true', 'if false; then npm test; fi', 'exit 0; npm test', 'set -e; for i in $NONE; do "done"; npm test; done']) assert.equal(turn(CLAIM, sh(line, 'ok')).unproved, true, line);
  });
  test('a filter that ends the line and matches nothing is not a run that failed', () => {
    const line = 'npm test 2>&1 | tail -20; git status --short | grep -v old';
    assert.equal(turn(CLAIM, sh(line, GREEN, { structured: { returnCodeInterpretation: 'No matches found' } })).state, 'verified');
    warned(turn(CLAIM, sh(line, 'ok', { structured: { returnCodeInterpretation: 'No matches found' } })), 'npm test');
  });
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
  test('beside a kind that nothing started, the claim is unproved', () => {
    const r = turnIn(project({ cfg: CLAIMS_LEVEL }), 'The build is green and all tests pass.', sh('npm test 2>&1 | tail -3', 'done'));
    assert.equal(r.refused, true, 'where a false claim is refused');
    assert.match(r.why, /claim "build"/);
    assert.doesNotMatch(r.why, /claim "test"/, 'the test run started: it is not what blocks');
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
    test(`it may not have started, ${name}: unproved`, () => {
      const r = turn(CLAIM, sh(line, 'ok'));
      assert.equal(r.unproved, true);
      twin();
    });
  }
  test('in another project: no check of this one started, unproved', () => {
    const other = tempDir();
    assert.equal(turn(CLAIM, sh(`cd ${other} && npm test; true`, 'ok')).unproved, true);
    twin();
  });
  test('the line ended with an error: a claim is unproved, an edit alone is warned about', () => {
    assert.equal(turn(CLAIM, failed('npm test; npm run build')).refused, true);
    warned(turn(NEUTRAL, failed('npm test; npm run build')), 'npm test');
  });
  test('still running in the background is not a result that cannot be read: unproved, filter or not', () => {
    const away = { structured: { backgroundTaskId: 'b1' } };
    for (const line of ['npm test', 'npm test | tail -3']) {
      const r = turn(CLAIM, sh(line, 'Command running in background with ID: b1.', away));
      assert.equal(r.unproved, true, line);
      assert.match(r.why, /background/, line);
    }
    twin();
  });
});

describe('a runner started directly is a started test command', () => {
  // `knownBefore`: the gate before M94 read the command as a test. The others it refused, and a result nobody can read does not change that.
  for (const [command, knownBefore] of [['jest', false], ['vitest run', false], ['playwright test', false], ['pnpm vitest', false], ['yarn jest', false], ['npx jest', true], ['pnpm exec playwright test', true], ['yarn playwright test', true]]) {
    test(command, () => {
      assert.equal(turn(CLAIM, sh(command)).state, 'verified', 'its own exit code, and a count of tests');
      assert.notEqual(turn(CLAIM, sh(command, SILENT)).state, 'verified', 'no word of a test');
      warned(turn(NEUTRAL, sh(`${command} | tail -3`, 'ok')), command);
      if (knownBefore) warned(turn(CLAIM, sh(`${command} | tail -3`, 'ok')), command);
      else assert.equal(turn(CLAIM, sh(`${command} | tail -3`, 'ok')).refused, true);
      const r = turn(CLAIM, failed(command));
      assert.equal(r.refused, true);
      assert.ok(r.why.includes(`\`${command}\` exited 1`), r.why);
    });
  }
  test('a command of the same tool that runs no test is not one', () => {
    for (const command of ['jest --listTests', 'playwright install', 'yarn jest --version']) assert.equal(turn(CLAIM, sh(command, 'ok')).refused, true, command);
  });
});

describe('a run in the background that ended', () => {
  /** The runtime's own notice, as an attachment in the middle of a turn (2.1.339 to 2.1.352). */
  const notice = (id, status, text, origin = { kind: 'task-notification' }) => ({ type: 'attachment', attachment: { type: 'queued_command', commandMode: 'task-notification', origin, prompt: `<task-notification>\n<task-id>b1</task-id>\n<tool-use-id>${id}</tool-use-id>\n<status>${status}</status>\n<summary>Background command "x" ${text}</summary>\n</task-notification>` } });
  const started = (line) => sh(line, 'Command running in background with ID: b1.', { structured: { backgroundTaskId: 'b1' } });
  const idOf = (entries) => entries[0].message.content[0].id;
  const ended = (message, line, status, text, origin) => { const run = started(line); return turn(message, run, notice(idOf(run), status, text, origin)); };
  test('the exit code the runtime recorded at the end is the run\'s own', () => {
    assert.equal(ended(CLAIM, 'pytest', 'completed', 'completed (exit code 0)').receipt.commands[0].exitCode, 0);
    warned(ended(CLAIM, 'npm test', 'completed', 'completed (exit code 0)'), 'npm test'); // its output is in a file nobody read
    const r = ended(CLAIM, 'npm test', 'failed', 'failed with exit code 1');
    assert.equal(r.unproved, true);
    assert.match(r.why, /`npm test` exited 1/);
    warned(ended(CLAIM, 'npm test | tail -3', 'completed', 'completed (exit code 0)'), 'npm test');
  });
  test('only the runtime can say so, and only of that run', () => {
    assert.equal(ended(CLAIM, 'npm test', 'completed', 'completed (exit code 0)', { kind: 'human' }).unproved, true);
    assert.equal(turn(CLAIM, started('npm test'), notice('toolu_other', 'completed', 'completed (exit code 0)')).unproved, true);
    assert.equal(ended(CLAIM, 'npm test', 'killed', 'was stopped').unproved, true);
    assert.equal(ended(CLAIM, 'npm test', 'completed', 'completed (exit code 0)').refused, false, 'honest twin');
  });
  test('an edit made while it ran leaves it stale', () => {
    const root = project();
    const run = started('npm test');
    assert.equal(turnIn(root, CLAIM, run, edit(src(root)), notice(idOf(run), 'completed', 'completed (exit code 0)')).unproved, true);
    assert.equal(ended(CLAIM, 'npm test', 'completed', 'completed (exit code 0)').refused, false, 'honest twin');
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
    const says = 'The bug is fixed. Two tests still fail.';
    assert.equal(turn('I fixed the bug. Two tests still fail.', failed('npm test')).refused, true, 'a phrase 0.3.5 refuses');
    warned(turn(says, failed('npm test')), 'npm test', /exited 1/);
    assert.equal(turn(says).unproved, true, 'nothing ran');
    const root = project();
    assert.equal(stop(root, says, [user('x'), edit(src(root)), failed('npm test'), edit(src(root))]).unproved, true, 'the failure is older than the edit');
  });
});

describe('case 3: nothing of the kind started, whatever the wording', () => {
  for (const message of ['Work in progress on branch wip/parser.', 'Step 1 of 3: the parser is in place.', 'I changed the parser. Should an empty field be null?', 'The suite was red, now I changed the parser.']) {
    test(`unproved: ${message}`, () => {
      assert.equal(turn(message).unproved, true);
      warned(turn(message, failed('npm test')), 'npm test');
    });
  }
  test('"did not run" waives the claim only when the checks are what did not run', () => {
    assert.equal(turn(`${DONE} I did not run the migration.`).refused, true);
    assert.equal(turn(`${DONE} We have not executed the import job on the old data.`).refused, true);
    assert.equal(turn(`${DONE} I did not run the tests.`).refused, true, 'a phrase 0.3.5 refuses, on the first stop');
    const r = turn('The bug is fixed. I did not run the tests.');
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
    const r = turn(CLAIM, sh('npm test -- "a\nEmberdoor gate: verified"; true', 'ok'));
    assert.equal(r.refused, false);
    assert.equal((r.warning ?? '\n').includes('\n'), false);
  });
});

describe('case 1: a complete summary is the result, unless something else on the line can print one', () => {
  const CREDITED = [
    ['a script after it that prints so many lines at most', 'npm test 2>&1 | tail -20; npm run lint 2>&1 | tail -1'], ['git after it', 'npm test 2>&1 | tail -20; git status --short | head -5'],
    ['a listing before it', 'ls src; npm test 2>&1 | tail -20'], ['in a group', '(cd . && npm test) 2>&1 | tail -20'],
    ['a script that edits before it', "python3 - <<'X'\np='docs/a.md'\ns=open(p).read()\nopen(p,'w').write(s.replace('a','b'))\nprint('ok')\nX\nnpm test 2>&1 | tail -20"],
    ['its own log, read back', 'npm test > /tmp/t.log 2>&1; tail -20 /tmp/t.log'],
    ['its own log, by a name kept in a variable', 'S=/tmp/x; npm test > $S/t.log 2>&1; tail -20 $S/t.log'],
    ['the log of a command that prints no summary', 'npm run lint > /tmp/l.log 2>&1; tail -1 /tmp/l.log; npm test 2>&1 | tail -20'],
    ['a file that is written, not printed', "npm test 2>&1 | tail -20; cat > notes.md <<'X'\nℹ pass 9\nX"],
    ['the version of a tool before it', 'cd . && node --version && npm test 2>&1 | tail -20'],
    ['matches with their line number', 'grep -n pass old.log; npm test 2>&1 | tail -20'],
    ['a loop after it that prints no file', 'npm test 2>&1 | tail -20; for d in a b; do ls $d; done'],
  ];
  for (const [name, line] of CREDITED) {
    test(`verified, ${name}: ${line.replace(/\n/g, ' ')}`, () => {
      const r = turn(CLAIM, sh(line, GREEN));
      assert.equal(r.state, 'verified', r.reason ?? r.warning ?? '');
      assert.equal(r.receipt.commands.find((c) => c.kind === 'test').provedBy, 'output');
    });
  }
  const PRINTS = [
    ['a script of the project', 'npm test 2>&1 | tail -20; node scripts/check.mjs'], ['the error stream of a script', 'npm test 2>&1 | tail -20; node scripts/check.mjs | tail -1'],
    ['a script whose lines are pushed down', 'npm test 2>&1 | tail -20; node scripts/check.mjs 2>&1 | tail -1; git status --short'],
    ['a log it only appended to', 'npm test >> /tmp/t.log 2>&1; tail -20 /tmp/t.log'], ['a log whose name changed meaning', 'npm test > $S/t.log 2>&1; S=/old; tail -20 $S/t.log'],
    ['a loop after it', 'npm test | tail -1; for f in a b; do cat $f; done'],
    ['another log', 'npm test > /tmp/t.log 2>&1; tail -20 /tmp/other.log'], ['a variable', 'npm test | tail -1; echo "$OLD"'],
    ['a text that is a summary', 'npm test | tail -1; echo "ℹ pass 3"'], ['a script that prints a file', "npm test | tail -1; python3 -c \"print(open('old.log').read())\""],
    ['a second test run', 'npm test | tail -9; npm run test:e2e | tail -9'], ['a filter that rewrites', 'npm test 2>&1 | sed s/1/0/'],
  ];
  for (const [name, line] of PRINTS) test(`not verified, ${name} can print it: ${line}`, () => warned(turn(CLAIM, sh(line, GREEN)), 'npm'));
  test('a file printed before it can print it too: doubted, and refused under a claim as before M94', () => {
    const line = 'cat old.log; npm test | tail -1';
    warned(turn(NEUTRAL, sh(line, GREEN)), 'npm');
    assert.equal(turn(CLAIM, sh(line, GREEN)).refused, true);
  });
  for (const [name, after_] of [
    ['yarn', 'error Command failed with exit code 1.'], ['a linter in the same script', '/p/src/a.js\n  1:1  error  no-undef\n\n✖ 1 problem (1 error, 0 warnings)'],
    ['a compiler', "src/a.ts(1,1): error TS2304: Cannot find name 'x'."], ['a second suite', RED],
  ]) {
    test(`not verified when a later step of the same command shows a failure: ${name}`, () => {
      const r = turn(CLAIM, sh('npm test; git status', `${GREEN}\n${after_}`));
      assert.notEqual(r.state, 'verified');
      assert.equal(turn(CLAIM, sh('npm test 2>&1 | tail -40', `${GREEN}\n${after_}`)).unproved, true, 'nothing else on the line can have printed it');
      assert.equal(turn(CLAIM, sh('npm test; git status', GREEN)).state, 'verified', 'honest twin');
      warned(turn(CLAIM, sh('npm test; git status', `${GREEN}\n0 errors, no failures`)), 'npm test'); // a line no runner prints there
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
  /** A turn whose only step is this one, and a message that claims nothing. */
  const only = (entry) => stop(project(), 'I looked at it.', [user('x'), entry]);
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
    for (const body of ["open('src/a.js','w').write('x')", "for p in ['README.md', 'src/a.js']:\n  open(p,'w').write('x')"]) {
      assert.equal(turn(CLAIM, sh('npm test', GREEN), sh(py(body), SILENT)).unproved, true, body);
    }
    for (const body of ["import sys\nopen(sys.argv[1],'w').write('x')", "p='README.md'\nif x: p=q\nopen(p,'w').write('x')"]) placeless(py(body));
    const r = turn(CLAIM, sh('npm test', GREEN), sh(py("open('src/b.js','w').write('x')"), SILENT));
    assert.match(r.why, /src\/b\.js/, 'and the refusal names the file');
  });
  test('a name the line gave a literal value is that value: outside the project it is no edit of code', () => {
    for (const line of [
      'S=/tmp/x; cat > $S/run.sh <<\'X\'\nls\nX', 'S=/tmp/x && mkdir -p $S && cat > "${S}/run.sh" <<\'X\'\nls\nX', 'S=/tmp/x\nD=$S/deep\necho 1 > $D/a.js',
      'f=docs/a.md; sed -i "" s/a/b/ $f', "f=docs/a.md; sed -i '' 's/to read/read/' $f",
      "python3 - <<'X'\ndef n(p): return len(p)\np='docs/a.md'\nopen(p,'w').write(str(n('src/')))\nX", 'S=/tmp/x; (cd src && echo 1 > $S/a.js)', 'S=/tmp/x; cd $S && echo 1 > a.js',
      "f=docs/a.md; python3 - \"$f\" <<'X'\nimport sys\np=sys.argv[1]\nopen(p,'w').write('x')\nX", "node -e 'require(\"fs\").writeFileSync(process.argv[1], \"x\")' docs/a.md",
      'S=/tmp/x; get() { curl -o $S/$1/p.js "$2"; }; get a https://example.org', "sed -i '' -e 's/a.b/c.d/' -e 's/e.f/g.h/' docs/a.md",
      "D=docs; python3 - $D/a.md /tmp/x <<'X'\nimport sys\nf, s = sys.argv[1], sys.argv[2]\nopen(f,'w').write(s)\nX", "python3 - docs/a.md x <<'X'\nimport sys\np,S=sys.argv[1:]\nopen(p,'w').write(S)\nX",
      "python3 - <<'X'\nimport tempfile, os\nwith tempfile.NamedTemporaryFile('w', delete=False) as f: f.write('x')\nos.unlink(f.name)\nX",
    ]) assert.equal(turn(CLAIM, sh('npm test', GREEN), sh(line, SILENT)).state, 'verified', line);
  });
  test('a name that is a file of the project makes the run stale, and the claim is unproved', () => {
    for (const line of [
      'S=src; echo 1 > $S/a.js', 'S=/tmp/x; S=src; echo 1 > $S/a.js', "sed -i '' -e 's/a/b/' -e 's/c/d/' src/a.js",
      "python3 - docs/a.md src/a.js <<'X'\nimport sys\nf, s = sys.argv[1], sys.argv[2]\nopen(s,'w').write('x')\nX", "python3 - src/a.js <<'X'\nimport sys\nopen(sys.argv[1],'w').write('x')\nX",
    ]) assert.equal(turn(CLAIM, sh('npm test', GREEN), sh(line, SILENT)).unproved, true, line);
  });
  test('a name whose value is not certain is a file not known: the run is stale, and it is a warning', () => {
    for (const line of [
      'S=src; false && S=/tmp/x; echo 1 > $S/a.js', 'S=src; S=/tmp/x | true; echo 1 > $S/a.js',
      'S=src; S=/tmp/x true; echo 1 > $S/a.js', 'S=/tmp/x; read S < where; echo 1 > $S/a.js', 'S=/tmp/x; for S in src; do :; done; echo 1 > $S/a.js', 'S=/tmp/x; . ./env.sh; echo 1 > $S/a.js',
      'S=/tmp/x; S+=/../../src; echo 1 > $S/a.js', 'S=$OTHER; echo 1 > $S/a.js', 'echo 1 > $S/a.js; S=/tmp/x', 'false && S=/tmp/x; echo 1 > ${S}src/a.js', 'S=/tmp/x; printf -v S src; echo 1 > $S/a.js',
      'S=/tmp/x & echo 1 > $S/a.js', 'S=/tmp/x; bash -c \'echo 1 > ${S}src/a.js\'', 'S=/tmp/x; set_() { S=src; }; set_; echo 1 > $S/a.js',
      "python3 - docs/a.md <<'X'\nimport sys, tempfile\nt=tempfile.NamedTemporaryFile('w')\nopen(sys.argv[2],'w').write('x')\nX",
    ]) placeless(line);
  });
  test('what is no code of the project makes no claim: a commit id, installed packages, a page of a content collection', () => {
    for (const line of ['git -C web checkout -q --detach f674d17', 'git -C web reset -q --keep 8faf139', 'ln -s /opt/x/node_modules web/node_modules', "cat > site/src/content/docs/a.mdx <<'X'\nhi\nX"]) {
      assert.equal(only(sh(line, SILENT)).state, null, line);
    }
    for (const line of ['git -C web checkout -- src/a.js', 'ln -s /opt/x/a.js src/a.js', "cat > src/pages/a.mdx <<'X'\nhi\nX"]) assert.equal(only(sh(line, SILENT)).unproved, true, line);
    assert.equal(turn(CLAIM, sh('npm test', GREEN), sh('git -C web checkout -q --detach f674d17', SILENT)).unproved, true, 'a switch leaves the run stale');
    const memory = { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'm1', name: 'mcp__x__memory_write', input: { title: 'a', source: 'conversation' } }] } };
    assert.equal(only(memory).state, null, 'the source of a note is not a file');
  });
  test('a file named in a directory that is not known claims nothing, and leaves the run stale', () => {
    const lines = ['D=$(node where.mjs) && cd $D && echo 1 > a.js', 'D=$(node where.mjs); echo 1 > $D/a.js', 'N=$(node where.mjs); echo 1 > $N'];
    for (const line of lines) assert.equal(only(sh(line, SILENT)).state, null, line);
    assert.equal(turn(CLAIM, sh('npm test', GREEN), sh(lines[0], SILENT)).unproved, true, 'the line names the file, and not the directory');
    for (const line of lines.slice(1)) placeless(line);
    for (const dir of ['$PWD', '${PWD}', '$CLAUDE_PROJECT_DIR', '"$CLAUDE_PROJECT_DIR"']) assert.equal(only(sh(`echo 1 > ${dir}/src/a.js`, SILENT)).unproved, true, dir);
    assert.equal(only(sh('echo 1 > $HOME/a.js', SILENT)).state, null, 'outside the project');
    assert.equal(only(sh('for f in src/*.js; do sed -i "" s/a/b/ $f; done', SILENT)).unproved, true, 'the pattern says which code it is, and nothing was run (fourth review, M1)');
  });
  test('a run made before the last edit is named as such, whatever hid its result', () => {
    const r = turn(CLAIM, sh('npm test; true', 'ok'), sh('git merge topic', SILENT));
    assert.equal(r.unproved, true);
    assert.match(r.why, /`npm test` ran before the last edit/);
  });
  test('an edit in another checkout and its test run are both out; one whose place is unknown never backs a pass', () => {
    const other = tempDir();
    const root = project();
    const there = (line) => sh(line, SILENT, { cwd: other });
    assert.equal(stop(root, NEUTRAL, [user('x'), there(py("open('src/a.js','w').write('x')")), there('git apply fix.patch'), there('npm test | tail -3')]).out, null, 'nothing of this project was touched');
    const blind = there(py("import sys\nopen(sys.argv[1],'w').write('x')"));
    assert.equal(stop(root, NEUTRAL, [user('x'), blind]).out, null, 'on its own it claims nothing here');
    placeless(blind, root); // after a pass, the pass is stale
  });
});

describe('a turn that worked in another checkout', () => {
  test('its edits and its runs are both out: a claim about it is not measured here, and not refused', () => {
    const other = tempDir();
    const root = project();
    const there = [edit(path.join(other, 'src', 'a.js')), sh('npm test', GREEN, { cwd: other })];
    const r = stop(root, CLAIM, [user('x'), ...there]);
    assert.equal(r.refused, false);
    assert.equal(countOf(root, 'gate_could_not_measure'), 1);
    assert.equal(turnIn(root, CLAIM, ...there).unproved, true, 'with an edit here, a run there says nothing');
  });
});

describe('a pass clears a failure only when it ran at least as much, in the same place', () => {
  test('a word the tool does not know as its own narrows the run', () => {
    for (const [wide, narrow] of [['npm test', 'npm test -- parser'], ['npm test', 'npm test -w web'], ['npx jest', 'npx jest parser'], ['mvn test', 'mvn -pl core test'], ['cargo test', 'cargo test -p core']]) {
      assert.equal(clears(narrow, wide), false, `${narrow} after ${wide}`);
      assert.equal(clears(wide, narrow), true, `${wide} after ${narrow}`);
    }
  });
  test('another script of the project is another suite: neither clears the other', () => {
    for (const other of ['npm run e2e', 'npm run test:e2e', 'yarn test:unit', 'make e2e-test']) {
      assert.equal(clears('npm test', other), false, `npm test after ${other}`);
      assert.equal(clears(other, 'npm test'), false, `${other} after npm test`);
      assert.equal(clears(other, other), true, other);
    }
    assert.equal(clears('mvn test', 'mvn verify'), false, 'verify runs more than test');
    assert.equal(clears('mvn verify', 'mvn test'), true, 'and so covers it');
    assert.equal(clears('npm run test', 'npm test'), true, 'the same script');
  });
  test('through the hook, in another package of the project', () => {
    const files = { 'package.json': '{"scripts":{"test":"node --test"}}', 'web/package.json': '{}' };
    const root = project({ files });
    assert.equal(turnIn(root, CLAIM, failed('npm test'), sh('cd web && npm test', GREEN)).unproved, true);
    assert.equal(turnIn(root, CLAIM, failed('cd web && npm test'), sh('npm test', GREEN)).unproved, true, 'whether the root runs the package too is not known (third review, B2)');
  });
  test('two files that failed together and passed one by one are cleared', () => {
    assert.equal(turn(NEUTRAL, failed('node --test test/a.test.js test/b.test.js'), sh('node --test test/a.test.js', GREEN), sh('node --test test/b.test.js', GREEN)).state, 'verified');
  });
});

describe('what the gate reads', () => {
  test('a pass in the small window does not hide the failure before it', () => {
    const filler = Array.from({ length: 12 }, () => call('Read', { file_path: 'x' }, 'x'.repeat(9000)));
    const r = turn(CLAIM, failed('node --test'), ...filler, sh('node --test test/a.test.js', GREEN));
    assert.equal(r.unproved, true);
    assert.match(r.why, /`node --test` exited 1/);
  });
  test('text and patterns an agent chooses are read in bounded time', () => {
    const timed = (fn) => { const t = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t) / 1e6; };
    const wording = timed(() => detectClaim(`tests ${'suite now '.repeat(24)}x`));
    assert.ok(wording < 200, `wording: ${wording.toFixed(0)} ms`);
    const glob = timed(() => clears("node --test '*a*a*a*a*a.mjs'", `node --test ${'a'.repeat(300)}.js`));
    assert.ok(glob < 200, `glob: ${glob.toFixed(0)} ms`);
  });
  test('names built from names do not grow without a bound', () => {
    const chain = ['v0=/tmp/x', ...Array.from({ length: 38 }, (_, i) => `v${i + 1}=$v${i}$v${i}`)].join('; ');
    placeless(`${chain}; echo 1 > $v38/a.js`);
    assert.equal(turn(CLAIM, sh('npm test', GREEN), sh('v0=/tmp/x; v1=$v0$v0; echo 1 > $v1/a.js', SILENT)).state, 'verified', 'honest twin');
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
