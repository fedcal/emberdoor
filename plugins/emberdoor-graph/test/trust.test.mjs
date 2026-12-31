/** The inputs of the independent review of 24 December 2026, and the protections no test noticed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { project, write, graph, stored } from './helpers.mjs';
import { build, serialise } from '../lib/build.mjs';
import { readSettings, scan, nameKey } from '../lib/scope.mjs';
import { redact } from '../lib/redact.mjs';
import { readGraph, writeGraph } from '../lib/store.mjs';
import { freshness } from '../lib/fresh.mjs';
import { links } from '../lib/query.mjs';
import { jsImports } from '../lib/extract.mjs';
import { unbackedClaims } from '../scripts/claims.mjs';

const posix = { skip: process.platform === 'win32' };
const config = (g) => JSON.stringify({ graph: g });
const built = (root, options) => build(root, readSettings(root), options).graph;
const ready = (files, options) => {
  const root = project(files, options);
  assert.equal(graph(root, 'build').code, 0);
  return root;
};
const skips = (g) => Object.fromEntries(g.build.skipped.map((s) => [s.reason, s.count]));
const paths = (g) => g.nodes.filter((n) => n.kind === 'file').map((n) => n.path);

test('REQ-GRAPH-029: the files copied from the kernel are the kernel’s', () => {
  for (const file of ['lib/secrets.mjs', 'lib/names.mjs', 'lib/state-folders.mjs', 'lib/safe-git.mjs', 'lib/safe-write.mjs', 'scripts/win-spawn.mjs']) {
    const [mine, kernel] = ['emberdoor-graph', 'emberdoor-core'].map((p) => fs.readFileSync(new URL(`../../${p}/${file}`, import.meta.url), 'utf8'));
    assert.equal(mine, kernel, file);
  }
});

test('REQ-GRAPH-029: no secret, comment or environment value enters, from any position', () => {
  const token = `ghp_${'a1B2'.repeat(10)}`;
  const root = project({
    'front.md': '---\n# token: MARKER1\n---\n# Real one\n',
    'comment.md': '<!--\n# MARKER2\n-->\n# Real two\n',
    'list.md': '- ```bash\n  # export API_KEY=MARKER3\n  ```\n> ~~~\n> # MARKER4\n> ~~~\n## Real three\n',
    'open.md': '# Real four\n<!-- never closed\n# MARKER5\n',
    'names.md': '# AKIAIOSFODNN7EXAMPLE\n## DB_PASSWORD=MARKER6\n## db password = "MARKER7"\n## clone https://me:MARKER8@host/x\n## Step 1: install\n',
    'use.js': `require('${token}');\n`,
    [`${token}.md`]: '',
    'package.json': JSON.stringify({ name: 'p', dependencies: { [token]: '1' } }),
  });
  const g = built(root);
  const text = serialise(g);
  for (const marker of ['MARKER', 'AKIA', token]) assert.ok(!text.includes(marker), marker);
  const headings = g.nodes.filter((n) => n.kind === 'heading').map((n) => n.name);
  for (const real of ['Real one', 'Real two', 'Real three', 'Real four', 'Step 1: install', '[redacted]']) assert.ok(headings.includes(real), real);
  assert.ok(g.build.redacted >= 6, String(g.build.redacted));
  assert.equal(redact('Token rotation').redacted, false);
});

test('names that usually hold secrets get no node and no hash', () => {
  const names = ['prod.env', '.env-prod', '.env_local', '.git-credentials', '.docker/config.json', 'kubeconfig', 'gcp-service-account.json',
    'client_secret_123.json', 'app/secrets/db.txt', '.vault_pass', 'k.kdbx', 'k.ppk', 'terraform.tfvars.json', 'Secrets/a', 'ID_RSA'];
  const g = built(project({ 'a.mjs': '', ...Object.fromEntries(names.map((n) => [n, 'PIN=1234'])) }));
  assert.deepEqual(paths(g), ['a.mjs']);
  for (const folder of ['.ssh', '.aws', '.kube']) assert.deepEqual(paths(built(project({ 'a.mjs': '', [`${folder}/known_hosts`]: 'x' }))), ['a.mjs'], folder);
});

test('an ignored name is matched whatever its Unicode form', posix, () => {
  const composed = 'é-private.md';
  const decomposed = composed.normalize('NFD');
  assert.equal(nameKey(decomposed), composed);
  const root = project({ '.gitignore': `${composed}\n${decomposed}\n`, 'a.mjs': '', [decomposed]: '# SECRET-HEADING\n' }, { git: true });
  assert.ok(!serialise(built(root)).includes('SECRET'));
  const excluded = project({ 'a.mjs': '', [decomposed]: '# SECRET-HEADING\n', '.emberdoor/config.json': config({ exclude: [composed] }) });
  assert.ok(!serialise(built(excluded)).includes('SECRET'));
});

test('a checkout cannot turn its ignore rules off through git settings', posix, () => {
  const root = project({ '.gitignore': 'private/\n', 'a.mjs': '', 'private/k.md': '# KEPT-OUT\n' }, { git: true });
  const other = project({ 'x': '' });
  execFileSync('git', ['config', 'core.worktree', other], { cwd: root });
  const r = graph(root, 'build');
  assert.equal(r.code, 2, r.text);
  execFileSync('git', ['config', '--unset', 'core.worktree'], { cwd: root });
  // The checkout's own excludes file is replaced by the user's, so it cannot hide files either.
  write(root, '.git/hide', 'a.mjs\n');
  execFileSync('git', ['config', 'core.excludesFile', path.join(root, '.git', 'hide')], { cwd: root });
  assert.deepEqual(paths(built(root)), ['.gitignore', 'a.mjs']);
});

test('GIT_DIR in the environment does not redirect the ignore rules', posix, () => {
  const root = project({ '.gitignore': 'k.md\n', 'a.mjs': '', 'k.md': '# KEPT-OUT\n' }, { git: true });
  const other = project({ 'x': '' }, { git: true });
  write(other, '.git/info/exclude', 'a.mjs\n');
  const before = process.env.GIT_DIR;
  process.env.GIT_DIR = path.join(other, '.git');
  try { assert.deepEqual(paths(built(root)), ['.gitignore', 'a.mjs']); } finally {
    if (before === undefined) delete process.env.GIT_DIR; else process.env.GIT_DIR = before;
  }
});

test('REQ-GRAPH-009: a graph shipped with the repository is not believed', () => {
  const root = ready({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n", 'c.mjs': '' });
  const file = path.join(root, '.emberdoor', 'graph', 'graph.json');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('"from":"file:root/b.mjs"', '"from":"file:root/c.mjs"'));
  assert.equal(graph(root, 'status').code, 1);
  const r = graph(root, 'importers', 'a.mjs');
  assert.equal(r.code, 2);
  assert.ok(!r.text.includes('c.mjs:'), r.text);
});

test('a stored graph with a path out of the project, a repeated id or a loose edge is not read', () => {
  const root = ready({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n" });
  const good = stored(root);
  assert.ok(readGraph(root));
  const file = (g) => g.nodes.find((n) => n.kind === 'file');
  for (const forge of [
    (g) => { file(g).path = '/etc/passwd'; },
    (g) => { file(g).path = '../../x'; },
    (g) => { g.edges[0].evidence.path = 'a/../../x'; },
    (g) => { g.nodes.push({ ...file(g) }); },
    (g) => { g.edges[0].to = 'file:root/nowhere'; },
    (g) => { file(g).kind = 'symbol'; },
    (g) => { file(g).id = 'file:other/a.mjs'; },
    (g) => { delete file(g).path; },
  ]) {
    const g = structuredClone(good);
    forge(g);
    assert.throws(() => readGraph(root, JSON.stringify(g)), /not a graph\.v1 graph/, forge.toString());
  }
});

test('two things never share an id', () => {
  const g = built(project({
    'a.md': '# A\n# A\n# A~2\n# x.md#y\n', 'a.md#x.md': '# y\n',
    'package.json': '{"dependencies":{"emberdoor-core":"1"}}', '.claude-plugin/plugin.json': '{"dependencies":["emberdoor-core"]}',
  }));
  assert.equal(g.nodes.filter((n) => n.kind === 'heading').length, 5);
  assert.equal(new Set(g.nodes.map((n) => n.id)).size, g.nodes.length);
  assert.deepEqual(g.nodes.filter((n) => n.kind === 'package').map((n) => n.id), ['package:root/claude-plugin/emberdoor-core', 'package:root/npm/emberdoor-core']);
});

test('no name starts like an absolute path, at any depth', posix, () => {
  const g = built(project({ 'a/~tilde.mjs': '', 'a/C:x.mjs': '', 'a/~d/f': '' }));
  for (const n of g.nodes) assert.doesNotMatch(n.name, /^(?:\/|~|[A-Za-z]:|\\)/);
});

test('an importer is resolved by its own language, a workspace by name, and the rest is counted', () => {
  const g = built(project({
    'x.js': '', 'x.d.ts': '', 'y.js': '', 'y.ts': '',
    'use.js': "require('./x');\nrequire('./y');\n", 'use.ts': "import './y';\n",
    'package.json': '{"workspaces":["packages/*"],"dependencies":{"left":"1"}}',
    'packages/lib/package.json': '{"name":"@acme/lib","main":"index.js"}', 'packages/lib/index.js': '', 'packages/lib/util.js': '',
    'other/package.json': '{"name":"loose"}',
    'app.mjs': "import '@acme/lib';\nimport '@acme/lib/util';\nimport 'loose';\nimport '@app/util/z';\nimport 'components/Button';\nimport 'left';\nimport 'fs';\n",
  }));
  const targets = (from) => g.edges.filter((e) => e.from === `file:root/${from}` && e.kind === 'imports').map((e) => e.to).sort();
  assert.deepEqual(targets('use.js'), ['file:root/x.js']);
  assert.deepEqual(targets('use.ts'), [], 'y.js and y.ts both fit');
  assert.deepEqual(targets('app.mjs'), ['package:root/npm/fs', 'package:root/npm/left']);
  assert.deepEqual(g.build.unresolved.map((u) => `${u.line} ${u.reason}`), ['1 possible', '2 possible', '3 workspace', '4 undeclared', '5 undeclared', '2 possible', '1 possible']);
});

test('words that only look like an import give no edge and are counted', () => {
  const root = ready({
    'a.mjs': '', 'page.jsx': "export default () => <pre>import a from './a.mjs'</pre>;\n",
    'late.tsx': "const x = <p>\n  require('./a.mjs')\n</p>;\n",
    'plain.ts': '<?xml version="1.0"?>\n<TS><source>import x from "./a.mjs"</source></TS>\n',
    'wide.ts': Buffer.from('\uFEFFimport "./a.mjs";\n', 'utf16le'),
  });
  const r = graph(root, 'importers', 'a.mjs');
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /2 unproven/);
  assert.match(r.text, /2 file\(s\) could not be read, or not to the end/);
  assert.equal(stored(root).build.complete, false);
  assert.deepEqual(jsImports("import a from './a';\nconst v = <b/>;\n", 'ok.jsx').imports.map((i) => i.unproven), [undefined]);
});

test('an empty answer says what was not read', () => {
  const root = ready({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n", 'c.vue': '', '.emberdoor/config.json': config({ exclude: ['b.mjs'] }) });
  const r = graph(root, 'importers', 'a.mjs');
  assert.match(r.text, /1 file\(s\) can import and are not read for imports \(1 \.vue\)/);
  assert.match(r.text, /not read at all \(excluded 1\)/);
  const json = JSON.parse(graph(root, 'importers', 'a.mjs', '--json').text);
  assert.ok(json.messages.some((m) => m.includes('excluded 1')));
});

test('one type-only and one value import on a line make a value edge', () => {
  const g = built(project({ 'x.ts': '', 'a.ts': "import { b } from './x'; import type { A } from './x';\n", 'b.ts': "import type { A } from './x';\n" }));
  const edge = (from) => g.edges.find((e) => e.from === `file:root/${from}` && e.kind === 'imports');
  assert.equal(edge('a.ts').typeOnly, undefined);
  assert.equal(edge('b.ts').typeOnly, true);
});

test('REQ-GRAPH-028: with graph.artifact ignored, git leaves the graph out, and the first build is already fresh', posix, () => {
  const root = ready({ 'a.mjs': '', '.emberdoor/config.json': config({ artifact: 'ignored' }) }, { git: true });
  assert.equal(fs.readFileSync(path.join(root, '.emberdoor', 'graph', '.gitignore'), 'utf8'), '*\n');
  assert.equal(graph(root, 'status').code, 0);
  const listed = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' });
  assert.ok(!listed.includes('graph'), listed);
});

test('past the record limit the build stops with exit 2, in a small heap too', () => {
  const root = project({ 'a.md': '# a\n'.repeat(20) });
  assert.throws(() => built(root, { maxRecords: 10 }), /more than 10 names/);
  const many = project(Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`d/${i}.md`, `# heading ${i}\n`.repeat(4900)])));
  const script = fileURLToPath(new URL('../scripts/graph.mjs', import.meta.url));
  const r = spawnSync(process.execPath, ['--max-old-space-size=256', script, 'build', '--root', many], { encoding: 'utf8', timeout: 90_000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.equal(r.status, 2, `${r.status} ${r.stdout}`);
});

test('the settings file can lower a limit and cannot raise it', () => {
  const root = project({ 'a.mjs': '', '.emberdoor/config.json': config({ maxFiles: 1e9, maxFileBytes: 1e9, deadlineSeconds: 1e9 }) });
  const s = readSettings(root);
  assert.deepEqual([s.maxFiles, s.maxFileBytes, s.deadlineSeconds], [20_000, 1_000_000, 60]);
  write(root, '.emberdoor/config.json', ' '.repeat(1_000_001));
  assert.throws(() => readSettings(root), /not a readable settings file/);
});

test('too deep and too many entries are could-not-measure', () => {
  assert.throws(() => built(project({ [`${'d/'.repeat(66)}a`]: '' })), /nested more than/);
  const root = project({ '.emberdoor/config.json': config({ maxFiles: 1, exclude: ['*.txt'] }), ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`${i}.txt`, ''])) });
  assert.throws(() => built(root), /entries/);
});

test('a link or a pipe put in place of a file is not opened', posix, () => {
  const root = project({ 'a.mjs': '' });
  const pipe = path.join(root, 'p');
  execFileSync('mkfifo', [pipe]);
  const seen = [];
  const { skipped } = scan(root, readSettings(root), (f) => seen.push(f.rel));
  assert.deepEqual(seen, ['a.mjs']);
  assert.equal(skipped.special, 1);
});

test('the graph is replaced in one step, and one past the size limit is neither written nor read', posix, () => {
  const root = ready({ 'a.mjs': '' });
  const file = path.join(root, '.emberdoor', 'graph', 'graph.json');
  const first = fs.statSync(file).ino;
  writeGraph(root, fs.readFileSync(file, 'utf8'));
  assert.notEqual(fs.statSync(file).ino, first);
  assert.throws(() => writeGraph(root, 'x'.repeat(64 * 1024 * 1024 + 1)), /would exceed/);
  fs.truncateSync(file, 64 * 1024 * 1024 + 1);
  assert.throws(() => readGraph(root), /larger than/);
});

test('REQ-GRAPH-006: an inferred edge is left out of an answer', () => {
  const root = ready({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n" });
  const g = stored(root);
  const node = g.nodes.find((n) => n.path === 'a.mjs');
  assert.equal(links(g, node, 'in', ['imports']).length, 1);
  g.edges.forEach((e) => { e.basis = 'inferred'; });
  assert.equal(links(g, node, 'in', ['imports']).length, 0);
});

test('REQ-GRAPH-009: an older extractor version is reported', () => {
  const root = ready({ 'a.mjs': '' });
  const g = stored(root);
  g.build.extractors[0].version = '0';
  const state = freshness(root, readSettings(root), JSON.stringify(g), g);
  assert.deepEqual([state.fresh, state.extractors], [false, ['fs']]);
});

test('the limits on tokens, records per file and the reach of an import hold', () => {
  assert.match(jsImports('a;'.repeat(300_000), 'a.js').error, /too many tokens/);
  assert.match(jsImports("require('x');".repeat(6000), 'a.js').error, /more than 5000 imports/);
  assert.equal(jsImports(`import {${'a,'.repeat(1500)}} from './x';`, 'a.js').imports[0].specifier, null, 'an import too long to follow is counted');
  assert.equal(built(project({ 'a.md': '# t\n'.repeat(6000) })).build.extractorErrors, 1);
});

test('the build hint cannot run anything when pasted', posix, () => {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hint-')));
  const root = path.join(parent, '$(touch ran)');
  fs.mkdirSync(root);
  const r = graph(root, 'status');
  assert.match(r.text, /--root '[^']*\$\(touch ran\)'/);
});

test('plain wordings of a saving are claims', () => {
  const root = project({ 'a.md': 'The graph halves token use.\n\nWith the graph it needs 40% of the tokens.\n\nThe graph takes a third of the tokens.\n\nThe graph answer is smaller in tokens.\n' });
  assert.equal(unbackedClaims(root, ['a.md']).length, 4);
});

test('names and headings that hold a secret by another wording are kept out', () => {
  const root = project({
    'passwords.txt': '', 'application-secrets.yml': '', 'my.secrets.json': '{}', 'config/prod-credentials.txt': '', 'secret/x.txt': '',
    'password-reset.mjs': '', 'docs/secrets.md': '# kept\n', 'a.md': '# password: Tr0ub4dor3x\n# Token: how to choose one\n# API key: abcd1234efgh\n',
  });
  const g = built(root);
  const names = g.nodes.map((n) => (n.kind === 'heading' ? n.name : n.path));
  for (const gone of ['passwords.txt', 'application-secrets.yml', 'my.secrets.json', 'config/prod-credentials.txt', 'secret']) assert.ok(!names.includes(gone), gone);
  for (const kept of ['password-reset.mjs', 'docs/secrets.md', 'Token: how to choose one', 'password: [redacted]', 'API key: [redacted]']) assert.ok(names.includes(kept), kept);
  assert.doesNotMatch(JSON.stringify(g), /Tr0ub4dor3x|abcd1234efgh/);
});

test('--json says that it does not follow --budget', () => {
  const root = project({ 'a.mjs': '', ...Object.fromEntries(Array.from({ length: 60 }, (_, n) => [`i${n}.mjs`, "import './a.mjs';\n"])) });
  const json = JSON.parse(graph(root, 'importers', 'a.mjs', '--live', '--json', '--budget', '50').text);
  assert.equal(json.results.length, 60);
  assert.ok(json.messages.some((m) => /--budget does not shorten --json/.test(m)));
});

test('a workspace package gives only the subpaths it exports, and a Java name is not matched by its first word', () => {
  const g = built(project({
    'package.json': '{"name":"r","workspaces":["packages/*"]}',
    'packages/a/package.json': '{"name":"a","exports":{".":"./i.js","./util":"./src/util.js"}}', 'packages/a/i.js': '', 'packages/a/util.js': '', 'packages/a/src/util.js': '', 'packages/a/hidden.js': '',
    'packages/b/package.json': '{"dependencies":{"a":"workspace:*"}}', 'packages/b/m.js': "require('a/util');\nrequire('a/hidden.js');\n",
    'misc/org.java': '', 'B.java': 'import org.acme.Tool;\n',
  }));
  assert.deepEqual(g.edges.filter((e) => e.kind === 'imports').map((e) => e.to), ['file:root/packages/a/src/util.js']);
  assert.deepEqual(g.build.unresolved.map((u) => u.reason), ['not-in-tree', 'workspace']);
});
