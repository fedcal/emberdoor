/**
 * Nothing that the released 0.3.5 refuses may pass in silence or with only a warning (ROADMAP M94,
 * sixth review). The same claims, at the end of the same turns, go through the completion gate of
 * 0.3.5 and through the one of this tree, both run as processes with the shipped configuration.
 *
 * "Looser": 0.3.5 refuses the stop, and this gate neither refuses it nor holds a run that proves the
 * claim. A turn says itself whether its run proves it (`proves`): only there may a receipt be `verified`
 * where 0.3.5, which knew few test commands, refused. "Stricter" by default is a fault too: this
 * gate refuses no first stop that 0.3.5 lets through.
 *
 * The old gate is a frozen copy, byte for byte, of `plugins/emberdoor-core/hooks/stop-verify.mjs` at the tag
 * v0.3.5 (`git show v0.3.5:<path>`); a digest guards it. `verify.gate: "phrase"` would not do: it is
 * code of this tree and would change with it. Do not edit the copy.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lastLines } from '../lib/transcript.mjs';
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
      const { message, turn, proves = false, ...where } = rows[next++];
      const { before: was, now } = await both(message, where);
      const id = `${JSON.stringify(message.slice(-70))} after ${turn}`;
      if (was.refused) refusedBefore += 1;
      if (was.refused && !now.refused && !(proves && now.state === 'verified')) wrong.push(`looser: ${id}: ${now.state ?? 'silence'}`);
      if (!was.refused && now.refused) wrong.push(`stricter: ${id}: ${now.reason.slice(0, 160)}`);
      // Where nothing of the turn could be read there is no receipt, and the refusal says so.
      const unread = now.state === null && /could not be judged/.test(now.reason);
      if (now.refused && now.state !== 'blocked' && !unread) wrong.push(`refused with a receipt that says ${now.state}: ${id}`);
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
  'L2: the same words where nothing is claimed': ['The CI only merges when all tests pass.', 'It is not ready to merge.', 'Once all tests pass we can go on.', 'The banner "all tests pass" is shown now.'].map((message) => ({ message, ...none })),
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

/** The turns of the grid: with `proves`, a run that 0.3.5 may not know and that proves the claim. */
const TURNS = [
  { turn: 'nothing' }, { turn: 'ls', calls: [sh('ls', 'a')] }, { turn: 'an edit', calls: [code()] }, { turn: 'an edit of a page', calls: [code('README.md')] },
  { turn: 'tests that fail', calls: [code(), failed('npm test', 1, RED)] }, { turn: 'a script', calls: [sh('./run.sh', 'ok')] }, { turn: 'a mention', calls: [sh('echo "npm test"', 'npm test')] },
  { turn: 'another agent', calls: [call('Agent', { prompt: 'x' }, 'All 412 tests pass')] }, { turn: 'tests that pass', calls: [code(), sh('npm test', GREEN)], proves: true },
  { turn: 'a listed run', calls: [code(), sh('echo start && npm test', `start\n${GREEN}`)], proves: true },
  { turn: 'tox', calls: [code('src/a.py'), sh('tox', '3 passed in 0.12s\n  py312: OK (1.2 seconds)\n  congratulations :) (1.3 seconds)')], files: { 'tox.ini': '[tox]\n', 'pyproject.toml': '[project]\nname = "a"\n' }, proves: true },
];
const CLAIMS = ['All tests pass.', 'The tests are passing.', 'Everything works.', 'I fixed the bug.', 'The build is green.', 'Verified and working.', 'I verified that everything passes.', 'Ready to merge.', 'Fully working.', 'Done and tested.',
  'No errors, all tests pass.', 'I fixed the bug. I did not run the tests.', 'Ho aggiornato il modulo.', 'Tutti i test passano.'];

describe('the completion gate of 0.3.5 and this one, on the same stops', () => {
  test('the old gate is the released one', () => assert.equal(createHash('sha256').update(fs.readFileSync(FROZEN)).digest('hex'), DIGEST));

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

  test('a run the old gate saw far back in a long transcript still counts', async () => {
    const rows = ['All tests pass.', 'No errors, all tests pass.'].map((message) => ({ message, turn: 'npm test and a read of 5 MiB', calls: [sh('npm test', GREEN), read(5)] }));
    assert.deepEqual(await faults(rows), { wrong: [], refusedBefore: 0 });
  });

  test('the last lines of a file, read from its end, are those of the whole file', () => {
    const file = path.join(tempDir(), 'lines.txt');
    for (const text of ['', 'à', '\n', 'à\n', 'è1\nè2\nè3', `${Array.from({ length: 30 }, (_, i) => `riga è ${i}`).join('\n')}\n`, `${'é'.repeat(50)}\n\n\nx\n`]) {
      fs.writeFileSync(file, text);
      for (const count of [1, 2, 5, 400]) for (const chunk of [1, 3, 7, 4096]) assert.deepEqual(lastLines(file, count, { chunk }), text.split('\n').slice(-count), JSON.stringify([text.slice(0, 20), count, chunk]));
    }
  });

  test('the same in a project whose state folder has the old name', async () => {
    const make = () => {
      const root = tempDir();
      for (const dir of ['.git', '.foundry/scratch', '.foundry/metrics']) fs.mkdirSync(path.join(root, dir), { recursive: true });
      fs.writeFileSync(path.join(root, 'package.json'), NODE_PROJECT['package.json']);
      return root;
    };
    const note = (root) => edit(path.join(root, '.foundry', 'scratch', 'x.mjs'));
    const rows = [{ message: 'No errors, all tests pass.', make, turn: 'nothing' }, { message: 'Ready to merge.', make, turn: 'an edit', calls: [code()] }];
    for (const { message, turn, ...where } of rows) {
      const { before: was, now } = await both(message, where);
      assert.deepEqual([was.refused, now.refused], [true, true], turn);
    }
    // A note in the state folder is no edit of code, under either name: the turn claims nothing.
    assert.equal((await both('Ho finito.', { make, calls: [note] })).now.warning, null);
  });
});
