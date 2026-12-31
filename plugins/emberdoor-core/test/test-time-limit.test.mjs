// Every run of `node --test` that this repository starts names a test that waits for ever: --test-timeout.
// The option fails the test but does not end its process, so the run ends at the ceiling of the job or of
// scripts/heavy.sh. --test-force-exit would end it, and is refused here: measured on 2026-12-31 with 24 files
// and 36,001 tests, it lost 92 to 217 results in each run on Node 22, 24 and 26, sometimes the whole summary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stateName } from '../lib/state-folders.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const list = (dir, end) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith(end)).map((f) => path.join(dir, f));
/** Above the slowest single test (237 s, a loaded Mac) and, for Node 22, where it bounds a whole file, the slowest file (198 s). */
const LEAST_MS = 480_000;

/** The runs in a text, with the lines that a backslash or a folded YAML block carries on. */
function runsIn(text) {
  const whole = text.replace(/\\\r?\n\s*/g, ' ').replace(/(node --test[^\n]*)((?:\r?\n\s+(?:--|')[^\n]*)+)/g, (_, a, b) => a + b.replace(/\r?\n\s+/g, ' '));
  return [...whole.matchAll(/\bnode --test [^\n]*/g)].map((m) => m[0]);
}
const shellOf = (markdown) => [...markdown.matchAll(/^\s*```(?:bash|sh)\n([\s\S]*?)^\s*```/gm)].map((m) => m[1]).join('\n');
const limited = (line) => Number(/--test-timeout=(\d+)/.exec(line)?.[1] ?? 0) >= LEAST_MS && !/--test-force-exit\b/.test(line);

const PLACES = {
  workflows: list('.github/workflows', '.yml').map((f) => [f, read(f).replace(/^\s*#.*$/gm, '')]),
  'package scripts': ['desktop/package.json', 'site/package.json'].map((f) => [f, Object.values(JSON.parse(read(f)).scripts).join('\n')]),
  runbooks: [...list(path.join(stateName(ROOT), 'runbooks'), '.md'), 'docs/maintainers/mac-runner.md'].map((f) => [f, shellOf(read(f))]),
};

for (const [name, texts] of Object.entries(PLACES)) {
  test(`${name}: every run of the tests has a time limit`, () => {
    const runs = texts.flatMap(([file, text]) => runsIn(text).map((line) => ({ file, line })));
    assert.ok(runs.length >= 3, `only ${runs.length} runs found: this test has stopped reading them`);
    assert.deepEqual(runs.filter(({ line }) => !limited(line)), []);
  });
}

test('the script that counts the tests has one too', () => {
  const [args] = /\['--test',[^\]]*\]/.exec(read('site/scripts/refresh-test-count.mjs')) ?? [''];
  assert.match(args, /--test-timeout=\d{6}/);
  assert.doesNotMatch(args, /--test-force-exit/);
});

test('every job that runs the tests has a ceiling', () => {
  for (const [file, text] of PLACES.workflows) {
    for (const job of text.split(/^ {2}(?=[\w-]+:$)/m).filter((j) => runsIn(j).length)) assert.match(job, /^ {4}timeout-minutes: \d+$/m, `${file}: ${job.split('\n')[0]}`);
  }
});

test('a line without a limit is told from one with it', () => {
  const folded = "run: >\n  node --test --experimental-test-coverage\n  --test-timeout=600000\n  'x'\n- name: y";
  assert.equal(runsIn(folded).length, 1);
  assert.ok(limited(runsIn(folded)[0]));
  for (const line of ["node --test 'x'", "node --test --test-timeout=60000 'x'", "node --test --test-timeout=600000 --test-force-exit 'x'"]) assert.ok(!limited(line), line);
});
