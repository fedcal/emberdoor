import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { cost } from '../../emberdoor-core/test/growth.mjs';
import { project, graph, stored, write } from './helpers.mjs';
import { globMatch } from '../lib/glob.mjs';
import { RUN } from '../lib/extract.mjs';
import { javaIndex, resolveJava } from '../lib/resolve-langs.mjs';
import { CouldNotMeasure } from '../lib/scope.mjs';

const posix = { skip: process.platform === 'win32' ? 'needs links and names Windows refuses' : false };
const files = (g) => g.nodes.filter((n) => n.kind === 'file').map((n) => n.path);
const config = (cfg) => JSON.stringify({ graph: cfg });
const skips = (g) => Object.fromEntries(g.build.skipped.map((s) => [s.reason, s.count]));

test('REQ-GRAPH-005: ignored, sensitive, oversize and outside-root files are counted and never read', posix, () => {
  const outside = project({ 'secret.txt': 'MARKER_out' });
  const root = project({
    '.gitignore': 'dist/\n',
    '.env': 'K=MARKER_env\n',
    'dist/x.js': '// built\n',
    'big.js': 'x'.repeat(101),
    'exact.js': 'x'.repeat(100),
    '.emberdoor/config.json': config({ maxFileBytes: 100, exclude: ['.emberdoor/**'] }),
  }, { git: true });
  fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(root, 'out.txt'));
  const r = graph(root, 'build', '--show-skipped');
  assert.equal(r.code, 0, r.text);
  const g = stored(root);
  const { sensitive, oversize, 'outside-root': out } = skips(g);
  assert.deepEqual([sensitive, oversize, out], [1, 1, 1]);
  assert.match(graph(root, 'status').text, /left out: ignored by git 1,/);
  assert.ok(files(g).includes('exact.js'));
  assert.ok(!files(g).some((f) => f.startsWith('.emberdoor/')), 'an exclude pattern produces no node');
  assert.ok(!files(g).some((f) => ['.env', 'big.js', 'out.txt', 'dist/x.js'].includes(f)));
  assert.match(r.text, /skipped dist/);
  assert.doesNotMatch(r.text, /\.env|MARKER/);
});

test('links are never followed: a loop, a folder link and a dangling one', posix, () => {
  const outside = project({ 'deep/s.mjs': '' });
  const root = project({ 'a.mjs': '' });
  fs.symlinkSync(root, path.join(root, 'loop'));
  fs.symlinkSync(outside, path.join(root, 'away'));
  fs.symlinkSync(path.join(root, 'nope'), path.join(root, 'dangling'));
  assert.equal(graph(root, 'build').code, 0);
  const g = stored(root);
  assert.deepEqual(files(g), ['a.mjs']);
  assert.equal(skips(g)['outside-root'], 1);
  assert.equal(skips(g).symlink, 2);
});

test('a .emberdoor/graph that is a link out of the project is not written through, nor read', posix, () => {
  const outside = project({ 'keep.txt': 'x' }, { state: false });
  for (const link of ['.emberdoor', '.emberdoor/graph']) {
    const root = project({ 'a.mjs': '' }, { state: false });
    fs.mkdirSync(path.join(root, path.dirname(link)), { recursive: true });
    fs.symlinkSync(outside, path.join(root, link));
    for (const cmd of [['build'], ['status'], ['find', 'a']]) assert.equal(graph(root, ...cmd).code, 2, `${link} ${cmd}`);
  }
  assert.deepEqual(fs.readdirSync(outside), ['keep.txt']);
});

test('odd names: control characters, backslash, a leading ~ or drive letter, a leading dash', posix, () => {
  const root = project({ 'new\nline.mjs': '', 'back\\slash.mjs': '', '~tilde.mjs': '', 'C:drive.mjs': '', '-dash.mjs': '', 'uses.mjs': "import './-dash.mjs';\n" });
  assert.equal(graph(root, 'build').code, 0);
  const g = stored(root);
  assert.deepEqual(files(g), ['-dash.mjs', 'uses.mjs']);
  assert.equal(skips(g)['unusable-name'], 4);
  const r = graph(root, 'importers', '--', '-dash.mjs');
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /^uses\.mjs:1 /m);
});

test('a binary file is a node with nothing extracted; a pipe is not opened', posix, () => {
  const root = project({ 'img.js': Buffer.from("\0import './a.mjs'"), 'a.mjs': '' });
  execFileSync('mkfifo', [path.join(root, 'pipe.mjs')]);
  assert.equal(graph(root, 'build').code, 0);
  const g = stored(root);
  assert.equal(g.build.binary, 1);
  assert.equal(skips(g).special, 1);
  assert.equal(g.edges.filter((e) => e.kind === 'imports').length, 0);
});

test('a nested repository is left out', () => {
  const root = project({ 'a.mjs': '', 'sub/.git/HEAD': 'x', 'sub/b.mjs': '' });
  assert.equal(graph(root, 'build').code, 0);
  assert.equal(skips(stored(root))['nested-repository'], 1);
});

test('the git configuration of the checkout cannot make the build run a program', posix, () => {
  const proof = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'proof-')), 'ran');
  const root = project({ 'a.mjs': '', 'hook.sh': `#!/bin/sh\ntouch ${proof}\n` }, { git: true });
  fs.chmodSync(path.join(root, 'hook.sh'), 0o755);
  execFileSync('git', ['config', 'core.fsmonitor', path.join(root, 'hook.sh')], { cwd: root });
  assert.equal(graph(root, 'build').code, 0);
  assert.equal(graph(root, 'status').code, 0);
  assert.equal(fs.existsSync(proof), false);
});

test('git that cannot list the ignored files is could-not-measure, not a wider scan', () => {
  const root = project({ 'a.mjs': '', '.git': 'gitdir: /nowhere\n' });
  const r = graph(root, 'build');
  assert.equal(r.code, 2, r.text);
});

test('limits stop the build with no graph written, and a checkout cannot lift a ceiling', () => {
  for (const cfg of [{ maxFiles: 2 }, { deadlineSeconds: 1e-9 }, { exclude: 'x' }, { maxFiles: -1 }]) {
    const root = project({ 'a.mjs': '', 'b.mjs': '', 'c.mjs': '', '.emberdoor/config.json': config(cfg) });
    const r = graph(root, 'build');
    assert.equal(r.code, 2, `${JSON.stringify(cfg)} ${r.text}`);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor/graph/graph.json')), false);
  }
});

test('a pathological file or glob does not hang the build', () => {
  const root = project({
    'a.mjs': `${'import {'.repeat(20000)}\n${'/'.repeat(100000)}\n`,
    'b.md': `${'[a]('.repeat(200000)}\n${'#'.repeat(300000)}\n`,
    'c.yml': `${'a.'.repeat(300000)}\n`,
    'quotes.jsx': `'${"\\'".repeat(200000)}\n`,
    'slashes.mjs': `${'([/['.repeat(100000)}\n`,
    'package.json': JSON.stringify({ name: 'p', exports: Object.fromEntries(Array.from({ length: 30000 }, (_, i) => [`./k${i}`, './x.js'])) }, null, 1),
    [`${'d/'.repeat(30)}${'a'.repeat(200)}.js`]: `"${'\\'.repeat(100001)}`,
    '.emberdoor/config.json': config({ exclude: [`${'**/*a*a*a*a*'.repeat(10)}b`] }),
  });
  const started = Date.now();
  assert.equal(graph(root, 'build').code, 0);
  assert.ok(Date.now() - started < 20000);
  assert.equal(globMatch('**/*.mjs', 'a/b/c.mjs'), true);
  assert.equal(globMatch('src/*.mjs', 'src/a/b.mjs'), false);
  assert.equal(globMatch('dist/', 'dist/a/b'), true);
});

test('a tree with nothing in scope writes no graph', () => {
  const root = project({ '.emberdoor/config.json': config({ exclude: ['**'] }), 'a.mjs': '' });
  assert.equal(graph(root, 'build').code, 2);
  assert.equal(fs.existsSync(path.join(root, '.emberdoor/graph/graph.json')), false);
});

test('a stored file that is not a graph is could-not-measure', () => {
  const root = project({ 'a.mjs': '' });
  for (const text of ['', 'null', '{"schema":"graph.v1"}', '{"schema":"graph.v1","build":{"digest":"x","extractors":[null],"unresolved":[]},"nodes":[null],"edges":[]}']) {
    write(root, '.emberdoor/graph/graph.json', text);
    assert.equal(graph(root, 'status').code, 2, text);
  }
});

test('nothing printed can move the cursor or reorder a line, even from a stored graph', posix, () => {
  const rlo = String.fromCodePoint(0x202e);
  const esc = String.fromCodePoint(0x1b);
  const root = project({ [`a${rlo}b.mjs`]: '', 'd.md': `# x${rlo}y${esc}[2J\n` });
  assert.equal(graph(root, 'build').code, 0);
  const g = stored(root);
  g.build.skipped.push({ reason: `${esc}]0;x`, count: 1 });
  write(root, '.emberdoor/graph/graph.json', JSON.stringify(g));
  const out = [['find', 'a'], ['find', 'x'], ['outline', 'd.md'], ['status'], ['show', `a${rlo}b.mjs`]].map((a) => graph(root, ...a).text).join('\n');
  assert.ok(!out.includes(rlo) && !out.includes(esc));
});

test('the time limit holds inside one file: small files made to be slow are read at once', () => {
  const ls = '\u2028';
  const deep = 'd/'.repeat(50);
  const slow = {
    'question marks': { 'a.mjs': '', 'm.mjs': `import "./a${'?'.repeat(80_000)}${ls}x";\n` },
    'a fence inside a fence': { 'm.md': `\`\`\`\n${'`'.repeat(80_000)}${ls}x\n` },
    'a fence': { 'm.md': `${'`'.repeat(80_000)}${ls}x\n` },
    'spaces after from': { 'm.py': `from${' '.repeat(15_000)}! import x\n` },
    'spaces in a block': { 'm.py': `if x:${' '.repeat(15_000)}${ls}import\n` },
    'dots after from': { 'm.py': `from ${'.'.repeat(15_000)}! import x\n` },
    'thousands of names in a deep folder': { [`${deep}m.py`]: `${`from a import ${Array.from({ length: 900 }, (_, i) => `n${i}`).join(', ')}\n`.repeat(5)}` },
    'Java imports that never end': { 'm.java': 'import a\n'.repeat(100_000) },
    'doubtful slashes': { 'm.js': `${"}/'/\n".repeat(100_000)}${"require('a');".repeat(4000)}\n` },
    'Java names of a thousand parts': { ...Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`x${i}/d.java`, ''])), 'M.java': `import d${'.d'.repeat(995)};\n`.repeat(110) },
    'long Java names under the limit': { ...Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`x${i}/d.java`, ''])), 'M.java': `import d${'.d'.repeat(400)};\n`.repeat(1200) },
    'a tsconfig': { 'tsconfig.json': `{"a":${'/*'.repeat(200_000)}`, 'jsconfig.json': `{${','.repeat(100_000)}${' '.repeat(100_000)}"${'\\'.repeat(100_001)}` },
    'a heading': { 'm.md': `# ${'# '.repeat(200_000)}${ls}x\n` },
    'a long link': { 'm.md': `[a](${'#'.repeat(400_000)}${ls}\n`, 'm.yml': `a: ${'a.'.repeat(400_000)}\n` },
  };
  for (const [name, files] of Object.entries(slow)) {
    const root = project(files);
    const started = performance.now();
    const { code } = graph(root, 'stats', '--live');
    assert.ok(performance.now() - started < 5000, `${name}: ${Math.round(performance.now() - started)} ms`);
    assert.equal(code, 0, name);
  }
});

test('a long Java name does not ask every file of one name again for each of its parts', (t) => {
  const asked = { name: `d${'.d'.repeat(400)}`, isStatic: false };
  const among = (count) => {
    const index = javaIndex(Array.from({ length: count }, (_, i) => `x${i}/d.java`));
    return cost(() => { for (let i = 0; i < 20; i += 1) assert.equal(resolveJava('M.java', asked, null, index).reason, 'not-in-tree'); });
  };
  const [few, many] = [among(10), among(1000)];
  t.diagnostic(`100 times the files: ${(many / few).toFixed(1)} times the work`);
  assert.ok(many < few * 10, `${many} ms against ${few} ms`);
});

test('an extractor asks for the time while it reads one file', () => {
  const over = () => { throw new CouldNotMeasure('stopped'); };
  for (const [id, text] of [['js-imports', 'a;'.repeat(9000)], ['python-imports', 'import a\n'.repeat(900)], ['java-imports', 'import a.B;\n'], ['markdown', 'x\n'.repeat(900)], ['yaml', 'a: b\n'.repeat(900)]]) {
    assert.throws(() => RUN[id](text, 'a.js', over), CouldNotMeasure, id);
  }
});

test('the search behind an empty answer is linear, and stops at the time limit', () => {
  const root = project({ 'a.mjs': '', 'b.vue': `${'a'.repeat(900_000)}\n`, 'c.vue': `${'a.b/'.repeat(200_000)}\n`, 'd.vue': `${"'x/a' ".repeat(100_000)}\n`.replaceAll("'x/a'", 'x_a a'), 'e.vue': `${'a.'.repeat(400_000)}\n` });
  const started = performance.now();
  assert.equal(graph(root, 'importers', 'a.mjs', '--live').code, 0);
  assert.ok(performance.now() - started < 5000, `${Math.round(performance.now() - started)} ms`);
});

test('one very long Python line, and a thousand names mapped by a tsconfig, take no more than their size', () => {
  const started = performance.now();
  graph(project({ 'a.py': '', 'b.py': `x = [${'\'a\', '.repeat(170_000)}]\n` }), 'importers', 'a.py', '--live');
  const paths = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`@p${i}/*`, [`./src${i}/*`]]));
  const m = Array.from({ length: 4900 }, (_, i) => `import '@p${i % 500}/f${i}';\n`).join('');
  graph(project({ 'tsconfig.json': JSON.stringify({ compilerOptions: { paths } }), ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`m${i}.ts`, m])) }), 'stats', '--live');
  assert.ok(performance.now() - started < 25_000, `${Math.round(performance.now() - started)} ms`);
});

test('the time limit is asked for at every Java import', () => {
  const root = project({ 'x/A.java': '', 'M.java': 'import x.A;\n'.repeat(50) });
  const { now } = performance;
  let asked = 0;
  performance.now = () => { asked += 1; return now.call(performance); };
  try { graph(root, 'stats', '--live'); } finally { performance.now = now; }
  assert.ok(asked > 100, `${asked}`);
});
