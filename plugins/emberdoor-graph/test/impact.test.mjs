/** What a change touches, one shortest chain, what is beside a file, and the answers that store nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { project, graph, stored, write } from './helpers.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/graph.mjs', import.meta.url));
const CHAIN = {
  'a.mjs': '', 'b.mjs': "import './a.mjs';\n", 'c.mjs': "\nimport './b.mjs';\n", 'd.mjs': "import './c.mjs';\n", 'alone.mjs': '',
  '.github/workflows/ci.yml': 'run: node c.mjs\n', 'README.md': 'See [the workflow](.github/workflows/ci.yml).\n',
};
const built = (files) => { const root = project(files); assert.equal(graph(root, 'build').code, 0); return root; };
const rows = (r) => r.lines.filter((l) => /^\d+ {2}\S+:\d+ /.test(l));

test('impact follows imports step by step, and lists what names a file without following it', () => {
  const root = built(CHAIN);
  const r = graph(root, 'impact', 'a.mjs');
  assert.equal(r.code, 0, r.text);
  assert.deepEqual(rows(r), [
    '1  b.mjs:1  imports  a.mjs  [matched]', '2  c.mjs:2  imports  b.mjs  [matched]',
    '3  .github/workflows/ci.yml:1  references  c.mjs  [matched]', '3  d.mjs:1  imports  c.mjs  [matched]',
  ]);
  assert.match(r.lines[0], /^4 file\(s\) reached from a\.mjs$/);
  assert.match(r.text, /a place to look, not proof that nothing else breaks/);
  for (const line of rows(r)) {
    const [, file, n, target] = /^\d+ {2}(\S+):(\d+) {2}\w+ {2}(\S+)/.exec(line);
    const read = fs.readFileSync(path.join(root, file), 'utf8').split('\n')[n - 1];
    assert.ok(read.includes(path.basename(target)), `${line}: the line cited names the target`);
  }
});

test('impact: a depth is said when it cuts the answer, and a cycle ends', () => {
  const root = built({ ...CHAIN, 'a.mjs': "import './d.mjs';\n" });
  const r = graph(root, 'impact', 'a.mjs', '--depth', '1');
  assert.equal(rows(r).length, 1);
  assert.match(r.text, /stopped at depth 1/);
  assert.doesNotMatch(graph(root, 'impact', 'a.mjs').text, /stopped at depth/);
});

test('impact: a deleted file is named with the imports that still point at it, and the exit code is 1', () => {
  const root = built(CHAIN);
  fs.rmSync(path.join(root, 'b.mjs'));
  const r = graph(root, 'impact', 'a.mjs', 'b.mjs', '--live');
  assert.equal(r.code, 1);
  assert.match(r.text, /not in the graph \(deleted, ignored or not read\): b\.mjs/);
  assert.match(r.text, /^1 {2}c\.mjs:2 {2}imports {2}b\.mjs {2}\[target missing\]$/m);
  const only = graph(root, 'impact', 'b.mjs', '--live');
  assert.equal(only.code, 1);
  assert.match(only.text, /target missing/);
});

test('impact reads the changed files from standard input, and refuses a name git quoted', () => {
  const root = project(CHAIN);
  const ask = (input) => spawnSync(process.execPath, [SCRIPT, 'impact', '-', '--live', '--root', root], { input, encoding: 'utf8' });
  const r = ask('a.mjs\nalone.mjs\n');
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /^4 file\(s\) reached from 2 changed files$/m);
  assert.equal(ask('').stdout, 'no changed file\n');
  assert.equal(ask('"caf\\303\\251.mjs"\n').status, 2);
});

test('a reader that stops early, as head does, ends the command without a stack trace', { skip: process.platform === 'win32' }, () => {
  const root = project({ 'a.mjs': '', ...Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`f${i}.mjs`, "import './a.mjs';\n"])) }, { state: false });
  const env = { ...process.env, TEST_NODE: process.execPath, TEST_SCRIPT: SCRIPT, TEST_ROOT: root };
  const r = spawnSync('sh', ['-c', '"$TEST_NODE" "$TEST_SCRIPT" importers a.mjs --live --root "$TEST_ROOT" | head -1'], { encoding: 'utf8', env });
  assert.equal(r.stderr, '');
  assert.match(r.stdout, /^f0\.mjs:1/);
});

test('--json carries the same edges, with basis and evidence', () => {
  const r = JSON.parse(graph(built(CHAIN), 'impact', 'a.mjs', '--json').text);
  assert.deepEqual(r.results.files, ['.github/workflows/ci.yml', 'b.mjs', 'c.mjs', 'd.mjs']);
  for (const { edge } of r.results.steps) assert.ok(edge.basis && edge.evidence.path && edge.evidence.line && edge.extractor);
  assert.ok(r.messages.some((m) => m.includes('not proof')));
});

test('path gives one shortest chain with the evidence of each step, or exit 1', () => {
  const root = built(CHAIN);
  assert.deepEqual(graph(root, 'path', 'd.mjs', 'a.mjs').lines, ['1  d.mjs:1  imports  c.mjs  [matched]', '2  c.mjs:2  imports  b.mjs  [matched]', '3  b.mjs:1  imports  a.mjs  [matched]']);
  assert.equal(graph(root, 'path', 'a.mjs', 'd.mjs').code, 1);
  assert.equal(graph(root, 'path', 'a.mjs', 'nope.mjs').code, 1);
});

test('neighbours goes one step unless told, and stats counts by kind and basis', () => {
  const root = built(CHAIN);
  assert.equal(rows(graph(root, 'neighbours', 'b.mjs')).length, 2);
  assert.equal(rows(graph(root, 'neighbours', 'b.mjs', '--depth', '2')).length, 4);
  assert.match(graph(root, 'stats').text, /3 imports \[matched\]/);
});

test('a project that never ran init: build refuses and creates nothing, --live answers and stores nothing', () => {
  const root = project(CHAIN, { state: false });
  const r = graph(root, 'build');
  assert.equal(r.code, 2);
  assert.match(r.text, /emberdoor init/);
  assert.equal(graph(root, 'importers', 'a.mjs').code, 2);
  assert.match(graph(root, 'importers', 'a.mjs').text, /--live/);
  assert.equal(graph(root, 'importers', 'a.mjs', '--live').lines[0], 'b.mjs:1  imports  [matched]');
  assert.equal(fs.existsSync(path.join(root, '.emberdoor')), false);
});

test('an alias the settings map is followed, and one that leaves the project is refused', () => {
  const files = { 'src/a.ts': '', 'src/b.ts': "import '@/a';\nimport '@/gone';\n" };
  const root = built({ ...files, '.emberdoor/config.json': JSON.stringify({ graph: { aliases: { '@/': 'src/' } } }) });
  const g = stored(root);
  assert.equal(g.edges.filter((e) => e.kind === 'imports').length, 1);
  assert.deepEqual(g.build.unresolved.map((u) => u.reason), ['missing']);
  for (const to of ['../x', '/etc/', 'a/../../b']) {
    write(root, '.emberdoor/config.json', JSON.stringify({ graph: { aliases: { '@/': to } } }));
    assert.equal(graph(root, 'build').code, 2, to);
  }
});
