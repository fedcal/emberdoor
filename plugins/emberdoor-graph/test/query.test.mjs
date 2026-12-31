import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { project, graph, stored, jsSmall, write } from './helpers.mjs';
import { estimateTokens } from '../lib/query.mjs';
import { estimateTokens as kernelEstimate } from '../../emberdoor-core/lib/emberdoor.mjs';

const built = (root) => { assert.equal(graph(root, 'build').code, 0); return root; };

test('REQ-GRAPH-007: importers prints exactly the two importers, each at its import line', () => {
  const r = graph(built(jsSmall()), 'importers', 'a.mjs');
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ['b.mjs:1  imports  [matched]', 'c.mjs:2  imports  [matched]']);
});

test('REQ-GRAPH-007: an unknown name exits 1 and suggests only nodes of the graph', () => {
  const root = built(jsSmall());
  const r = graph(root, 'find', 'aa.mjs');
  assert.equal(r.code, 1);
  const names = new Set(stored(root).nodes.map((n) => n.path ?? n.name));
  const suggested = r.lines.filter((l) => l.startsWith('  ')).map((l) => l.trim().split('  ')[0]);
  assert.ok(suggested.length > 0);
  for (const s of suggested) assert.ok(names.has(s), s);
  assert.equal(graph(root, 'importers', 'zzz').code, 1);
});

test('REQ-GRAPH-007: an ambiguous file name lists the candidates and answers none', () => {
  const r = graph(built(project({ 'a/x.mjs': '', 'b/x.mjs': '' })), 'importers', 'x.mjs');
  assert.equal(r.code, 1);
  assert.match(r.text, /a\/x\.mjs[\s\S]*b\/x\.mjs/);
});

test('REQ-GRAPH-007: 40 importers under --budget 100 stay inside and say how many were left out', () => {
  const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`importer-${i}.mjs`, "import './a.mjs';\n"]));
  const r = graph(built(project({ 'a.mjs': '', ...many })), 'importers', 'a.mjs', '--budget', '100');
  assert.equal(r.code, 0);
  assert.ok(estimateTokens(`${r.text}\n`) <= 100);
  const omitted = Number(/… (\d+) of 40 omitted/.exec(r.lines.at(-1))[1]);
  assert.equal(omitted + r.lines.length - 1, 40);
  assert.equal(estimateTokens('abcde'), kernelEstimate('abcde'));
});

test('REQ-GRAPH-009: status is 0 fresh, 1 stale, 2 with no graph', () => {
  const root = jsSmall();
  assert.equal(graph(root, 'status').code, 2);
  assert.equal(graph(root, 'importers', 'a.mjs').code, 2);
  assert.match(graph(root, 'importers', 'a.mjs').text, /build --root/);
  built(root);
  assert.equal(graph(root, 'status').code, 0);
  write(root, 'a.mjs', 'export const a = 2;\n');
  assert.equal(graph(root, 'status').code, 1);
  const r = graph(root, 'importers', 'a.mjs');
  assert.equal(r.code, 2);
  assert.match(r.text, /changed: a\.mjs/);
  assert.match(r.text, /build --root/);
  const stale = graph(root, 'importers', 'a.mjs', '--allow-stale');
  assert.equal(stale.code, 0);
  assert.equal(stale.lines[0], 'STALE');
  assert.match(stale.lines[1], /not verified/);
});

test('REQ-GRAPH-009: a new importer or a deleted file makes the answer stale', () => {
  const root = built(jsSmall());
  write(root, 'd.mjs', "import './a.mjs';\n");
  assert.match(graph(root, 'importers', 'a.mjs').text, /added: d\.mjs/);
  fs.rmSync(path.join(root, 'd.mjs'));
  fs.rmSync(path.join(root, 'c.mjs'));
  assert.match(graph(root, 'importers', 'a.mjs').text, /removed: c\.mjs/);
});

test('an answer says when imports it could not follow may hide an importer', () => {
  const r = graph(built(project({ 'a.mjs': '', 'b.mjs': "import('./' + n);\nimport x from '@/a';\n" })), 'importers', 'a.mjs');
  assert.match(r.text, /no file in the graph imports it/);
  assert.match(r.text, /1 alias, 1 computed/);
});

test('outline gives headings with their line ranges; --json carries evidence and basis', () => {
  const root = built(project({ 'd.md': '# A\n\n## B\ntext\n# C\n', 'a.mjs': '', 'b.mjs': "import './a.mjs';\n" }));
  assert.deepEqual(graph(root, 'outline', 'd.md').lines, ['d.md:1-4  heading  A', 'd.md:3-4  heading  B', 'd.md:5-6  heading  C']);
  const json = JSON.parse(graph(root, 'importers', 'a.mjs', '--json').text);
  assert.equal(json.fresh, true);
  for (const e of json.results) assert.ok(e.basis && e.evidence.path && e.evidence.line && e.extractor);
});

test('arguments that make no sense exit 2', () => {
  const root = jsSmall();
  for (const args of [['frobnicate'], ['importers'], ['find', 'a', 'b'], ['status', '--budget', '-1'], ['status', '--nope']]) {
    assert.equal(graph(root, ...args).code, 2, args.join(' '));
  }
});
