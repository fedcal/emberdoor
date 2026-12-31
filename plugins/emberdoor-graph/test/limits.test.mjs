/**
 * The published limits, each shown on a small project. The titles are cited by plugins/graph.md in both languages,
 * and the last test fails when a limit is published with no test here, or shown here and not published.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { graph, project, stored } from './helpers.mjs';
import { fileId } from '../lib/build.mjs';

const TITLES = [];
const limit = (title, body) => { TITLES.push(title); test(`limit: ${title}`, body); };
const built = (files, options) => { const root = project(files, options); assert.equal(graph(root, 'build').code, 0); return root; };

limit('edges can be wrong in both directions', () => {
  const root = built({
    'a.mjs': '', 'renamed.cjs': "const { load } = { load: require };\nload('./a.mjs');\n", 'dead.mjs': "if (false) import('./a.mjs');\n",
    'note.yml': 'message: nothing here runs a.mjs any more\n',
  });
  const text = graph(root, 'show', 'a.mjs').text;
  assert.doesNotMatch(text, /renamed\.cjs/, 'an import under another name is missed');
  assert.match(text, /dead\.mjs/, 'an import that never runs is an edge');
  assert.match(text, /note\.yml/, 'a sentence that names the file is an edge');
});

limit('imports are read for JavaScript, TypeScript, Python and Java only', () => {
  const root = built({ 'main.go': 'package main\n', 'util.go': 'package main\n' });
  assert.equal(graph(root, 'importers', 'util.go').code, 2);
});

limit('there is no symbol, call or inheritance edge', () => {
  const root = built({ 'a.ts': 'export class A {}\n', 'b.ts': "import { A } from './a';\nclass B extends A {}\nnew B();\n" });
  assert.deepEqual([...new Set(stored(root).edges.map((e) => e.kind))], ['imports']);
  assert.ok(stored(root).nodes.every((n) => ['file', 'directory'].includes(n.kind)));
});

limit('a name search has no notion of meaning', () => {
  const root = built({ 'login.mjs': '', 'session.mjs': '' });
  assert.equal(graph(root, 'find', 'authentication').code, 1);
});

limit('an impact list is a place to look, not proof that nothing else breaks', () => {
  const root = built({ 'prices.json': '{}\n', 'reader.mjs': "import fs from 'node:fs';\nfs.readFileSync(['prices', 'json'].join('.'));\n" });
  const r = graph(root, 'impact', 'prices.json');
  assert.doesNotMatch(r.text, /reader\.mjs/, 'it reads the file and is not listed');
  assert.match(r.text, /^no use of prices\.json was found in what was read\n.*computed name.* cannot be excluded/);
  const some = graph(built({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n" }), 'impact', 'a.mjs');
  assert.match(some.text, /not proof that nothing else breaks/);
});

limit('an import that cannot be proven is counted, not followed', () => {
  const root = built({ 'a.mjs': '', 'b.mjs': "const n = './a.mjs';\nimport(n);\nimport '#a';\n" });
  const r = graph(root, 'importers', 'a.mjs');
  assert.equal(r.code, 2, 'nothing found is not nothing there');
  assert.match(r.text, /not followed anywhere in the tree: .*1 computed/);
});

limit('Java classes of one package use each other without an import', () => {
  const root = built({ 'x/A.java': 'package x;\nclass A {}\n', 'x/B.java': 'package x;\nclass B { A a; }\n' });
  const r = graph(root, 'importers', 'x/A.java');
  assert.equal(r.code, 2, 'nothing found is not nothing there');
  assert.match(r.text, /that use is not seen/);
});

limit('two paths that differ only by case are two files, and a system that ignores case keeps one', (t) => {
  assert.notEqual(fileId('Util.mjs'), fileId('util.mjs'));
  const root = project({ 'util.mjs': '', 'b.mjs': "import './Util.mjs';\n" });
  if (fs.existsSync(path.join(root, 'UTIL.mjs'))) { t.diagnostic('this file system ignores case: only the ids were compared'); }
  // An import with the wrong case runs on such a system and is not resolved on any.
  assert.equal(graph(root, 'build').code, 0);
  assert.deepEqual(stored(root).build.unresolved.map((u) => u.reason), ['similar-name']);
});

limit('line endings are part of a file, so a checkout that rewrites them gives another graph', () => {
  const [lf, crlf] = ['\n', '\r\n'].map((end) => fs.readFileSync(path.join(built({ 'a.mjs': `export const a = 1;${end}` }), '.emberdoor', 'graph', 'graph.json'), 'utf8'));
  assert.notEqual(lf, crlf);
});

limit('a group follows declared packages and folders, so a subsystem across folders is not one', () => {
  const root = built({ 'api/pay.mjs': "import '../db/pay.mjs';\nimport '../ui/pay.mjs';\n", 'db/pay.mjs': '', 'ui/pay.mjs': '' });
  assert.deepEqual(stored(root).groups.map((g) => g.id), ['folder:api', 'folder:db', 'folder:ui']);
});

limit('a record that names a path is not proof that it rules the path or still holds', () => {
  const root = built({ 'a.mjs': '', 'docs/adr/0001-x.md': '# Old\nStatus: superseded. We no longer use `a.mjs`.\n' });
  assert.match(graph(root, 'show', 'a.mjs').text, /0001-x\.md:2 {2}constrains/);
});

limit('a test is known by its name, not by what it runs', () => {
  const root = built({ 'a.mjs': '', 'checks.mjs': "import './a.mjs';\n", 'a.test.mjs': "import './a.mjs';\n" });
  assert.match(graph(root, 'impact', 'a.mjs').lines[0], /2 file\(s\) reached from a\.mjs, 1 of them tests/);
});

limit('outside a git repository no ignore rules apply', () => {
  const files = { '.gitignore': 'out/\n', 'out/x.mjs': '', 'a.mjs': '' };
  assert.equal(graph(built(files), 'find', 'x.mjs').code, 0);
  assert.equal(graph(built(files, { git: true }), 'find', 'x.mjs').code, 1);
});

const DOCS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'site', 'src', 'content', 'docs');

test('every published limit names its test, in both languages, and the limits page links here', { skip: fs.existsSync(DOCS) ? false : 'not a source checkout' }, () => {
  for (const loc of ['en', 'it']) {
    const page = fs.readFileSync(path.join(DOCS, loc, 'plugins', 'graph.md'), 'utf8');
    const section = /^## Limit[si]\r?\n([\s\S]+?)^## /m.exec(page)[1];
    const cited = [...section.matchAll(/^\| .+ \| `([^`]+)` \|\r?$/gm)].map((m) => m[1]);
    assert.deepEqual(cited.sort(), [...TITLES].sort(), loc);
    assert.match(fs.readFileSync(path.join(DOCS, loc, 'start', 'limits.md'), 'utf8'), new RegExp(`\\(/${loc}/plugins/graph/#`), loc);
  }
});

test('a tiny budget holds, and the sentence on proof is never the part left out', () => {
  const root = project({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n", 'c.mjs': "import './a.mjs';\n" });
  const map = graph(root, 'report', '--map', '--live', '--budget', '12');
  assert.ok(Math.ceil(`${map.text}\n`.length / 4) <= 12, map.text);
  assert.match(map.text, /omitted \(budget 12\)/);
  assert.match(graph(root, 'impact', 'a.mjs', '--live', '--budget', '30').text, /a place to look, not proof/);
});
