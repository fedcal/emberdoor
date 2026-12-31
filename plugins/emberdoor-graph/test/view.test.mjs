/** REQ-GRAPH-018: one local page, that asks for nothing, with the same boxes and lines as text. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { project, graph, stored, write } from './helpers.mjs';

const TREE = {
  'src/a.ts': "import './b';\n", 'src/b.ts': "import 'left-pad';\n", 'src/b.test.ts': "import './b';\n",
  'package.json': '{"name":"shop","dependencies":{"left-pad":"1"}}', 'docs/x.md': '# Title\n[b](../src/b.ts)\n',
};
const file = (root) => path.join(root, '.emberdoor', 'graph', 'view.html');
const page = (root) => fs.readFileSync(file(root), 'utf8');
const dataOf = (html) => JSON.parse(/<script type="application\/json" id="data">([^<]*)<\/script>/.exec(html)[1]);
/** The part of the page that decides what is shown, run without a browser. */
function modelOf(html) {
  const [, source] = /<script id="model">([\s\S]*?)<\/script>/.exec(html);
  return vm.runInNewContext(`${source}\nmodel`)(dataOf(html));
}
const plain = (v) => JSON.parse(JSON.stringify(v));
const built = (files, config) => {
  const root = project({ ...files, ...(config ? { '.emberdoor/config.json': JSON.stringify({ graph: config }) } : {}) });
  assert.equal(graph(root, 'build').code, 0);
  return root;
};

test('REQ-GRAPH-018: the page holds every node of the graph and asks for nothing outside itself', () => {
  const root = built(TREE);
  const r = graph(root, 'view');
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /view\.html/);
  const html = page(root);
  assert.doesNotMatch(html, /https?:/i);
  assert.doesNotMatch(html, /\b(?:src|href|srcset|action|poster)\s*=/i);
  assert.doesNotMatch(html, /@import|url\((?!#)|\bfetch\b|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport\s*\(|innerHTML/i);
  assert.equal(dataOf(html).nodes.length, stored(root).nodes.length);
  assert.equal(dataOf(html).edges.length, stored(root).edges.length);
  assert.match(html, /<main[^>]* data-view="all"/);
  assert.doesNotMatch(html, /id="limit"/);
});

test('REQ-GRAPH-018: the policy of the page allows only its own two scripts and its own style', () => {
  const root = built(TREE);
  graph(root, 'view');
  const html = page(root);
  const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  assert.match(policy, /^default-src 'none';/);
  assert.doesNotMatch(policy, /unsafe|\*|\bself\b/);
  const parts = [...html.matchAll(/<(?:script id="(?:model|page)"|style)>([\s\S]*?)<\/(?:script|style)>/g)].map((m) => m[1]);
  assert.equal(parts.length, 3);
  for (const text of parts) assert.ok(policy.includes(`'sha256-${crypto.createHash('sha256').update(text).digest('base64')}'`));
});

test('REQ-GRAPH-018: one node more than the limit opens on the groups and says so; at the limit it does not', () => {
  // Three files, the settings file and one package are drawn: folders are not.
  const files = { 'src/a.ts': "import './b';\nimport 'left-pad';\n", 'src/b.ts': '', 'package.json': '{"dependencies":{"left-pad":"1"}}' };
  const drawn = (n) => { const root = built(files, { viewNodeLimit: n }); assert.equal(graph(root, 'view').code, 0); return page(root); };
  assert.match(drawn(5), /<main[^>]* data-view="all"/);
  const over = drawn(4);
  assert.match(over, /<main[^>]* data-view="groups"/);
  assert.match(over, /<p id="limit"[^>]*>[^<]*5[^<]*4[^<]*<\/p>/);
  assert.deepEqual(plain(modelOf(over).view('groups').boxes.map((b) => b.text)), ['.', '.emberdoor', 'src']);
});

test('REQ-GRAPH-018: no graph, a stale one and --live are refused, and no page is written', () => {
  const none = project(TREE);
  assert.equal(graph(none, 'view').code, 2);
  assert.ok(!fs.existsSync(file(none)));
  const root = built(TREE);
  assert.equal(graph(root, 'view', '--live').code, 2);
  write(root, 'src/a.ts', '');
  const stale = graph(root, 'view');
  assert.equal(stale.code, 2);
  assert.match(stale.text, /src\/a\.ts/);
  assert.ok(!fs.existsSync(file(root)));
  assert.equal(graph(root, 'view', '--allow-stale').code, 0);
  assert.match(page(root), /<li>STALE/);
});

test('REQ-GRAPH-018: a build never writes the page, and git does not take it', () => {
  const root = project(TREE, { git: true });
  graph(root, 'build');
  assert.ok(!fs.existsSync(file(root)));
  graph(root, 'view');
  assert.match(fs.readFileSync(path.join(root, '.emberdoor/graph/.gitignore'), 'utf8'), /^view\.html$/m);
  assert.equal(graph(root, 'status').code, 0, 'the page does not make the graph stale');
});

test('REQ-GRAPH-018: what the drawing shows is listed as text, with the place that proves each line', () => {
  const root = built(TREE);
  graph(root, 'view');
  const m = modelOf(page(root));
  const all = m.view('all');
  assert.deepEqual(plain(all.boxes.map((b) => b.text)), ['docs/x.md', 'package.json', 'src/a.ts', 'src/b.test.ts', 'src/b.ts', 'left-pad']);
  const lines = plain(all.lines.map((l) => l.text));
  assert.ok(lines.includes('src/a.ts imports src/b.ts [matched], src/a.ts line 1') || lines.includes('src/a.ts imports src/b.ts [parsed], src/a.ts line 1'), lines.join('\n'));
  for (const l of all.lines) assert.ok(all.boxes[l.from] && all.boxes[l.to]);
  const at = dataOf(page(root)).nodes.findIndex((n) => n[2] === 'src/b.ts');
  const one = m.view(`node:${at}`);
  assert.match(one.title, /src\/b\.ts/);
  assert.ok(['src/a.ts', 'src/b.test.ts', 'docs/x.md'].every((f) => one.boxes.some((b) => b.text === f)));
});

test('REQ-GRAPH-018: a possible link is shown as possible, and gaps are named on the page', () => {
  const root = built({ 'm.ts': "import './a';\nimport(x);\n", 'a.ts': '', 'a.js': '', 'c.vue': '' });
  graph(root, 'view');
  const html = page(root);
  const lines = plain(modelOf(html).view('all').lines);
  assert.equal(lines.filter((l) => l.possible && /\[possible: .+\], m\.ts line 1/.test(l.text)).length, 2);
  assert.match(html, /<li>not followed anywhere in the tree: [^<]*possible/);
  assert.match(html, /<li>1 file\(s\) can import and are not read/);
});

test('REQ-GRAPH-018: a view past the limit draws what fits and says how much is left; search and the tree reach the rest', () => {
  const many = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`src/f${i}.ts`, i ? "import './f0';\n" : '']));
  const root = built(many, { viewNodeLimit: 4 });
  graph(root, 'view');
  const m = modelOf(page(root));
  const v = m.view(`group:${dataOf(page(root)).groups.findIndex((g) => g[0] === 'src')}`);
  assert.equal(v.boxes.length, 4);
  assert.match(v.left, /4 of 8/);
  assert.equal(m.search('F7').found[0].text, 'src/f7.ts');
  assert.equal(m.search('zzz').found.length, 0);
  assert.equal(m.folder('src').files.length, 8);
  const hub = m.view(`node:${dataOf(page(root)).nodes.findIndex((n) => n[2] === 'src/f0.ts')}`);
  assert.equal(hub.boxes.length, 4);
  assert.equal(hub.lines.filter((l) => l.text.includes(' imports ')).length, 7, 'the text lists every edge, drawn or not');
  assert.equal(hub.boxes[0].text, 'src/f0.ts', 'the node asked for is always drawn');
});

test('REQ-GRAPH-018: a name from the project cannot end the script, add a tag or look like a link', () => {
  const root = built({ 'src/a.ts': '', 'docs/x.md': '# </script><img src=http://evil.test onerror=alert(1)>\n# <!--<script>\n' });
  graph(root, 'view');
  const html = page(root);
  assert.equal(html.match(/<\/script>/g).length, 3);
  assert.doesNotMatch(html, /<img|https?:|\bsrc\s*=|<!--</i);
  assert.ok(dataOf(html).nodes.some((n) => n[1].includes('</script>')));
});

test('REQ-GRAPH-018: two pages of one graph are the same bytes, and hold no folder of this computer', () => {
  const [a, b] = [built(TREE), built(TREE)];
  graph(a, 'view'); graph(b, 'view');
  assert.equal(page(a), page(b));
  assert.ok(!page(a).includes(path.basename(a)));
});

/** Every view of a project with a decision on a folder, a possible record and a possible import between groups. */
const LINKED = {
  'src/pay.mjs': '', 'docs/adr/0002-y.md': '# 2. Y\nEverything in `src/` is pure.\n', 'web/a.ts': "import '../lib/b';\n", 'lib/b.ts': '', 'lib/b.js': '',
  'docs/adr/0003-z.md': '# 3. Z\n\nStatus: superseded\n\nSee `lib/b.*`.\n', 'docs/lib/b.txt': '',
};
test('a record on a folder is shown with the files of that folder, and has a line in the drawing', () => {
  const root = built(LINKED);
  assert.equal(graph(root, 'view').code, 0);
  const m = modelOf(page(root));
  const all = m.view('all');
  const pay = m.view(all.boxes.find((b) => b.text === 'src/pay.mjs').key);
  assert.ok(pay.lines.some((l) => /^0002 Y \(status not read\) constrains src \[matched\], docs\/adr\/0002-y\.md line 2$/.test(l.text)), JSON.stringify(pay.lines));
  assert.ok(pay.boxes.some((b) => b.text.startsWith('0002 Y')));
  const adr = all.boxes.findIndex((b) => b.text.startsWith('0002 Y'));
  assert.ok(all.lines.some((l) => l.from === adr && all.boxes[l.to]?.text === 'src'), 'the box of the decision has a line');
  assert.ok(all.boxes.some((b) => b.text === '0003 Z (superseded)'));
});

test('the groups say what records and possible links lead from one to another, and never that none was found when one exists', () => {
  const root = built(LINKED);
  graph(root, 'view');
  const lines = plain(modelOf(page(root)).view('groups').lines);
  const text = lines.map((l) => l.text).join('\n');
  assert.match(text, /^docs: 1 record line\(s\) name src, the first at docs\/adr\/0002-y\.md line 2$/m);
  assert.match(text, /^web: 1 possible link\(s\) to lib, the first at web\/a\.ts line 1$/m);
  assert.match(text, /^docs: 1 record line\(s\) may name lib, the first at docs\/adr\/0003-z\.md line 5$/m);
  assert.deepEqual([...new Set(lines.filter((l) => l.possible).map((l) => /possible|may/.test(l.text)))], [true]);
  const wide = built({ ...Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`t/f${i}.mjs`, ''])), 'docs/adr/0001-x.md': '`t/*.mjs`\n' });
  graph(wide, 'view');
  const v = modelOf(page(wide));
  assert.match(plain(v.view('all').lines).map((l) => l.text).join('\n'), /the pattern `t\/\*\.mjs` fits 60 files/);
  const one = v.view(v.view('all').entries.find((b) => b.text === 't/f0.mjs').key);
  assert.match(one.none, /1 name\(s\) or pattern\(s\) of records fit too many files/);
});
