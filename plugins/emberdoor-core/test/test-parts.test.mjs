// The unit tests run in parts on macOS and Windows (issue #445). Every test file has to be in exactly one part, every
// part has to have its leg, and the one required check has to stay red unless every leg is green.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from './bounded-spawn.mjs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { faultsOf, legsOf, loadParts, partsOf, testFiles } from '../../../scripts/lib/test-parts.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const config = loadParts(REPO);
const yml = fs.readFileSync(new URL('../../../.github/workflows/validate.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('on every system the parts together hold each test file once', () => {
  const files = testFiles(REPO);
  assert.ok(files.includes('plugins/emberdoor-core/test/test-parts.test.mjs'));
  for (const [system, count] of Object.entries(config.parts)) {
    const parts = partsOf(files, count, config.seconds[system], config.otherwise);
    assert.deepEqual(faultsOf(files, parts), [], system);
    assert.deepEqual(parts.flat().sort(), files, system);
  }
});

test('the list of files is the one that the pattern of the Linux legs takes', () => {
  assert.deepEqual(testFiles(REPO), fs.globSync('plugins/*/test/*.test.mjs', { cwd: REPO }).map((f) => f.replaceAll('\\', '/')).sort());
});

test('a file in no part, in two, or unknown is said, and so is an empty part', () => {
  assert.deepEqual(faultsOf(['a', 'b'], [['a'], ['a', 'c'], []]), ['in no part: b', 'in 2 parts: a', 'not a test file: c', 'part 3 is empty']);
});

test('the parts are balanced by time, and a file without one counts as the given time', () => {
  assert.deepEqual(partsOf(['a', 'b', 'c', 'd'], 2, { a: 10, b: 6, c: 5 }, 1), [['a', 'd'], ['b', 'c']]);
});

test('each system and Node line has one leg for each part, and Linux is whole, so coverage is measured on the whole', () => {
  const legs = legsOf(['22', '24'], config);
  for (const [system, count] of Object.entries(config.parts)) {
    for (const node of ['22', '24']) {
      assert.deepEqual(legs.filter((l) => l.os === system && l.node === node).map((l) => l.part), Array.from({ length: count }, (_, i) => i + 1));
    }
  }
  assert.deepEqual(Object.keys(config.parts).sort(), ['macos-latest', 'ubuntu-latest', 'windows-latest']);
  assert.equal(config.parts['ubuntu-latest'], 1);
});

test('the workflow takes its legs from here, and the required check fails on anything but success', () => {
  const r = spawnSync(process.execPath, [`${REPO}scripts/node-matrix.mjs`], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const legs = JSON.parse(/^legs=(.*)$/m.exec(r.stdout)[1]).include;
  assert.deepEqual(legs, legsOf(JSON.parse(/^node=(.*)$/m.exec(r.stdout)[1]), config));
  assert.match(yml, /matrix: \$\{\{ fromJSON\(needs\.node-lts\.outputs\.legs\) \}\}/);
  const summary = /^  tests-complete:\n(?:(?: {4}.*|\s*)\n)+/m.exec(yml)[0];
  assert.match(summary, /name: Unit tests pass on every OS and Node line/);
  assert.match(summary, /if: always\(\)\n/);
  assert.match(summary, /needs: \[node-lts, test\]/);
  assert.match(summary, /if \[ "\$r" != "success" \]; then/);
});

// The command of the workflow step, with the values of each leg in place of its variables.
test('the step of the workflow, as written, names the files of its part and every file once over the parts', () => {
  const words = /^ {8}run: node (scripts\/test-parts\.mjs .*)$/m.exec(yml)[1].split(' ');
  for (const [system, count] of Object.entries(config.parts)) {
    const listed = Array.from({ length: count }, (_, i) => {
      const values = { '"$SYSTEM"': system, '"$PART"': String(i + 1) };
      const r = spawnSync(process.execPath, [...words.map((w) => values[w] ?? w), '--list'], { cwd: REPO, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout.trim().split('\n');
    });
    assert.deepEqual(listed.flat().sort(), testFiles(REPO), system);
  }
});

test('each part of Windows fits on one command line there', () => {
  const files = testFiles(REPO);
  const parts = partsOf(files, config.parts['windows-latest'], config.seconds['windows-latest'], config.otherwise);
  for (const part of parts) assert.ok(part.join(' ').length < 30_000, `${part.join(' ').length} characters: add a part`);
});

test('a part that does not exist ends with exit 1 and starts nothing', () => {
  for (const args of [['windows-latest', '9'], ['run', 'windows-latest', '1'], ['windows-latest', '1', '--other']]) {
    const r = spawnSync(process.execPath, ['scripts/test-parts.mjs', ...args], { cwd: REPO, encoding: 'utf8' });
    assert.deepEqual([r.status, r.stdout], [1, ''], args.join(' '));
  }
});
