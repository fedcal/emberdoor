/** REQ-GRAPH-004 and -028: an incremental build is the full build, and a tracked graph can be checked. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { project, graph, write } from './helpers.mjs';

const TREE = {
  'a.mjs': '', 'b.mjs': "import './a.mjs';\nimport './gone.mjs';\nimport left from 'left';\n", 'c.ts': "import type { A } from './a.mjs';\nimport '@acme/lib';\n",
  'p/x.py': 'from . import y\nimport os\n', 'p/y.py': '', 'j/com/x/A.java': 'import com.x.B;\n', 'j/com/x/B.java': '',
  'doc.md': '# One\n# One\n[a](a.mjs) `later.md` AKIAIOSFODNN7EXAMPLE\n## AKIAIOSFODNN7EXAMPLE\n', 'ci.yml': 'run: node b.mjs\n', 'bad.mjs': '`never closed\n',
  'package.json': '{"workspaces":["packages/*"],"dependencies":{"left":"1"}}', 'packages/lib/package.json': '{"name":"@acme/lib","main":"i.js"}', 'packages/lib/i.js': '',
};
const file = (root, name = 'graph.json') => path.join(root, '.emberdoor', 'graph', name);
const bytes = (root) => fs.readFileSync(file(root), 'utf8');
const ready = (files = TREE, options) => { const root = project(files, options); assert.equal(graph(root, 'build').code, 0); return root; };
const again = (r) => Number(/read again by an extractor: (\d+)/.exec(r.text)[1]);

/** The full build of a copy of the same tree, made from nothing. */
function full(root) {
  const copy = project({});
  for (const name of fs.readdirSync(root).filter((n) => n !== '.emberdoor')) fs.cpSync(path.join(root, name), path.join(copy, name), { recursive: true });
  assert.equal(graph(copy, 'build', '--full').code, 0);
  return bytes(copy);
}

const EDITS = {
  'a file edited': (root) => write(root, 'b.mjs', "import './c.ts';\n"),
  'a heading edited': (root) => write(root, 'doc.md', '# Two\n'),
  'a file added that others already named': (root) => { write(root, 'later.md', ''); write(root, 'gone.mjs', ''); },
  'a file deleted': (root) => fs.rmSync(path.join(root, 'a.mjs')),
  'a manifest edited': (root) => write(root, 'packages/lib/package.json', '{"name":"@acme/other","main":"i.js"}'),
  'a file that could not be read, repaired': (root) => write(root, 'bad.mjs', "import './a.mjs';\n"),
  'nothing': () => {},
};
for (const [name, edit] of Object.entries(EDITS)) {
  test(`REQ-GRAPH-004: after ${name}, the incremental build is byte for byte the full one`, () => {
    const root = ready();
    edit(root);
    const r = graph(root, 'build');
    assert.equal(r.code, 0, r.text);
    assert.equal(bytes(root), full(root));
    assert.equal(graph(root, 'status').code, 0);
  });
}

test('REQ-GRAPH-004: only the edited file is extracted again, and the difference is printed', () => {
  const root = ready();
  const base = again(graph(root, 'build')); // manifests, and the file with a missing import, are always read
  assert.equal(base, 3);
  write(root, 'a.mjs', 'export const a = 1;\n');
  const r = graph(root, 'build');
  assert.match(r.text, /added 0, changed 1, removed 0/);
  assert.equal(again(r), base + 1);
  fs.utimesSync(path.join(root, 'a.mjs'), new Date(0), new Date(0));
  assert.match(graph(root, 'build').text, /changed 0/);
});

test('REQ-GRAPH-004: a target that was left out and is then deleted changes the reason', () => {
  const root = ready({ 'b.mjs': "import './x.mjs';\n", 'x.mjs': '', 'c.mjs': '', '.emberdoor/config.json': '{"graph":{"exclude":["x.mjs"]}}' });
  assert.match(bytes(root), /"reason":"excluded"\}\]/);
  fs.rmSync(path.join(root, 'x.mjs'));
  assert.equal(graph(root, 'build').code, 0);
  assert.match(bytes(root), /"reason":"missing"\}\]/);
  assert.equal(graph(root, 'status').code, 0);
});

test('REQ-GRAPH-004: a manifest that is not JSON, or not of this graph, gives a full build', () => {
  const root = ready();
  const good = bytes(root);
  for (const [text, says] of [['{', /manifest unreadable: full build/], ['{"files":{"a.mjs":null}}', /manifest unreadable: full build/], [fs.readFileSync(file(root, 'manifest.json'), 'utf8').replace(/"graph": "./, '"graph": "x'), /not the one the manifest describes: full build/]]) {
    fs.writeFileSync(file(root, 'manifest.json'), text);
    const r = graph(root, 'build');
    assert.equal(r.code, 0);
    assert.match(r.text, says);
    assert.equal(bytes(root), good);
  }
});

test('REQ-GRAPH-009: a graph and a manifest forged together are taken over by a build and still never answer', () => {
  const root = ready();
  const forged = bytes(root).replace(/^.*"from":"file:root\/c\.ts","to":"file:root\/a\.mjs".*\n/m, '');
  assert.notEqual(forged, bytes(root));
  fs.writeFileSync(file(root), forged);
  const manifest = fs.readFileSync(file(root, 'manifest.json'), 'utf8').replace(/"graph": "[0-9a-f]+"/, `"graph": "${createHash('sha256').update(forged).digest('hex')}"`);
  fs.writeFileSync(file(root, 'manifest.json'), manifest);
  assert.equal(graph(root, 'build').code, 0);
  const refused = graph(root, 'importers', 'a.mjs');
  assert.equal(refused.code, 2);
  assert.match(refused.text, /build --full --root/, 'the same build again would take the forged part over again');
  assert.match(graph(root, 'status').text, /build --full --root/);
  assert.equal(graph(root, 'build', '--full').code, 0);
  assert.match(graph(root, 'importers', 'a.mjs').text, /^c\.ts:1/m);
});

test('REQ-GRAPH-028: build --check names one path when the graph is older than the tree, and writes nothing', () => {
  const root = ready();
  const listing = () => fs.readdirSync(path.join(root, '.emberdoor'), { recursive: true }).map((f) => { const s = fs.statSync(path.join(root, '.emberdoor', f)); return `${f} ${s.size} ${s.mtimeMs}`; });
  const before = listing();
  assert.deepEqual([graph(root, 'build', '--check').code, listing()], [0, before]);
  write(root, 'c.ts', '');
  write(root, 'z.mjs', '');
  const r = graph(root, 'build', '--check');
  assert.equal(r.code, 1);
  assert.deepEqual(r.lines, ['c.ts: the stored graph is not what the tree gives']);
  assert.deepEqual(listing(), before);
});

test('REQ-GRAPH-028: the graph is tracked by default, its manifest is not, and a setting leaves both out', { skip: process.platform === 'win32' }, () => {
  const root = ready({ 'a.mjs': '' }, { git: true });
  const listed = () => execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' }).split('\n').filter((l) => l.includes('graph'));
  assert.deepEqual(listed(), ['?? .emberdoor/graph/.gitignore', '?? .emberdoor/graph/graph.json']);
  write(root, '.emberdoor/config.json', '{"graph":{"artifact":"ignored"}}');
  assert.equal(graph(root, 'build').code, 0);
  assert.deepEqual(listed(), []);
  write(root, '.emberdoor/config.json', '{"graph":{"artifact":"shared"}}');
  assert.equal(graph(root, 'build').code, 2);
});

test('REQ-GRAPH-028: what git ignores on one machine changes nothing in the graph', { skip: process.platform === 'win32' }, () => {
  const files = { '.gitignore': 'dist/\nnode_modules/\n.env\n*.log\n', 'a.mjs': "import './dist/x.mjs';\n", 'src/b.mjs': '' };
  const clean = ready(files, { git: true });
  const used = ready(files, { git: true });
  for (const f of ['dist/x.mjs', 'node_modules/p/i.js', '.env', 'src/x.log']) write(used, f, '');
  assert.equal(graph(used, 'status').code, 0, 'installing and building leaves the graph fresh');
  assert.equal(graph(used, 'build', '--check').code, 0);
  assert.equal(graph(used, 'build', '--full').code, 0);
  assert.equal(bytes(used), bytes(clean));
  const listed = graph(used, 'build', '--show-skipped').text;
  assert.match(listed, /skipped dist \(ignored\)/);
  assert.doesNotMatch(listed, /\.env/, 'a sensitive name is not printed, ignored or not');
});

/** The same bytes on every system: this hash was made on macOS, and each leg of the matrix compares with it. */
const EXPECTED = 'c48bc1a8240b7fb670086e6b47e3414c2f1a3e6f24d641031f52ef8bbeed2bb2';
test('REQ-GRAPH-028: one tree gives one graph, on every operating system', () => {
  assert.equal(createHash('sha256').update(bytes(ready())).digest('hex'), EXPECTED);
});

test('REQ-GRAPH-004: an interrupted build leaves the previous graph', () => {
  const root = ready();
  const before = bytes(root);
  fs.writeFileSync(path.join(path.dirname(file(root)), '.graph.json.1.tmp'), 'half');
  write(root, 'a.mjs', 'x\n');
  assert.equal(graph(root, 'status').code, 1);
  assert.equal(bytes(root), before);
});

test('a stored graph with an entry of the wrong shape is not a graph, and a build replaces it', () => {
  const root = ready();
  const good = bytes(root);
  for (const [from, to] of [[/"unresolved":\[/, '"unresolved":[null,'], [/"errors":\[/, '"errors":[{"path":1},'], [/"skipped":\[/, '"skipped":[7,'], [/"extractors":\[/, '"extractors":[null,']]) {
    const forged = good.replace(from, to);
    assert.notEqual(forged, good);
    fs.writeFileSync(file(root), forged);
    fs.writeFileSync(file(root, 'manifest.json'), fs.readFileSync(file(root, 'manifest.json'), 'utf8').replace(/"graph": "[0-9a-f]+"/, `"graph": "${createHash('sha256').update(forged).digest('hex')}"`));
    assert.match(graph(root, 'status').text, /is not a graph\.v1 graph/);
    const r = graph(root, 'build');
    assert.equal(r.code, 0, r.text);
    assert.match(r.text, /not readable: full build/);
    assert.equal(bytes(root), good);
  }
});

test('a build says which files git does not track, because a clean clone gives another graph', () => {
  const root = ready({ 'a.mjs': '', 'new.mjs': "import './a.mjs';\n", '.gitignore': 'out.mjs\n', 'out.mjs': '' }, { git: true });
  execFileSync('git', ['add', 'a.mjs', '.gitignore'], { cwd: root });
  assert.match(graph(root, 'build').text, /1 file\(s\) in this graph are not tracked by git.*: new\.mjs$/m);
  execFileSync('git', ['add', 'new.mjs'], { cwd: root });
  assert.doesNotMatch(graph(root, 'build').text, /not tracked by git/);
  write(root, 'more.mjs', '');
  write(root, '.emberdoor/config.json', '{"graph":{"artifact":"ignored"}}');
  assert.doesNotMatch(graph(root, 'build').text, /not tracked by git/, 'a graph kept out of git is compared with nothing');
});
