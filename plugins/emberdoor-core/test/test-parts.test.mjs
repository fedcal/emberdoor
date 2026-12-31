// The Windows legs run the unit tests in parts (node --test-shard, issue #445). A part that is missing, or a
// division that leaves a file out, would be a green run with tests that nobody ran: this file refuses both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DATA_REL, legsOf, loadNodeLts, matrixOf } from '../../../scripts/lib/node-lts.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const data = loadNodeLts(path.join(REPO, ...DATA_REL.split('/')));
const legs = legsOf(data);
const workflow = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'validate.yml'), 'utf8').replace(/\r\n/g, '\n');
const job = /^ {2}test:\n(?:(?: {4}.*|\s*)\n)+/m.exec(workflow)[0];
const step = (name) => job.split(/\n {6}(?=- )/).find((s) => s.includes(name)) ?? '';
/** The command of the macOS and Windows legs, as the workflow writes it. */
const command = /^ +run: (node --test .*)$/m.exec(step('(macOS and Windows legs)'))?.[1] ?? '';

test('every system and Node line has all its parts, each one once', () => {
  const { node } = matrixOf(data);
  const groups = Object.groupBy(legs, (l) => `${l.os} ${l.node}`);
  const wanted = ['ubuntu-latest', 'windows-latest', 'macos-latest'].flatMap((o) => node.map((n) => `${o} ${n}`));
  assert.deepEqual(Object.keys(groups).sort(), wanted.sort());
  for (const [name, parts] of Object.entries(groups)) {
    assert.deepEqual(parts.map((l) => l.part), Array.from({ length: parts[0].parts }, (_, i) => i + 1), name);
    assert.ok(parts.every((l) => l.parts === parts.length), name);
  }
  assert.ok(legs.some((l) => l.os === 'windows-latest' && l.parts > 1));
});

test('the workflow takes its legs from the script, and names the part it runs', () => {
  const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'node-matrix.mjs')], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(/^legs=(.*)$/m.exec(r.stdout)[1]), legs);
  assert.match(workflow, /^ {6}legs: \$\{\{ steps\.lines\.outputs\.legs \}\}$/m);
  assert.match(job, /^ {6}matrix:\n {8}include: \$\{\{ fromJSON\(needs\.node-lts\.outputs\.legs\) \}\}\n {4}steps:$/m);
  assert.match(command, /--test-shard=\$\{\{ matrix\.part \}\}\/\$\{\{ matrix\.parts \}\} /);
  assert.match(/^ {4}name: (.*)$/m.exec(job)[1], /matrix\.part, matrix\.parts/);
});

test('the coverage floor needs the whole suite, so Linux is never divided', () => {
  assert.doesNotMatch(step('coverage floor'), /--test-shard/);
  assert.ok(legs.filter((l) => l.os === 'ubuntu-latest').every((l) => l.parts === 1));
});

test('the timings run in the first part only: a second file of the same name would fail the upload', () => {
  for (const name of ['Time the scriptable quickstart', 'Time the install commands', 'Time the hooks', 'upload-artifact@']) {
    assert.match(step(name), /^ +if: (?:.* && )?matrix\.part == 1$/m, name);
  }
});

test('the parts together run every file exactly once, with the command of the workflow', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-parts-'));
  try {
    const files = ['core', 'dev', 'ops'].flatMap((p) => ['a', 'b-long', 'c.d'].map((f) => `plugins/${p}/test/${f}.test.mjs`)).slice(1);
    const ran = path.join(dir, 'ran.txt');
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), `import fs from 'node:fs';\nfs.appendFileSync(${JSON.stringify(ran)}, ${JSON.stringify(`${f}\n`)});\n`);
    }
    // Inside a test, node --test runs nothing unless this variable is gone.
    const { NODE_TEST_CONTEXT: _, ...env } = process.env;
    for (const { part, parts } of legs.filter((l) => l.os === 'windows-latest' && l.node === legs[0].node)) {
      const args = command.replace('${{ matrix.part }}', part).replace('${{ matrix.parts }}', parts).replaceAll("'", '').split(' ').slice(1);
      const before = fs.existsSync(ran) ? fs.readFileSync(ran, 'utf8') : '';
      const r = spawnSync(process.execPath, args, { cwd: dir, env, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.ok(fs.existsSync(ran) && fs.readFileSync(ran, 'utf8') !== before, `part ${part} of ${parts} ran no file`);
    }
    assert.deepEqual(fs.readFileSync(ran, 'utf8').trim().split('\n').sort(), files.sort());
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
