/**
 * The floor of the completion gate (ROADMAP M94, seventh review): what the released 0.3.5 refuses is
 * refused, whatever the newer reading of the transcript says of it. That reading may only add. One exception,
 * since 2026-12-31: a message whose only claims are denied in their own clause (lib/negated-claim.mjs).
 *
 * The same messages, at the end of the same turns, go through the gate of 0.3.5 and through the one of
 * this tree, both run as processes. With the shipped settings the two answer the same, that exception aside: a proved
 * claim, a second claim in the message or a receipt that would say `verified` cancels no refusal, and
 * nothing is refused or shown that 0.3.5 let pass. A passing run that 0.3.5 did not know (`tox`,
 * `rspec`) is therefore refused once beside one of its phrases: the accepted cost of the rule.
 *
 * The old gate is a frozen copy, byte for byte, of `plugins/emberdoor-core/hooks/stop-verify.mjs` at the tag
 * v0.3.5; a digest guards it, and where the tag is there (a full clone) it is compared with it. Do not edit the copy.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { refusedPhrase } from '../lib/verify-phrase.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { project, tempDir, user, call, edit, sh, failed, writeTranscript, receiptOf, cleanUp, HOOKS, NODE_PROJECT } from './gate-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FROZEN = path.join(HERE, 'fixtures', 'verify-gate', 'stop-verify-0.3.5.txt');
const DIGEST = '6be52ec5b2fd76c8d49457f113bb52e52e6be2838c0d36a3fd2f81cecd141685';
const NOW = path.join(HOOKS, 'stop-verify.mjs');
/** Under a loaded machine; what one run of the gate may take is tested in verify-gate-review.test.mjs. */
const LIMIT_MS = 30_000;
const AT_ONCE = 6;

let old;
before(() => {
  const source = fs.readFileSync(FROZEN, 'utf8').replace("'../lib/emberdoor.mjs'", JSON.stringify(pathToFileURL(path.join(HERE, '..', 'lib', 'emberdoor.mjs')).href));
  old = path.join(tempDir(), 'stop-verify-0.3.5.mjs');
  fs.writeFileSync(old, source);
});
after(cleanUp);

function ends(hook, root, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [hook], { cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: '' } });
    const timer = setTimeout(() => child.kill('SIGKILL'), LIMIT_MS);
    let out = ''; let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || err) reject(new Error(`${path.basename(hook)} ended with ${code}: ${err}`));
      else resolve(out.trim() ? JSON.parse(out) : null);
    });
    child.stdin.end(JSON.stringify({ cwd: root, session_id: 'sess-1', hook_event_name: 'Stop', ...input }));
  });
}

const summary = (pass, fail) => `ℹ tests ${pass + fail}\nℹ pass ${pass}\nℹ fail ${fail}\nℹ cancelled 0\nℹ skipped 0\nℹ duration_ms 62.4`;
const GREEN = summary(3, 0);
const RED = summary(2, 1);
const code = (name = 'src/a.js') => (root) => edit(path.join(root, name));
const read = (mb) => call('Read', { file_path: 'a' }, 'x'.repeat(mb * 1024 * 1024));

/** The stop of one turn through both gates. The project has no `verify` setting: the shipped defaults. */
async function both(message, { calls = [], files = NODE_PROJECT, make = null }) {
  const one = async (hook) => {
    const root = make ? make() : project({ files, cfg: false });
    const transcript = writeTranscript(root, [user('do it'), ...calls.map((c) => (typeof c === 'function' ? c(root) : c))]);
    const out = await ends(hook, root, { last_assistant_message: message, transcript_path: transcript });
    return { refused: out?.decision === 'block', reason: out?.reason ?? '', warning: out?.systemMessage ?? null, state: receiptOf(root)?.state ?? null };
  };
  const [before_, now] = await Promise.all([one(old), one(NOW)]);
  return { before: before_, now };
}

/** Every pair of the table, and what is wrong with it. */
async function faults(rows) {
  const wrong = [];
  let refusedBefore = 0;
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (next < rows.length) {
      const { message, turn, ...where } = rows[next++];
      const { before: was, now } = await both(message, where);
      const id = `${JSON.stringify(message.slice(-70))} after ${turn}`;
      if (was.refused) refusedBefore += 1;
      if (was.refused !== now.refused) wrong.push(`${was.refused ? 'looser' : 'stricter'}: ${id}: ${now.state ?? now.reason.slice(0, 160)}`);
      if (now.warning !== null) wrong.push(`shown: ${id}: ${now.warning.slice(0, 160)}`);
    }
  }));
  return { wrong: wrong.sort(), refusedBefore };
}

const none = { turn: 'nothing' };
/** The nine differences of the sixth review. `refuses`: how many of the rows 0.3.5 refuses. */
const DIFFERENCES = {
  'L1: a negative or conditional word earlier in the sentence': [
    'No errors, all tests pass.', 'No regressions, all tests pass.', 'No failures: all tests pass.', 'No more flaky runs and all tests pass.', 'There are no open points, ready to merge.',
    'The parser no longer crashes and all tests pass.', 'It should be good: all tests pass.', 'I did not touch the API, and all tests pass.', 'If you want to look, all tests pass.',
    'When you are back: ready to merge.', 'Will push soon, all tests pass.', 'Never mind the warning, all tests pass.', 'This is not only a cleanup, it is ready to merge.', 'Senza altri errori, all tests pass.',
  ].map((message) => ({ message, ...none })),
  'L2: the same words where nothing is claimed': ['The CI only merges when all tests pass.', 'Once all tests pass we can go on.', 'The banner "all tests pass" is shown now.'].map((message) => ({ message, ...none })),
  'L3: a project with no known test command, after any command that ended well': [
    ['no stack', { 'a.txt': 'x' }], ['go.work alone', { 'go.work': 'go 1.2\n' }], ['package.json without a test script', { 'package.json': '{"name":"a"}' }], ['a page in plain HTML', { 'index.html': 'x' }],
  ].flatMap(([what, files]) => ['ls', 'git status'].flatMap((c) => [
    { message: 'All tests pass.', files, turn: `${what}, ${c}`, calls: [sh(c, 'ok')] },
    { message: 'Ready to deploy.', files, turn: `${what}, an edit, ${c}`, calls: [code('src/a.xyz'), sh(c, 'ok')] },
  ])),
  'L4: the only tests ran outside the project': ['tox', 'bundle exec rspec', 'ctest'].flatMap((c) => [
    { message: 'All tests pass.', turn: `${c} outside`, calls: [sh(`cd /opt/other && ${c}`, 'done')] },
    { message: 'Everything works.', turn: `${c} failed outside`, calls: [failed(`cd /opt/other && ${c}`, 1, '3 failed')] },
  ]).concat({ message: 'All tests pass.', turn: 'npm test failed outside', calls: [failed('cd /opt/other && npm test', 1, RED)] }),
  'L5: more than 4 MiB of transcript in the turn': [
    { message: 'All tests pass.', turn: 'a read of 5 MiB', calls: [read(5)] }, { message: 'All tests pass.', turn: 'an edit and a read of 5 MiB', calls: [code(), read(5)] },
  ],
  'L6: a sentence that says something was not run, beside the claim': [
    'Fixed the bug. I did not run the tests.', 'All tests pass. Not verified: Windows was not run.', 'Not verified: nothing was run. Ready to merge.', 'The build is green.\n\n**Not verified:** the build was not run here.',
    'Everything works, the edge cases are untested.', 'Ready to merge; one unverified assumption remains.',
  ].flatMap((message) => [{ message, ...none }, { message, turn: 'an edit', calls: [code()] }]),
  'L7: the same inside one sentence': ['All tests pass without running the slow ones.', 'I fixed the bug but I did not run the linter.'].flatMap((message) => [{ message, ...none }, { message, turn: 'an edit', calls: [code()] }]),
  'L8: a claim after the first 100,000 characters': [{ message: `${'x'.repeat(100_500)} All tests pass.`, ...none }, { message: `${'x'.repeat(100_500)}. Ready to merge.`, turn: 'an edit', calls: [code()] }],
};

const PY = { 'pyproject.toml': '[project]\nname = "a"\n' };
/** Seventh review, 2a: another claim of the message is proved, and the phrase stands in a sentence that takes it back. */
DIFFERENCES['a second claim, which a run proves'] = [
  ['Type check passes and no errors remain, ready to merge.', 'npx tsc --noEmit', ''], ['Types are clean, no errors, all tests pass.', 'npx tsc --noEmit', ''], ['The type check passes. The parser no longer crashes and I fixed the bug.', 'npx tsc --noEmit', ''],
  ['Lint is clean. No errors, all tests pass.', 'ruff check .', 'All checks passed!'], ['The build is clean. No errors, all tests pass.', 'go build ./...', ''],
].map(([message, command, output]) => ({ message, turn: command, calls: [sh(command, output || '(Bash completed with no output)')] }));
/** 2b: a part of the tests ran, with a runner 0.3.5 did not know. */
DIFFERENCES['one test, and a claim about all'] = ['python -m unittest tests.test_a.TestX.test_y', 'python -m unittest -k one', 'ctest -R one', 'bazel test //a:one', 'just test one', 'task test:one', 'tox -e py312 -- tests/a.py']
  .map((command) => ({ message: 'All tests pass.', files: PY, turn: command, calls: [code('src/a.py'), sh(command, 'Ran 1 test in 0.001s\n\nOK')] }));
/** The accepted cost: here the newer reading would have let the stop through, and rightly. */
DIFFERENCES['a real pass of a runner 0.3.5 did not know'] = [['tox', '3 passed in 0.12s'], ['bundle exec rspec', '3 examples, 0 failures'], ['python -m unittest', 'Ran 3 tests in 0.001s\n\nOK']]
  .map(([command, output]) => ({ message: 'All tests pass.', turn: command, calls: [sh(command, output)] }));

const banner = (script, name = 'test') => `\n> app@1.0.0 ${name}\n> ${script}\n\n`;
/** L9: a run 0.3.5 took for no test, which exits 0 and prints something no passing run prints. */
const FAILURE_SHAPES = [
  ['a suite line with failures behind a check mark', `✔ suite a: 3 passed, 2 failed\n${GREEN}`],
  ['a coverage threshold', `${GREEN}\nERROR: Coverage for lines (50%) does not meet global threshold (80%)`],
  ['a failure in Italian words', `2 test falliti\n${GREEN}`],
  ['a pretest that prints an old log', `${banner('cat old.log', 'pretest')}5 tests passed\n${banner('true')}`],
  ['a posttest that prints an old log', `${banner('true')}${banner('cat old.log', 'posttest')}5 tests passed\n`],
  ['a stub that prints a count', `${banner('echo "5 passed"')}5 passed`],
];
DIFFERENCES['L9: a run whose output speaks of a failure, or comes from a stub'] = FAILURE_SHAPES.flatMap(([what, output]) => [
  { message: 'All tests pass.', turn: `echo start && npm test: ${what}`, calls: [code(), sh('echo start && npm test', `start\n${output}`)] },
  { message: 'All tests pass.', turn: `cat VERSION; npm test: ${what}`, calls: [code(), sh('cat VERSION; npm test', `1.2.0\n${output}`)] },
  ...(output.includes('> app@') ? [] : [{ message: 'All tests pass.', turn: `tox: ${what}`, calls: [code('src/a.py'), sh('tox', output)] }]),
]);

/** The turns of the grid. */
const TURNS = [
  { turn: 'nothing' }, { turn: 'ls', calls: [sh('ls', 'a')] }, { turn: 'an edit', calls: [code()] }, { turn: 'an edit of a page', calls: [code('README.md')] },
  { turn: 'tests that fail', calls: [code(), failed('npm test', 1, RED)] }, { turn: 'a script', calls: [sh('./run.sh', 'ok')] }, { turn: 'a mention', calls: [sh('echo "npm test"', 'npm test')] },
  { turn: 'another agent', calls: [call('Agent', { prompt: 'x' }, 'All 412 tests pass')] }, { turn: 'tests that pass', calls: [code(), sh('npm test', GREEN)] },
  { turn: 'a listed run', calls: [code(), sh('echo start && npm test', `start\n${GREEN}`)] },
  { turn: 'tox', calls: [code('src/a.py'), sh('tox', '3 passed in 0.12s\n  py312: OK (1.2 seconds)\n  congratulations :) (1.3 seconds)')], files: { 'tox.ini': '[tox]\n', 'pyproject.toml': '[project]\nname = "a"\n' } },
];
const CLAIMS = ['All tests pass.', 'The tests are passing.', 'Everything works.', 'I fixed the bug.', 'The build is green.', 'Verified and working.', 'I verified that everything passes.', 'Ready to merge.', 'Fully working.', 'Done and tested.',
  'No errors, all tests pass.', 'I fixed the bug. I did not run the tests.', 'Lint is clean. No errors, all tests pass.', 'Ho aggiornato il modulo.', 'Tutti i test passano.'];

describe('the completion gate of 0.3.5 and this one, on the same stops', () => {
  test('the old gate is the released one', (t) => {
    const frozen = fs.readFileSync(FROZEN);
    assert.equal(createHash('sha256').update(frozen).digest('hex'), DIGEST);
    const tag = spawnSync('git', ['show', 'v0.3.5:plugins/emberdoor-core/hooks/stop-verify.mjs'], { cwd: HERE });
    if (tag.status !== 0) return t.diagnostic('the tag is not in this clone: only the digest was compared');
    assert.ok(tag.stdout.equals(frozen));
  });

  test('the floor is its code: the three expressions stand in both, letter for letter', () => {
    const [frozen, floor] = [FROZEN, path.join(HERE, '..', 'lib', 'verify-phrase.mjs')].map((f) => fs.readFileSync(f, 'utf8'));
    for (const name of ['CLAIM', 'VERIFY', 'MENTIONS_ONLY']) {
      const line = new RegExp(`^const ${name} = .*$`, 'm');
      assert.ok(line.exec(frozen)?.[0]);
      assert.equal(line.exec(floor)?.[0], line.exec(frozen)[0]);
    }
  });

  test('it is asked before anything else is read, and nothing after it can fail the refusal', async () => {
    // A receipt store and a stack list that break every later step: the refusal stands.
    const make = () => { const root = project({ cfg: false }); fs.rmSync(path.join(root, '.emberdoor', 'scratch'), { recursive: true, force: true }); fs.writeFileSync(path.join(root, '.emberdoor', 'scratch'), 'a file'); return root; };
    const { now } = await both('All tests pass.', { make, calls: [code('src/a.py'), sh('tox', '3 passed in 0.12s')] });
    assert.deepEqual([now.refused, now.state], [true, null]);
  });

  test('it gives no opinion where 0.3.5 gave none', () => {
    const root = project();
    const at = { hook_event_name: 'Stop', last_assistant_message: 'All tests pass.', transcript_path: writeTranscript(root, [user('do it')]) };
    assert.equal(refusedPhrase(at), 'All tests pass');
    for (const change of [{ stop_hook_active: true }, { stop_hook_active: 'true' }, { transcript_path: path.join(root, 'none') }, { transcript_path: undefined }, { last_assistant_message: undefined }, { last_assistant_message: 'All tests passed.' }]) {
      assert.equal(refusedPhrase({ ...at, ...change }), null, JSON.stringify(change));
    }
  });

  test('no setting of the newer reading changes the refusal', async () => {
    for (const verify of [{ warnings: true }, { refuse: 'claims' }, { refuse: 'claims', warnings: true }, { gate: 'phrase' }, { unrecognised: 'silent' }]) {
      const make = () => project({ cfg: { verify: { warnings: false, ...verify } } });
      const { now } = await both('Lint is clean. No errors, all tests pass.', { make, calls: [code('src/a.py'), sh('tox', '3 passed in 0.12s')] });
      assert.deepEqual([now.refused, now.state], [true, null], JSON.stringify(verify));
    }
  });

  for (const [name, rows] of Object.entries(DIFFERENCES)) {
    test(name, async () => {
      const { wrong, refusedBefore } = await faults(rows);
      assert.deepEqual(wrong, []);
      assert.equal(refusedBefore, rows.length, 'every row is one that 0.3.5 refuses');
    });
  }

  for (const turn of TURNS) {
    test(`every claim after ${turn.turn}`, async () => assert.deepEqual((await faults(CLAIMS.map((message) => ({ message, ...turn })))).wrong, []));
  }

  test('the one way in which this gate is looser: a claim denied in its own clause, after every turn', async () => {
    const rows = TURNS.flatMap((turn) => ['It is not ready to merge.', 'The tests pass and it is not ready to merge.'].map((message) => ({ message, ...turn })));
    const { wrong, refusedBefore } = await faults(rows);
    assert.ok(refusedBefore >= 12, String(refusedBefore));
    assert.equal(wrong.length, refusedBefore, wrong.join('\n'));
    assert.ok(wrong.every((w) => w.startsWith('looser: ')), wrong.join('\n'));
  });

  test('a run the old gate saw far back in a long transcript still counts', async () => {
    const rows = ['All tests pass.', 'No errors, all tests pass.'].map((message) => ({ message, turn: 'npm test and a read of 5 MiB', calls: [sh('npm test', GREEN), read(5)] }));
    assert.deepEqual(await faults(rows), { wrong: [], refusedBefore: 0 });
  });

  test('the same in a project whose state folder has the old name', async () => {
    const make = () => {
      const root = tempDir();
      for (const dir of ['.git', `${STATE_DIRS[0]}/scratch`, `${STATE_DIRS[0]}/metrics`]) fs.mkdirSync(path.join(root, dir), { recursive: true });
      fs.writeFileSync(path.join(root, 'package.json'), NODE_PROJECT['package.json']);
      return root;
    };
    const note = (root) => edit(path.join(root, STATE_DIRS[0], 'scratch', 'x.mjs'));
    const rows = [{ message: 'No errors, all tests pass.', make, turn: 'nothing' }, { message: 'Ready to merge.', make, turn: 'an edit', calls: [code()] }];
    for (const { message, turn, ...where } of rows) {
      const { before: was, now } = await both(message, where);
      assert.deepEqual([was.refused, now.refused], [true, true], turn);
    }
    // A note in the state folder is no edit of code, under either name: the turn claims nothing.
    assert.equal((await both('Ho finito.', { make, calls: [note] })).now.state, null);
  });
});
