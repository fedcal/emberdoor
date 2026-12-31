/** Written records in the graph (REQ-GRAPH-012): which fact, runbook, ADR or requirement names a file. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { project, graph, stored, write, PLUGINS } from './helpers.mjs';

const FACT = '---\nschema: fact.v1\nid: fact-0007\ntitle: Amounts are integers of cents\nlinks: [src/rate.mjs]\n---\n\n**Why:** rounding. Applies to `src/pay.mjs` and `src/gone.mjs`.\n';
const TREE = {
  'src/pay.mjs': '', 'src/rate.mjs': '', 'src/api/pay.mjs': '', 'src/api/order.mjs': "import './pay.mjs';\n", 'run.sh': '',
  '.emberdoor/memory/facts/fact-0007.md': FACT,
  '.emberdoor/runbooks/deploy.md': '---\ntitle: Deploy\n---\n# Deploy\n```bash\nsh run.sh\n```\n<!-- src/pay.mjs -->\n',
  'docs/adr/0003-api.md': '# 3. One API\n\nEverything in `src/api/` answers in JSON, see [the rate](../../src/rate.mjs).\n',
  'docs/spec.md': '# Spec\n## REQ-PAY-001 Paying\nIn src/pay.mjs.\n### Detail\nand src/api/pay.mjs.\n## Other\nsrc/rate.mjs\n',
};
const constrains = (root) => stored(root).edges.filter((e) => e.kind === 'constrains').map((e) => `${e.from} ${e.evidence.line} ${e.to}`).sort();

test('a fact, a runbook, a decision and a requirement each point at the paths they name', () => {
  const root = project(TREE);
  assert.equal(graph(root, 'build').code, 0);
  assert.deepEqual(constrains(root), [
    'adr:root/docs/adr/0003-api.md#0003 3 directory:root/src/api', 'adr:root/docs/adr/0003-api.md#0003 3 file:root/src/rate.mjs',
    'fact:root/.emberdoor/memory/facts/fact-0007.md#fact-0007 5 file:root/src/rate.mjs', 'fact:root/.emberdoor/memory/facts/fact-0007.md#fact-0007 8 file:root/src/pay.mjs',
    'requirement:root/docs/spec.md#REQ-PAY-001 3 file:root/src/pay.mjs', 'requirement:root/docs/spec.md#REQ-PAY-001 5 file:root/src/api/pay.mjs',
    'runbook:root/.emberdoor/runbooks/deploy.md#deploy 6 file:root/run.sh',
  ]);
  const bases = new Set(stored(root).edges.filter((e) => e.kind === 'constrains').map((e) => e.basis));
  assert.deepEqual([...bases], ['matched'], 'a path found in a text is not a declaration');
});

test('a decision is found under the other usual names of its folder, and a page that lists them is no decision', () => {
  const root = project({ 'a.mjs': '', 'doc/decisions/ADR-12-x.md': '`a.mjs`', 'adr/0001_y.md': '`a.mjs`', 'docs/adr/README.md': '`a.mjs`', 'docs/adr/index.md': '`a.mjs`' });
  graph(root, 'build');
  assert.deepEqual(constrains(root), ['adr:root/adr/0001_y.md#0001 1 file:root/a.mjs', 'adr:root/doc/decisions/ADR-12-x.md#ADR-12 1 file:root/a.mjs']);
});

test('show names the records of a file, those of its folder too, and prints no text of theirs but the title', () => {
  const root = project(TREE);
  const pay = graph(root, 'show', 'src/pay.mjs', '--live');
  assert.equal(pay.code, 0, pay.text);
  assert.match(pay.text, /^\.emberdoor\/memory\/facts\/fact-0007\.md:8 {2}constrains {2}fact-0007 Amounts are integers of cents {2}\[matched\]$/m);
  assert.doesNotMatch(pay.text, /rounding/);
  assert.match(graph(root, 'show', 'src/api/order.mjs', '--live').text, /^docs\/adr\/0003-api\.md:3 {2}constrains {2}0003 One API \(status not read\) {2}\[matched, through src\/api\/\]$/m);
});

test('impact lists the records of what changed and of what it reaches, to the depth asked', () => {
  const root = project(TREE);
  const r = graph(root, 'impact', 'src/api/pay.mjs', '--live');
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /^1 {2}src\/api\/order\.mjs:1 {2}imports/m);
  assert.match(r.text, /^1 {2}docs\/spec\.md:5 {2}constrains {2}src\/api\/pay\.mjs {2}\[matched\] {2}REQ-PAY-001 Paying$/m);
  assert.match(r.text, /^1 {2}docs\/adr\/0003-api\.md:3 {2}constrains {2}src\/api {2}\[matched\] {2}0003 One API \(status not read\)$/m);
  assert.match(r.text, /a place to look, not proof/);
  const line = r.lines.filter((l) => l.includes('docs/spec.md:5'));
  assert.equal(line.length, 1, 'one line of a document is one line of the answer');
});

test('impact goes to the depth the project configured, for files, tests and records alike, and --depth wins over it', () => {
  const files = { 'a.mjs': '', 'b.mjs': "import './a.mjs';\n", 'b.test.mjs': "import './b.mjs';\n", 'docs/adr/0001-b.md': 'about `b.mjs`\n' };
  const root = project({ ...files, '.emberdoor/config.json': '{"graph":{"queryDepth":1}}' });
  const far = /b\.test\.mjs:1|0001-b\.md:1/;
  const near = graph(root, 'impact', 'a.mjs', '--live');
  assert.doesNotMatch(near.text, far);
  assert.match(near.text, /stopped at depth 1/);
  const deep = graph(root, 'impact', 'a.mjs', '--live', '--depth', '2');
  assert.match(deep.text, /^2 {2}b\.test\.mjs:1 .* test$/m);
  assert.match(deep.text, /^2 {2}docs\/adr\/0001-b\.md:1 {2}constrains {2}b\.mjs/m);
});

test('impact marks the tests among the files reached, whatever the language calls them', () => {
  const names = ['a.test.mjs', 'a.spec.ts', '__tests__/a.js', 'test/a.mjs', 'e2e/a.mjs'];
  const root = project({ 'a.mjs': '', 'latest.mjs': "import './a.mjs';\n", ...Object.fromEntries(names.map((n) => [n, `import '${n.includes('/') ? '..' : '.'}/a.mjs';\n`])) });
  const r = graph(root, 'impact', 'a.mjs', '--live');
  assert.match(r.lines[0], /^6 file\(s\) reached from a\.mjs, 5 of them tests$/);
  assert.equal(r.lines.filter((l) => /\[matched\] test$/.test(l)).length, 5);
  assert.match(r.text, /^1 {2}latest\.mjs:1 {2}imports {2}a\.mjs {2}\[matched\]$/m);
  const others = project({ 'src/pay.py': '', 'src/test_pay.py': 'from . import pay\n', 'src/__init__.py': '', 'j/src/main/java/x/A.java': 'package x;', 'j/src/test/java/y/BTest.java': 'package y;\nimport x.A;\n' });
  assert.match(graph(others, 'impact', 'src/pay.py', '--live').text, /src\/test_pay\.py:1 .*\] test$/m);
  assert.match(graph(others, 'impact', 'j/src/main/java/x/A.java', '--live').text, /BTest\.java:2 .*\] test$/m);
});

test('building leaves the memory of the project as it was, and an incremental build keeps the records', () => {
  const root = project({ ...TREE, '.gitignore': '.emberdoor/graph\n' }, { git: true });
  const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' });
  git('add', '-A');
  graph(root, 'build');
  const before = constrains(root);
  write(root, 'src/pay.mjs', '// edited\n');
  graph(root, 'build');
  assert.deepEqual(constrains(root), before);
  assert.equal(graph(root, 'build', '--check').code, 0);
  assert.equal(git('diff', '--name-only', '--', '.emberdoor/memory'), '');
});

/** Assembled here, so that no file holds the shape of a credential. */
const TOKEN = ['ghp', '0123456789abcdefghijABCDEFGHIJ012345'].join('_');
test('hostile records: a secret in a title is not kept, an endless line ends, a repeated id is two records', () => {
  const root = project({ 'a.mjs': '', 'docs/adr/0001-x.md': `# token: ${TOKEN}\n\`a.mjs\`\n`, 'docs/r.md': '# REQ-1\na.mjs\n# REQ-1\na.mjs\n', 'docs/adr/0002-y.md': `${'a/'.repeat(300_000)}\n` });
  const started = performance.now();
  assert.equal(graph(root, 'build').code, 0);
  assert.ok(performance.now() - started < 3000);
  assert.doesNotMatch(JSON.stringify(stored(root)), /ghp_0123/);
  assert.equal(stored(root).nodes.filter((n) => n.kind === 'requirement').length, 2);
});

test('REQ-GRAPH-012: the contract of a fact is the published one, byte for byte', () => {
  const text = fs.readFileSync(path.join(PLUGINS, 'emberdoor-core', 'schemas', 'fact.v1.schema.json'), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(createHash('sha256').update(text).digest('hex'), '0e5366e2bc5a7756fd18627088daedb41d5f977d7a2fde0865b7d6d806a97844');
});
