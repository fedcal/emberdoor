/**
 * An import that is missed must be counted, and an answer that says nothing depends on a file may only be given
 * when every file that could was read to its end.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graph, project, stored } from './helpers.mjs';

const live = (files, ...args) => graph(project(files), ...args, '--live');
/** Files the importer `from` has an edge to, and the reasons of what it could not follow. */
function read(files, from) {
  const root = project(files);
  assert.equal(graph(root, 'build').code, 0);
  const g = stored(root);
  return {
    to: g.edges.filter((e) => e.kind === 'imports' && e.evidence.path === from && e.to.startsWith('file:')).map((e) => e.to.slice('file:root/'.length)).sort(),
    reasons: g.build.unresolved.filter((u) => u.path === from).map((u) => u.reason).sort(),
    errors: g.build.errors.filter((e) => e.path === from).map((e) => e.reason),
  };
}

const FOLLOWED = {
  'a spread require': [{ 'a.cjs': '', 'm.cjs': "module.exports = {\n  ...require('./a.cjs'),\n};\n" }, 'm.cjs', ['a.cjs']],
  'a byte order mark before the first import': [{ 'a.ts': '', 'm.ts': "\uFEFFimport { x } from './a';\n" }, 'm.ts', ['a.ts']],
  'a byte order mark in Java': [{ 'x/A.java': '', 'y/B.java': '\uFEFFimport x.A;\n' }, 'y/B.java', ['x/A.java']],
  'a no-break space before an import': [{ 'a.mjs': '', 'm.mjs': "\u00a0import x from './a.mjs';\n" }, 'm.mjs', ['a.mjs']],
  'a regular expression with a quote after if (…)': [{ 'a.js': '', 'm.js': "if (x) /'/.test(y); const z = require('./a.js'); const q = 'k';\n" }, 'm.js', ['a.js']],
  'regular expressions with a backtick after if (…) and for await (…)': [{ 'a.mjs': '', 'm.mjs': "if (x) /`/.test(y);\nimport './a.mjs';\nfor await (const q of z) /`/.test(q);\n" }, 'm.mjs', ['a.mjs']],
  'a division after a call': [{ 'a.js': '', 'm.js': "const n = f(x) / 2; const z = require('./a.js'); const k = n / 3;\n" }, 'm.js', ['a.js']],
  'a comment that ends at a lone carriage return': [{ 'a.mjs': '', 'm.mjs': "// first\rimport './a.mjs';\r" }, 'm.mjs', ['a.mjs']],
  'module.require, require.resolve and a mocked module': [{ 'a.js': '', 'b.js': '', 'c.js': '', 'm.js': "module.require('./a.js');\nrequire.resolve('./b.js');\njest.mock('./c.js');\n" }, 'm.js', ['a.js', 'b.js', 'c.js']],
  'a folder whose package.json names its main file': [{ 'lib/package.json': '{"main":"src/main.js"}', 'lib/src/main.js': '', 'm.cjs': "require('./lib');\n" }, 'm.cjs', ['lib/src/main.js']],
  'Python with no space before the bracket': [{ 'a.py': '', 'm.py': 'from a import(b, c)\n' }, 'm.py', ['a.py']],
  'Python with an accent in the name': [{ 'citt\u00e0.py': '', 'm.py': 'import citt\u00e0\n' }, 'm.py', ['citt\u00e0.py']],
  'Python on the line of an async def': [{ 'a.py': '', 'm.py': 'async def f(): import a\n' }, 'm.py', ['a.py']],
  'Python on the line of an annotated def': [{ 'a.py': '', 'm.py': 'def f(x: int, y: str = "a:b") -> int: import a\n' }, 'm.py', ['a.py']],
  'Python on the line of a case': [{ 'a.py': '', 'm.py': 'match x:\n  case 1: import a\n' }, 'm.py', ['a.py']],
  'Python packages loaded on the way': [{ 'p/__init__.py': '', 'p/q/__init__.py': '', 'p/q/r.py': '', 'm.py': 'import p.q.r\n' }, 'm.py', ['p/__init__.py', 'p/q/__init__.py', 'p/q/r.py']],
  'the Python package a submodule is taken from': [{ 'p/__init__.py': '', 'p/r.py': '', 'm.py': 'from p import r\n' }, 'm.py', ['p/__init__.py', 'p/r.py']],
  'Java with an accent in the class name': [{ 'x/Citt\u00e0.java': '', 'y/B.java': 'import x.Citt\u00e0;\n' }, 'y/B.java', ['x/Citt\u00e0.java']],
  'Java over two lines': [{ 'x/A.java': '', 'y/B.java': 'import\n  x\n  .A;\n' }, 'y/B.java', ['x/A.java']],
};
for (const [name, [files, from, to]] of Object.entries(FOLLOWED)) test(`followed: ${name}`, () => assert.deepEqual(read(files, from).to, to));

const COUNTED = {
  'import.meta.glob': [{ 'p/a.js': '', 'm.js': "const m = import.meta.glob('./p/*.js');\n" }, 'm.js', ['computed']],
  'a specifier written with an escape': [{ 'a.mjs': '', 'm.mjs': "import './\\u0061.mjs';\n" }, 'm.mjs', ['computed']],
  'a Python statement that names imports and is not understood': [{ 'a.py': '', 'm.py': 'x = 1 import a\n' }, 'm.py', ['unread']],
  'a Java import that is not understood': [{ 'x/A.java': '', 'y/B.java': 'import x.%A;\n' }, 'y/B.java', ['unread']],
  'a name that is there with another ending': [{ 'Card.vue': '', 'm.js': "import './Card';\n" }, 'm.js', ['similar-name']],
  'a folder with no file to load': [{ 'lib/x.js': '', 'm.js': "require('./lib');\n" }, 'm.js', ['similar-name']],
  'a Python name found only inside a package': [{ 'app/__init__.py': '', 'app/logging.py': '', 'app/core/__init__.py': '', 'app/core/x.py': 'import logging\n' }, 'app/core/x.py', ['ambiguous']],
  'a library with the name of a file beside the importer in a package': [{ 'app/__init__.py': '', 'app/redis.py': '', 'app/x.py': 'import redis\n' }, 'app/x.py', ['ambiguous']],
  'an import a JSX text may have swallowed': [{ 'a.js': '', 'm.jsx': "export default () => <p>It`s</p>;\nconst z = () => import('./a.js');\nconst q = <p>`</p>;\n" }, 'm.jsx', ['unproven']],
};
for (const [name, [files, from, reasons]] of Object.entries(COUNTED)) {
  test(`counted and not followed: ${name}`, () => {
    const r = read(files, from);
    assert.deepEqual(r.to, []);
    assert.deepEqual(r.reasons, reasons);
  });
}

test('a slash that may divide or open a regular expression is said when it decides what is read', () => {
  const m = (text) => read({ 'a.js': '', 'm.js': text }, 'm.js');
  assert.deepEqual(m("const n = {}/'/.length; const z = require('./a.js'); const k = '/';\n"), { to: [], reasons: ['unproven'], errors: [] });
  assert.deepEqual(m("n++ /require('./a.js')/ 2;\n").reasons, ['unproven'], 'words inside what was taken for a regular expression');
  assert.deepEqual(m("{}\n/'/.test(y);\nrequire('./a.js');\n"), { to: ['a.js'], reasons: [], errors: [] }, 'the next line is read either way');
  assert.deepEqual(m("{}\n/`/.test(y);\nrequire('./a.js');\n").reasons, ['unproven'], 'a backtick may open a text of many lines');
});

test('"0 files reached" and "no file imports it" are said only when everything that could was read', () => {
  const nothing = { 'a.mjs': '', 'b.mjs': 'export const b = 1;\n' };
  for (const command of ['impact', 'importers']) {
    assert.equal(live(nothing, command, 'a.mjs').code, 0, `${command}: every file was read`);
    const gaps = {
      'computed import': { 'c.mjs': 'import(x);\n' },
      'unreadable file': { 'c.mjs': 'const s = "never closed;\n' },
      'component file': { 'c.vue': "<script>import './a.mjs'</script>\n" },
      'similar name': { 'c.mjs': "import './b/../A';\n" },
      'excluded folder': { 'old/c.mjs': "import '../a.mjs';\n", '.emberdoor/config.json': '{"graph":{"exclude":["old"]}}' },
      'large file': { 'c.mjs': `import './a.mjs';\n//${'x'.repeat(200)}\n`, '.emberdoor/config.json': '{"graph":{"maxFileBytes":150}}' },
    };
    for (const [gap, more] of Object.entries(gaps)) {
      const r = live({ ...nothing, ...more }, command, 'a.mjs');
      assert.equal(r.code, 2, `${command}, ${gap}: ${r.text}`);
      assert.match(r.lines[0], /^could not measure/, gap);
      assert.doesNotMatch(r.text, /0 file\(s\) reached|no file in the graph imports it/, gap);
      assert.match(r.text, /note: .*(not followed|not read|could not be read)/, gap);
    }
  }
});

test('a gap in one language does not take away an answer about another', () => {
  const files = { 'a.py': '', 'b.py': 'import os\n', 'x/A.java': 'package x;\nclass A {}\n', 'c.mjs': 'import(x);\n' };
  assert.equal(live(files, 'importers', 'a.py').code, 0);
  assert.equal(live(files, 'importers', 'c.mjs').code, 2);
});

test('what a file imports is could-not-measure when that file was not read to its end', () => {
  assert.equal(live({ 'a.mjs': 'const s = "never closed;\n' }, 'imports', 'a.mjs').code, 2);
  assert.equal(live({ 'a.mjs': 'import(x);\n' }, 'imports', 'a.mjs').code, 2);
  assert.equal(live({ 'a.mjs': '', 'b.mjs': 'import(x);\n' }, 'imports', 'a.mjs').code, 0, 'another file does not matter');
  const os = live({ 'a.py': 'import os\n' }, 'imports', 'a.py');
  assert.equal(os.code, 0);
  assert.match(os.text, /imports nothing that is in the tree\n.*line 1 not-in-tree/);
});

test('an empty chain and an empty list of edges follow the same rule', () => {
  const files = { 'a.mjs': '', 'b.mjs': '' };
  assert.equal(live(files, 'path', 'a.mjs', 'b.mjs').code, 1);
  assert.equal(live({ ...files, 'c.mjs': 'import(x);\n' }, 'path', 'a.mjs', 'b.mjs').code, 2);
  assert.equal(live({ ...files, 'c.mjs': 'import(x);\n' }, 'show', 'a.mjs').code, 2);
  assert.equal(live({ ...files, 'c.mjs': 'import(x);\n' }, 'neighbours', 'a.mjs').code, 2);
});
