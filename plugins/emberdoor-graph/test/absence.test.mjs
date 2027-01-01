/**
 * The graph never claims an absence. An empty answer says what it is: no import found in what was read. The exit
 * code is 2 only when a place that could concern this very file was not read or not followed, and it is named.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graph, project } from './helpers.mjs';

const live = (files, ...args) => graph(project(files), ...args, '--live');
/** Every file an import of `from` is followed to, certain or possible: which of the two is in possible.test.mjs. */
const importsOf = (files, from) => graph(project(files), 'imports', from, '--live').lines.map((l) => /^\S+:\d+ {2}imports {2}(\S+) {2}\[(?:matched|possible)/.exec(l)?.[1]).filter((f) => f && f !== 'util' && !f.startsWith('node:')).sort();

const FOLLOWED = {
  'a file with no ending and a node line': [{ 'app.js': '', 'bin/www': "#!/usr/bin/env node\nvar app = require('../app');\n" }, 'bin/www', ['app.js']],
  'a file with no ending and a python line': [{ 'a.py': '', 'run': '#!/usr/bin/env python3\nimport a\n' }, 'run', ['a.py']],
  '$lib of SvelteKit': [{ 'svelte.config.js': '', 'src/lib/a.js': '', 'src/routes/p.js': "import a from '$lib/a';\n" }, 'src/routes/p.js', ['src/lib/a.js']],
  'baseUrl, before a Node module of the same first word': [{ 'tsconfig.json': '{ // a comment\n "compilerOptions": { "baseUrl": "src", }, }', 'src/constants/routes.ts': '', 'src/util/x.ts': '', 'src/m.ts': "import 'constants/routes';\nimport 'util/x';\nimport 'util';\n" }, 'src/m.ts', ['src/constants/routes.ts', 'src/util/x.ts']],
  'paths of an extended tsconfig': [{ 'tsconfig.base.json': '{"compilerOptions":{"baseUrl":".","paths":{"@app/*":["libs/*/index.ts"],"~x":["src/x.ts"]}}}', 'app/tsconfig.json': '{"extends":"../tsconfig.base.json"}', 'libs/a/index.ts': '', 'src/x.ts': '', 'app/m.ts': "import '@app/a';\nimport '~x';\n" }, 'app/m.ts', ['libs/a/index.ts', 'src/x.ts']],
  'a Python package of the same monorepo': [{ 'packages/foo/pyproject.toml': '', 'packages/foo/foo/__init__.py': '', 'packages/foo/foo/x.py': '', 'packages/bar/pyproject.toml': '', 'packages/bar/bar/__init__.py': '', 'packages/bar/bar/m.py': 'import foo.x\n' }, 'packages/bar/bar/m.py', ['packages/foo/foo/__init__.py', 'packages/foo/foo/x.py']],
  'createRequire, called at once and through a name': [{ 'a.cjs': '', 'b.cjs': '', 'm.mjs': "import { createRequire } from 'node:module';\ncreateRequire(import.meta.url)('./a.cjs');\nconst load = createRequire(import.meta.url);\nload('./b.cjs');\n" }, 'm.mjs', ['a.cjs', 'b.cjs']],
  'require under another name, and called with ?.': [{ 'a.js': '', 'b.js': '', 'm.js': "const r = require;\nr('./a.js');\nrequire?.('./b.js');\n" }, 'm.js', ['a.js', 'b.js']],
  'a package of the tree under another name': [{ 'package.json': '{"dependencies":{"foo":"file:./libs/bar","y":"workspace:@o/x@*"}}', 'libs/bar/package.json': '{"name":"bar","main":"a.js"}', 'libs/bar/a.js': '', 'p/x/package.json': '{"name":"@o/x","main":"b.js"}', 'p/x/b.js': '', 'm.js': "require('foo');\nrequire('y');\n" }, 'm.js', ['libs/bar/a.js', 'p/x/b.js']],
  'a mocked module with a type': [{ 'a.ts': '', 'm.ts': "jest.requireActual<typeof import('./a')>('./a');\n" }, 'm.ts', ['a.ts']],
};
for (const [name, [files, from, to]] of Object.entries(FOLLOWED)) test(`read: ${name}`, () => assert.deepEqual(importsOf(files, from), to));

const NAMED = {
  'require.context': ['m/a.js', { 'x.js': "require.context('./m');\n" }, 'x.js:1'],
  'an AMD list': ['a.js', { 'x.js': "define(['./a'], function (a) {});\n" }, 'x.js:1'],
  'new URL': ['a.js', { 'x.js': "\nnew Worker(new URL('./a.js', import.meta.url));\n" }, 'x.js:2'],
  importScripts: ['a.js', { 'x.js': "importScripts('./a.js');\n" }, 'x.js:1'],
  'a reference comment': ['a.ts', { 'x.ts': '/// <reference path="./a.ts" />\n' }, 'x.ts:1'],
  'a loader prefix': ['a.js', { 'x.js': "import a from 'raw-loader!./a.js';\n" }, 'x.js:1'],
  'a path joined by hand': ['scripts/check.mjs', { 'x.mjs': "run(join(ROOT, 'scripts', 'check.mjs'));\n" }, 'x.mjs:1'],
  'an alias nobody mapped': ['src/ui/card.js', { 'x.js': "import '%ui/card';\n" }, 'x.js:1'],
  'a computed name in the same folder': ['locale/it.js', { 'x.js': 'import(`./locale/${lang}.js`);\n' }, 'x.js:1'],
  'a computed name joined with +': ['locale/it.js', { 'x.js': "require('./locale/' + lang);\n" }, 'x.js:1'],
  'a computed name with the name in it': ['lib/a.js', { 'x.js': "const b = 'a';\nrequire(path.join(__dirname, 'lib', 'a'));\n" }, 'x.js:2'],
  'a component file': ['a.js', { 'c.vue': "<script>import './a'</script>\n" }, 'c.vue:1'],
  'a notebook': ['a.py', { 'n.ipynb': '{"cells":[{"source":["import a\\n"]}]}\n' }, 'n.ipynb:1'],
  importlib: ['a.py', { 'x.py': "import importlib\nimportlib.import_module('a')\n" }, 'x.py:2'],
  'a Python folder on a configured path': ['lib/a.py', { 'tests/x.py': 'import a\n' }, 'tests/x.py:1'],
  'a Java class used from its own package': ['x/A.java', { 'x/B.java': 'package x;\nclass B { A a; }\n' }, 'x/B.java:2'],
  'a Java class in a file of another name': ['x/Shapes.java', { 'y/M.java': 'import x.Circle;\n' }, 'y/M.java:1'],
  'a Java class by its full name': ['x/A.java', { 'y/M.java': 'class M { x.A a; }\n' }, 'y/M.java:1'],
  'a source that cannot be followed': ['a.mjs', { 'x.mjs': "import './a.mjs';\nconst s = \"never closed;\n" }, 'x.mjs:1'],
};
for (const [name, [target, more, place]] of Object.entries(NAMED)) {
  test(`named, not followed: ${name}`, () => {
    for (const command of ['importers', 'impact']) {
      const r = live({ [target]: '', ...more }, command, target);
      assert.equal(r.code, 2, `${command}: ${r.text}`);
      assert.match(r.lines[0], /^could not measure: no (?:import|use) of .* was found, and 1 place\(s\) that may hold one/);
      assert.ok(r.lines[1].trim().startsWith(`${place}  `), r.text);
      assert.match(r.text, /^next: search the text: grep -rnF /m);
    }
  });
}

test('a gap that cannot concern the file asked about leaves exit 0, and the answer is not an absence', () => {
  const files = {
    'a.mjs': '', 'b.mjs': "import(x);\nimport 'left-pad';\nimport './lib/a.mjs';\nnew URL('./lib/a.mjs', import.meta.url);\n", 'lib/a.mjs': '', 'bad.mjs': '"never closed;\n', 'c.vue': "<script>import './other'</script>\n", 'notes.md': 'about a.mjs and `a.mjs`\n',
  };
  for (const command of ['importers', 'impact', 'show', 'neighbours']) {
    const { 'notes.md': _, ...code } = files;
    const r = live(code, command, 'a.mjs');
    assert.equal(r.code, 0, r.text);
    assert.match(r.lines[0], /^no (?:import|use) of a\.mjs was found in what was read$/);
    assert.match(r.text, /computed names?, configuration or (?:a )?tools?.* cannot be excluded/);
    assert.match(r.text, /before you delete or move .*search the text: grep -rnF -e "a" "/);
    assert.doesNotMatch(r.text, /every ?thing was read|imports? it$|0 file\(s\)/m);
  }
});

test('files that were not opened are named when they could import the file, and no more than five places are', () => {
  const config = (graphSettings) => ({ '.emberdoor/config.json': JSON.stringify({ graph: graphSettings }) });
  const big = live({ 'a.mjs': '', 'big.mjs': `${'x'.repeat(300)}\n`, ...config({ maxFileBytes: 200 }) }, 'importers', 'a.mjs');
  assert.equal(big.code, 2);
  assert.match(big.lines[1], /^ {2}big\.mjs {2}.*oversize/);
  assert.equal(live({ 'a.mjs': '', 'big.py': `${'x'.repeat(300)}\n`, 'big.json': `"${'x'.repeat(300)}"`, ...config({ maxFileBytes: 200 }) }, 'importers', 'a.mjs').code, 0, 'another language');
  assert.match(live({ 'a.mjs': '', 'old/b.mjs': '', ...config({ exclude: ['old'] }) }, 'importers', 'a.mjs').lines[1], /^ {2}old {2}.*excluded/);
  const secret = live({ 'a.mjs': '', 'secrets/b.mjs': '' }, 'importers', 'a.mjs');
  assert.equal(secret.code, 2);
  assert.doesNotMatch(secret.text, /secrets/);
  const many = live({ 'a.mjs': '', ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`x${i}.mjs`, "new URL('./a.mjs', import.meta.url);\n"])) }, 'importers', 'a.mjs');
  assert.equal(many.lines.filter((l) => /^ {2}x\d\.mjs:1/.test(l)).length, 5);
  assert.match(many.text, /… 4 more/);
});

test('an index file answers to the name of its folder, and a file read elsewhere is not a gap', () => {
  assert.equal(live({ 'lib/index.js': '', 'x.js': "define(['./lib']);\n" }, 'importers', 'lib/index.js').code, 2);
  assert.equal(live({ 'one/util.js': '', 'two/util.js': '', 'two/m.js': "import './util.js';\n" }, 'importers', 'one/util.js').code, 0);
  assert.equal(live({ 'p/a.py': '', 'q/m.py': 'import os\nfrom . import b\n', 'q/b.py': '' }, 'importers', 'p/a.py').code, 0);
});

test('what a file of a language that is not read imports is could-not-measure', () => {
  assert.equal(live({ 'a.js': '', 'p.astro': "---\nimport './a.js';\n---\n" }, 'imports', 'p.astro').code, 2);
  const none = live({ 'a.mjs': '' }, 'imports', 'a.mjs');
  assert.deepEqual([none.code, none.lines[0]], [0, 'no import was found in a.mjs']);
});

test('the search command holds the name as one word of a shell', { skip: process.platform === 'win32' }, () => {
  const r = live({ '$(touch x).mjs': '' }, 'importers', '$(touch x).mjs');
  assert.match(r.text, /grep -rnF -e '\$\(touch x\)' "\//);
  assert.match(graph(project({ 'a.mjs': '' }, { git: true }), 'importers', 'a.mjs', '--live').text, /git -C "\/.*" grep --untracked -nF -e "a"$/m);
});
