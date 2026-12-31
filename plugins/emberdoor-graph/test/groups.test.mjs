/** Groups, the map and the text exports: REQ-GRAPH-019, -020 and -021. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { project, graph, stored, write } from './helpers.mjs';

const TREE = {
  'package.json': '{"name":"root"}', 'tool.mjs': "import './packages/pay/index.mjs';\n", 'README.md': '# Root\n',
  'packages/pay/package.json': '{"name":"@shop/pay","main":"index.mjs"}', 'packages/pay/index.mjs': "import './rate.mjs';\nimport '../web/ui.mjs';\n", 'packages/pay/rate.mjs': '',
  'packages/web/package.json': '{"name":"@shop/web"}', 'packages/web/ui.mjs': '', 'packages/web/deep/x.mjs': "import '../ui.mjs';\n",
  'svc/pyproject.toml': '', 'svc/app.py': '', 'docs/a.md': '[b](b.md)\n', 'docs/b.md': '',
};
const groups = (root) => stored(root).groups;

test('REQ-GRAPH-020: a group is a declared package, else a top folder, and every file is in one', () => {
  const root = project(TREE);
  graph(root, 'build');
  assert.deepEqual(groups(root).map((g) => [g.id, g.name, g.nodes.length]), [
    ['folder:.', '.', 3], ['folder:docs', 'docs', 2], ['package:packages/pay', '@shop/pay', 3], ['package:packages/web', '@shop/web', 3], ['package:svc', 'svc', 2],
  ]);
  const files = stored(root).nodes.filter((n) => n.kind === 'file').map((n) => n.id).sort();
  assert.deepEqual(groups(root).flatMap((g) => g.nodes).sort(), files);
});

test('REQ-GRAPH-020: two builds of one tree give the same groups, whatever order the files were written in', () => {
  const [a, b] = [project(TREE), project(Object.fromEntries(Object.entries(TREE).reverse()))];
  for (const root of [a, b]) graph(root, 'build');
  assert.equal(JSON.stringify(groups(a)), JSON.stringify(groups(b)));
  write(b, 'tool.mjs', "import './packages/web/ui.mjs';\n");
  graph(b, 'build');
  assert.equal(JSON.stringify(groups(a)), JSON.stringify(groups(b)), 'an edge does not move a file to another group');
});

test('REQ-GRAPH-020: stats --groups counts the edges inside and across, and gives no figure where there is none', () => {
  const r = graph(project(TREE), 'stats', '--groups', '--live');
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /^packages\/pay {2}@shop\/pay {2}3 files, 2 edges inside, 2 across, cohesion 0\.50$/m);
  assert.match(r.text, /^svc {2}svc {2}2 files, 0 edges inside, 0 across, cohesion n\/a$/m);
});

test('REQ-GRAPH-019: the map fits its budget, says what it left out, and each line names a file or folder that is there', () => {
  const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`part${i}/m.mjs`, i ? `import '../part${i - 1}/m.mjs';\n` : '']));
  const root = project(many);
  for (const budget of [90, 300, 5000]) {
    const r = graph(root, 'report', '--map', '--live', '--budget', String(budget));
    assert.equal(r.code, 0, r.text);
    assert.ok(Math.ceil(`${r.text}\n`.length / 4) <= budget, `${budget}: ${r.text.length}`);
    const cited = r.lines.filter((l) => /^part/.test(l)).map((l) => l.split(/ {2}|:/)[0]);
    assert.ok(cited.length > 0 || budget < 100);
    for (const p of cited) assert.ok(fs.existsSync(path.join(root, p)), p);
    if (budget < 5000) assert.match(r.lines.at(-1), /^… \d+ of \d+ omitted \(budget \d+\)$/);
  }
  assert.match(graph(project(TREE), 'report', '--map', '--live').text, /^packages\/pay\/index\.mjs:2 {2}imports {2}packages\/web {2}\(1 edge\)$/m);
});

test('REQ-GRAPH-019: a report lists a cycle once, the most imported files, and the records that name a path no longer there', () => {
  const root = project({ 'a.mjs': "import './b.mjs';\n", 'b.mjs': "import './a.mjs';\n", 'c.mjs': "import './a.mjs';\n", 'src/x.mjs': '',
    '.emberdoor/memory/facts/fact-0001.md': '---\nid: fact-0001\ntitle: T\n---\nSee `src/gone.mjs`, `src/x.mjs` and `lib/of/another.mjs`.\n', 'docs/adr/0001-self.md': 'This is `docs/adr/0001-self.md`.\n' });
  const r = graph(root, 'report', '--live');
  assert.equal(r.code, 0, r.text);
  assert.equal(r.lines.filter((l) => l.includes('a.mjs -> b.mjs -> a.mjs')).length, 1, r.text);
  assert.match(r.text, /^a\.mjs {2}2 files import it$/m);
  assert.match(r.text, /^\.emberdoor\/memory\/facts\/fact-0001\.md:5 {2}fact-0001 {2}src\/gone\.mjs$/m);
  assert.doesNotMatch(r.text, /0001-self\.md:1/, 'a record that names itself');
  assert.doesNotMatch(r.text, /another\.mjs/, 'a path below a folder the project does not have may be of another project');
  graph(root, 'build');
  write(root, 'c.mjs', '');
  assert.equal(graph(root, 'report').code, 2, 'a stale graph gives no report');
});

const EXPORTS = fileURLToPath(new URL('./fixtures/exports/', import.meta.url));
const SMALL = { 'src/a.mjs': '', 'src/b&"<c>.mjs': "import './a.mjs';\n", 'docs/d.md': '# D\n[a](../src/a.mjs)\n' };
for (const format of ['graphml', 'dot', 'mermaid', 'svg']) {
  test(`REQ-GRAPH-021: ${format} is the file of the fixture, the same each time`, { skip: process.platform === 'win32' ? 'a name of the fixture is not allowed on Windows' : false }, () => {
    const root = project(SMALL);
    const text = graph(root, 'export', '--format', format, '--live').text;
    assert.equal(graph(root, 'export', '--format', format, '--live').text, text);
    if (process.env.UPDATE_EXPORTS) fs.writeFileSync(path.join(EXPORTS, `small.${format}`), `${text}\n`);
    assert.equal(`${text}\n`, fs.readFileSync(path.join(EXPORTS, `small.${format}`), 'utf8').replaceAll('\r\n', '\n'));
    if (format === 'graphml') {
      graph(root, 'build');
      assert.equal(text.match(/<node /g).length, stored(root).nodes.length);
      assert.equal(text.match(/<edge /g).length, stored(root).edges.length);
    }
  });
}

test('REQ-GRAPH-021: an export and the groups say what was not read or not followed, and which links are only possible', () => {
  const root = project({ 'a.ts': '', 'a.js': '', 'm.ts': "import './a';\nimport(x);\n", 'c.vue': '' });
  const marks = { graphml: /<!-- not followed anywhere in the tree: .*1 possible.* import\(s\) -->/, dot: /^\/\/ not followed .*1 possible/m, mermaid: /^%% not followed .*1 possible/m, svg: /<desc>[^<]*not followed [^<]*1 possible[^<]*c?.*\.vue/ };
  for (const [format, mark] of Object.entries(marks)) {
    const r = graph(root, 'export', '--format', format, '--live');
    assert.match(r.text, mark, format);
    assert.doesNotMatch(r.text, /possible.*m\.ts.*a\.ts/, 'no edge is drawn for it');
  }
  assert.match(graph(root, 'stats', '--groups', '--live').text, /note: not followed .*1 possible/);
  const forged = graph(project({ 'a.js': '', '-->\u2029x.js': "import './a.js';\n" }), 'export', '--format', 'graphml', '--live');
  assert.doesNotMatch(forged.text, /<!--[^>]*--[^>]/);
});

test('REQ-GRAPH-021: an unknown format is refused with the four there are, and a large graph is drawn by group', () => {
  const r = graph(project(SMALL), 'export', '--format', 'png', '--live');
  assert.equal(r.code, 1);
  assert.match(r.text, /graphml, dot, mermaid, svg/);
  const large = project(Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`p${i % 3}/f${i}.mjs`, i ? `import '../p${(i - 1) % 3}/f${i - 1}.mjs';\n` : ''])));
  const m = graph(large, 'export', '--format', 'mermaid', '--live');
  assert.equal(m.code, 0);
  assert.match(m.lines[0], /^%% groups, because the graph has \d+ nodes and the limit is \d+/);
  assert.equal(m.lines.filter((l) => /^ {2}n\d+\["/.test(l)).length, 3);
});
