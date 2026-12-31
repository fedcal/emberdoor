/** review-scope (REQ-GRAPH-016): what a reviewer of a commit range has to open, and what could not be told. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { project, graph, write } from './helpers.mjs';

const commit = (root, message) => { for (const a of [['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', message]]) execFileSync('git', ['-C', root, ...a]); };
const repo = (files, change) => { const root = project(files, { git: true }); commit(root, 'one'); change(root); commit(root, 'two'); return root; };
const TREE = { '.gitignore': '.emberdoor/graph\n', 'a.mjs': '', 'b.mjs': "import './a.mjs';\n", 'c.mjs': "import './b.mjs';\n", 'a.test.mjs': "import './a.mjs';\n", 'alone.mjs': '', 'docs/adr/0001-a.md': '# A\nabout `a.mjs`\n' };
const edit = (...names) => (root) => names.forEach((n) => fs.appendFileSync(path.join(root, n), '// edited\n'));
/** The rows under one title. */
const under = (r, title) => { const at = r.lines.findIndex((l) => l.startsWith(`${title} (`)); const rest = r.lines.slice(at + 1); const end = rest.findIndex((l) => !l.startsWith('  ')); return rest.slice(0, end === -1 ? undefined : end).map((l) => l.trim()); };

test('REQ-GRAPH-016: four lists: what changed, what depends on it directly, its tests, its records', () => {
  const r = graph(repo(TREE, edit('a.mjs')), 'review-scope', 'HEAD~1..HEAD', '--live');
  assert.equal(r.code, 0, r.text);
  assert.deepEqual(under(r, 'changed'), ['a.mjs']);
  assert.deepEqual(under(r, 'dependents'), ['b.mjs:1  imports  a.mjs  [matched]']);
  assert.deepEqual(under(r, 'tests'), ['a.test.mjs:1  imports  a.mjs  [matched]']);
  assert.deepEqual(under(r, 'records'), ['docs/adr/0001-a.md:2  constrains  a.mjs  [matched]  0001 A (status not read)']);
  assert.match(r.text, /a place to look, not proof/);
  assert.match(r.text, /the tree as it is now/);
});

test('REQ-GRAPH-016: a changed file nothing was found for has empty lists, exit 0, and the search to run', () => {
  const r = graph(repo(TREE, edit('alone.mjs')), 'review-scope', 'HEAD~1..HEAD', '--live');
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /^dependents \(0\): none found in what was read$/m);
  assert.match(r.text, /search the text: git -C /);
});

test('REQ-GRAPH-016: a place that may hold a use, a possible import and a deleted file are each said', () => {
  const r = graph(repo({ ...TREE, 'x.vue': "import './alone.mjs'\n" }, edit('alone.mjs')), 'review-scope', 'HEAD~1..HEAD', '--live');
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /x\.vue:1 {2}names it/);
  const gone = graph(repo(TREE, (root) => fs.rmSync(path.join(root, 'a.mjs'))), 'review-scope', 'HEAD~1..HEAD', '--live');
  assert.equal(gone.code, 1, gone.text);
  assert.deepEqual(under(gone, 'changed'), ['a.mjs  not in the graph (deleted, ignored or not read)']);
  assert.match(gone.text, /b\.mjs:1 {2}imports {2}a\.mjs {2}\[target missing\]/);
  const maybe = graph(repo({ ...TREE, 'y.ts': '', 'y.js': '', 'z.mjs': "import './y';\n" }, edit('y.ts')), 'review-scope', 'HEAD~1..HEAD', '--live');
  assert.equal(maybe.code, 2);
  assert.match(maybe.text, /z\.mjs:1 {2}imports {2}y\.ts {2}\[possible: /);
});

test('REQ-GRAPH-016: names are taken from git as they are, below the folder asked about', () => {
  const root = repo({ ...TREE, 'sub/è è.mjs': '', 'sub/u.mjs': "import './è è.mjs';\n" }, edit('sub/è è.mjs', 'a.mjs'));
  assert.match(graph(root, 'review-scope', 'HEAD~1..HEAD', '--live').text, /sub\/u\.mjs:1 {2}imports {2}sub\/è è\.mjs/);
  const sub = graph(path.join(root, 'sub'), 'review-scope', 'HEAD~1..HEAD', '--live');
  assert.deepEqual(under(sub, 'changed'), ['è è.mjs']);
  assert.match(sub.text, /only changes below this folder/);
});

test('REQ-GRAPH-016: a range that is an option, unknown or outside a repository is could not measure, and nothing is run or written', () => {
  const root = repo(TREE, edit('a.mjs'));
  for (const range of ['nowhere..HEAD', 'HEAD~1..HEAD;touch x', '$(touch x)']) {
    const r = graph(root, 'review-scope', range, '--live');
    assert.equal(r.code, 2, range);
    assert.match(r.text, /could not measure/);
  }
  assert.equal(graph(root, 'review-scope', '--live', '--', `--output=${path.join(root, 'x')}`).code, 2);
  assert.equal(fs.existsSync(path.join(root, 'x')), false);
  assert.equal(graph(project(TREE), 'review-scope', 'HEAD~1..HEAD', '--live').code, 2);
  const same = graph(root, 'review-scope', 'HEAD..HEAD', '--live');
  assert.deepEqual([same.code, same.lines[0]], [0, 'no changed file']);
  write(root, 'a.mjs', '// not committed\n');
  assert.equal(graph(root, 'review-scope', 'HEAD~1..HEAD').code, 2, 'a stored graph that is absent or stale gives no scope');
});

test('REQ-GRAPH-016: a short budget says how long each list is, shows the first rows of each and what it left out', () => {
  const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`use/dependent-number-${i}.mjs`, "import '../a.mjs';\n"]));
  const root = repo({ ...TREE, ...many, 'big.md': '' }, edit('a.mjs'));
  const r = graph(root, 'review-scope', 'HEAD~1..HEAD', '--live', '--budget', '400');
  assert.ok(Math.ceil(`${r.text}\n`.length / 4) <= 400, `${r.text.length}`);
  assert.equal(r.lines[0], 'changed 1, dependents 81, tests 1, records 1');
  assert.deepEqual(under(r, 'tests'), ['a.test.mjs:1  imports  a.mjs  [matched]']);
  assert.match(under(r, 'records').join(), /0001-a\.md:2 .*0001 A/);
  const shown = under(r, 'dependents');
  assert.ok(shown.length > 3);
  assert.equal(shown.at(-1), `… ${81 - (shown.length - 1)} of 81 not listed`);
  assert.match(r.text, /^not listed for the budget of 400 tokens: \d+ dependents; ask with a larger --budget$/m);
  assert.match(r.text, /a place to look, not proof/);
  const least = graph(root, 'review-scope', 'HEAD~1..HEAD', '--live', '--budget', '40');
  assert.equal(least.lines[0], 'changed 1, dependents 81, tests 1, records 1', 'the counts are never left out');
  const whole = graph(root, 'review-scope', 'HEAD~1..HEAD', '--live');
  assert.doesNotMatch(whole.text, /not listed (?:for|$)/m);
});

test('REQ-GRAPH-016: three dots start where the two branches parted', () => {
  const root = repo(TREE, edit('a.mjs'));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  git('checkout', '-q', '-b', 'side', 'HEAD~1');
  edit('alone.mjs')(root);
  commit(root, 'side');
  const changed = (range) => { const r = graph(root, 'review-scope', range, '--live'); assert.equal(r.code, 0, r.text); return under(r, 'changed').map((l) => l.trim().split(' ')[0]).sort(); };
  const [main] = git('for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n').filter((b) => b && b !== 'side');
  assert.deepEqual(changed(`${main}...side`), ['alone.mjs']);
  assert.deepEqual(changed(`${main}..side`), ['a.mjs', 'alone.mjs']);
});

test('REQ-GRAPH-016: a filter the repository names is not started', { skip: process.platform === 'win32' ? 'the filter is a shell script' : false }, (t) => {
  const root = repo({ ...TREE, '.gitattributes': '*.mjs filter=x\n' }, edit('a.mjs'));
  const outside = project({});
  const proof = path.join(outside, 'ran');
  write(outside, 'filter.sh', `#!/bin/sh\necho ran >> '${proof}'\ncat\n`);
  fs.chmodSync(path.join(outside, 'filter.sh'), 0o755);
  execFileSync('git', ['-C', root, 'config', 'filter.x.clean', path.join(outside, 'filter.sh')]);
  const stale = () => fs.utimesSync(path.join(root, 'b.mjs'), new Date(1e12), new Date(1e12));
  stale();
  execFileSync('git', ['-C', root, 'status']);
  if (!fs.existsSync(proof)) return t.skip('this git does not start it');
  fs.rmSync(proof);
  stale();
  assert.equal(graph(root, 'review-scope', 'HEAD~1..HEAD', '--live').code, 0);
  assert.equal(fs.existsSync(proof), false);
});
