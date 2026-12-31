/**
 * An import is an edge, `[matched]`, only in the closed list of forms below, where the file is the only one the words
 * can mean. Every other form that finds a file is `possible`: shown with its place, counted, and never an edge.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { project, graph, stored } from './helpers.mjs';

const sure = (files, from) => {
  const root = project(files);
  assert.equal(graph(root, 'build').code, 0);
  return stored(root).edges.filter((e) => e.kind === 'imports' && e.evidence.path === from && e.to.startsWith('file:')).map((e) => e.to.slice('file:root/'.length)).sort();
};
const maybe = (files, from) => {
  const r = graph(project(files), 'imports', from, '--live');
  return r.lines.map((l) => /^\S+:\d+ {2}imports {2}(\S+) {2}\[possible: .+\]$/.exec(l)?.[1]).filter(Boolean).sort();
};
const TS = (o) => JSON.stringify({ compilerOptions: o });

const CERTAIN = {
  'a relative path with its ending': [{ 'a.js': '', 'm.js': "require('./a.js');\n" }, 'm.js', ['a.js']],
  'a relative path without an ending, when one file fits': [{ 'a.ts': '', 'b/index.ts': '', 'm.ts': "import './a';\nimport './b';\n" }, 'm.ts', ['a.ts', 'b/index.ts']],
  'paths of the one tsconfig, which extends nothing': [{ 'tsconfig.json': TS({ paths: { '@/*': ['./src/*'] } }), 'src/x.ts': '', 'm.ts': "import '@/x';\n" }, 'm.ts', ['src/x.ts']],
  'a workspace: package its own manifest declares': [{ 'a/package.json': '{"dependencies":{"@o/x":"workspace:*","y":"file:../y"}}', 'x/package.json': '{"name":"@o/x","main":"m.js"}', 'x/m.js': '', 'y/package.json': '{"main":"y.js"}', 'y/y.js': '', 'a/m.js': "require('@o/x');\nrequire('y');\n" }, 'a/m.js', ['x/m.js', 'y/y.js']],
  'a name in the imports of its own package.json': [{ 'package.json': '{"imports":{"#db":"./src/database.js"}}', 'src/database.js': '', 'm.js': "import '#db';\n" }, 'm.js', ['src/database.js']],
  'a Python package of the same source root': [{ 'app/__init__.py': '', 'app/x.py': '', 'app/in/__init__.py': '', 'app/in/m.py': 'import app.x\nfrom .. import x\n' }, 'app/in/m.py', ['app/__init__.py', 'app/x.py', 'app/x.py']],
  'a Python module beside the importer, at the top of the tree': [{ 'util.py': '', 'm.py': 'import util\n' }, 'm.py', ['util.py']],
  'a Python module in the root of a project, or in its src': [{ 'svc/pyproject.toml': '', 'svc/util.py': '', 'svc/m.py': 'import util\n', 'lib/setup.cfg': '', 'lib/src/pay.py': '', 'lib/src/n.py': 'import pay\n' }, 'svc/m.py', ['svc/util.py']],
  'a Python module in the src of a project': [{ 'lib/setup.cfg': '', 'lib/src/pay.py': '', 'lib/src/n.py': 'import pay\n' }, 'lib/src/n.py', ['lib/src/pay.py']],
  'a Python relative import, wherever the folder lies': [{ 'app/db/redis.py': '', 'app/db/x.py': 'from . import redis\n' }, 'app/db/x.py', ['app/db/redis.py']],
  'a Java class of the same source root, or of main asked from test': [{ 'src/main/java/p/A.java': 'package p;\n', 'src/main/java/q/B.java': 'package q;\nimport p.A;\n', 'src/test/java/q/T.java': 'package q;\nimport p.A;\n' }, 'src/test/java/q/T.java', ['src/main/java/p/A.java']],
};
for (const [name, [files, from, to]] of Object.entries(CERTAIN)) {
  test(`certain: ${name}`, () => { assert.deepEqual(sure(files, from), to); assert.deepEqual(maybe(files, from), []); });
}

const two = { 'src/x.ts': '', 'p/src/x.ts': '' };
const MAYBE = {
  'tsconfig: the parent has baseUrl, the child paths': [{ ...two, 'tsconfig.json': TS({ baseUrl: '.' }), 'p/tsconfig.json': JSON.stringify({ extends: '../tsconfig.json', compilerOptions: { paths: { '@/*': ['src/*'] } } }), 'p/m.ts': "import '@/x';\n" }, 'p/m.ts', ['p/src/x.ts', 'src/x.ts']],
  'tsconfig: the parent has both, the child its own baseUrl': [{ ...two, 'tsconfig.json': TS({ baseUrl: '.', paths: { '@/*': ['src/*'] } }), 'p/tsconfig.json': JSON.stringify({ extends: '../tsconfig.json', compilerOptions: { baseUrl: '.' } }), 'p/m.ts': "import '@/x';\n" }, 'p/m.ts', ['p/src/x.ts', 'src/x.ts']],
  'tsconfig: a list of parents': [{ 'a/x.ts': '', 'b/x.ts': '', 'tsconfig.json': '{"extends":["./tsconfig.a.json","./tsconfig.b.json"]}', 'tsconfig.a.json': TS({ paths: { '@/*': ['./a/*'] } }), 'tsconfig.b.json': TS({ paths: { '@/*': ['./b/*'] } }), 'm.ts': "import '@/x';\n" }, 'm.ts', ['a/x.ts', 'b/x.ts']],
  '$lib of SvelteKit': [{ 'svelte.config.js': '', 'src/lib/a.js': '', 'src/p.js': "import '$lib/a';\n" }, 'src/p.js', ['src/lib/a.js']],
  'a workspace package its manifest does not declare': [{ 'package.json': '{"workspaces":["p/*"]}', 'p/x/package.json': '{"name":"@o/x","main":"a.js"}', 'p/x/a.js': '', 'm.js': "require('@o/x');\n" }, 'm.js', ['p/x/a.js']],
  'a name that another manifest gives to a folder': [{ 'a/package.json': '{"dependencies":{"y":"file:../y"}}', 'y/package.json': '{"main":"y.js"}', 'y/y.js': '', 'm.js': "require('y');\n" }, 'm.js', ['y/y.js']],
  'a file beside another of the same name and another ending': [{ 'a.js': '', 'a.ts': '', 'm.ts': "import './a';\nimport './a.js';\n" }, 'm.ts', ['a.js', 'a.js', 'a.ts', 'a.ts']],
  'require under another name, which a parameter may hide': [{ 'a.js': '', 'm.js': "const r = require;\nfunction f(r) { r('./a.js'); }\n" }, 'm.js', ['a.js']],
  'a Python project somewhere else': [{ 'app/m.py': 'import requests\n', 'tests/fixtures/proj/setup.py': '', 'tests/fixtures/proj/requests/__init__.py': '' }, 'app/m.py', ['tests/fixtures/proj/requests/__init__.py']],
  'a Python module in a folder above': [{ 'src/shop/__init__.py': '', 'tests/t.py': 'import shop\n' }, 'tests/t.py', ['src/shop/__init__.py']],
  'a Python name the interpreter loads before any file': [{ 'time.py': '', 'm.py': 'import time\n' }, 'm.py', ['time.py']],
  'logging.py beside the importer, in a folder that is no root': [{ 'app/core/logging.py': '', 'app/core/config.py': 'import logging\n', 'main.py': 'import app.core.config\n' }, 'app/core/config.py', ['app/core/logging.py']],
  'email.py beside the importer, in a folder that is no root': [{ 'app/services/email.py': '', 'app/services/mailer.py': 'from email import message\n' }, 'app/services/mailer.py', ['app/services/email.py']],
  'redis.py beside the importer, in a folder that is no root': [{ 'app/db/redis.py': '', 'app/db/x.py': 'import redis\n' }, 'app/db/x.py', ['app/db/redis.py']],
  'a Python name of the standard library, also at the top of the tree': [{ 'pyproject.toml': '', 'logging.py': '', 'm.py': 'import logging\n' }, 'm.py', ['logging.py']],
  'a Python name an earlier standard library had': [{ 'distutils/__init__.py': '', 'm.py': 'import distutils\n' }, 'm.py', ['distutils/__init__.py']],
  'a Python folder without __init__.py, which an installed package comes before': [{ 'redis/client.py': '', 'm.py': 'from redis import client\n' }, 'm.py', ['redis/client.py']],
  'a component with a file for one platform': [{ 'Button.tsx': '', 'Button.ios.tsx': '', 'm.tsx': "import './Button';\n" }, 'm.tsx', ['Button.ios.tsx', 'Button.tsx']],
  'a component with files for platforms only': [{ 'ui/Card.android.js': '', 'm.js': "import './ui/Card';\n" }, 'm.js', ['ui/Card.android.js']],
  'a Java class of another source root': [{ 'one/p/A.java': 'package p;\n', 'two/q/B.java': 'package q;\nimport p.A;\n' }, 'two/q/B.java', ['one/p/A.java']],
};
for (const [name, [files, from, to]] of Object.entries(MAYBE)) {
  test(`possible, never certain: ${name}`, () => {
    assert.deepEqual(sure(files, from), []);
    assert.deepEqual(maybe(files, from), to);
    for (const command of ['importers', 'impact', 'show']) {
      const r = graph(project(files), command, to[0], '--live');
      if (command !== 'show') assert.equal(r.code, 2, r.text);
      assert.match(r.text, new RegExp(`${from.replaceAll('.', '\\.')}:\\d+  .*possible`), r.text);
      assert.doesNotMatch(r.text, new RegExp(`${from.replaceAll('.', '\\.')}:\\d+  .*\\[matched\\]`), r.text);
    }
  });
}

test('a name one package gives to a folder is the installed package for another', () => {
  const files = {
    'a/package.json': '{"dependencies":{"lodash":"file:./vendor/lodash","react":"workspace:@o/x@*"}}', 'a/vendor/lodash/package.json': '{"name":"lodash","main":"l.js"}', 'a/vendor/lodash/l.js': '',
    'x/package.json': '{"name":"@o/x","main":"a.js"}', 'x/a.js': '',
    'b/package.json': '{"dependencies":{"react":"^19.0.0"}}', 'b/m.js': "require('react');\n", 'a/m.js': "require('lodash');\nrequire('react');\n",
  };
  assert.deepEqual(sure(files, 'b/m.js'), []);
  assert.deepEqual(maybe(files, 'b/m.js'), []);
  assert.deepEqual(sure(files, 'a/m.js'), ['a/vendor/lodash/l.js', 'x/a.js']);
});

test('impact goes on through a possible link, and marks every line after it', () => {
  const r = graph(project({ 'src/x.py': '', 'sure.py': '', 'tests/t.py': 'import x\nfrom . import u\n', 'tests/u.py': '', 'tests/v.py': 'from . import t\n', 'src/w.py': 'from . import x\n' }), 'impact', 'src/x.py', '--live');
  assert.equal(r.code, 0);
  assert.match(r.lines[0], /^1 file\(s\) reached from src\/x\.py, and 2 possibly$/);
  assert.match(r.text, /^1 {2}src\/w\.py:1 {2}imports {2}src\/x\.py {2}\[matched\]$/m);
  assert.match(r.text, /^1 {2}tests\/t\.py:1 {2}imports {2}src\/x\.py {2}\[possible: .*\] test$/m);
  assert.match(r.text, /^2 {2}tests\/v\.py:1 {2}imports {2}tests\/t\.py {2}\[matched, after a possible link\] test$/m);
});

test('possible links stand beside the certain ones, in the text and apart in --json', () => {
  const root = project({ 'x/a.js': '', 'x/b.js': "require('./a.js');\n", 'm.js': "const r = require;\nr('./x/a.js');\n" });
  const r = graph(root, 'importers', 'x/a.js', '--live');
  assert.equal(r.code, 0);
  assert.match(r.lines[0], /^x\/b\.js:1 .*\[matched\]$/);
  assert.match(r.lines[1], /^m\.js:2 .*\[possible: .*\]$/);
  const json = JSON.parse(graph(root, 'importers', 'x/a.js', '--live', '--json').text);
  assert.equal(json.results.length, 1);
  assert.deepEqual(json.possible.map((p) => [p.path, p.line, p.to]), [['m.js', 2, 'x/a.js']]);
});

test('impact names the open places when only a document or a manifest names the file', () => {
  for (const more of [{ 'README.md': 'see `w.js`\n' }, { 'package.json': '{"main":"w.js"}' }]) {
    const root = project({ 'w.js': '', 'm.js': "new Worker(new URL('./w.js', import.meta.url));\n", ...more });
    const r = graph(root, 'impact', 'w.js', '--live');
    assert.equal(r.code, 2, r.text);
    assert.match(r.text, /^ {2}m\.js:1 {2}/m);
    assert.match(r.text, /^next: search the text: /m);
  }
});

test('a package.json script that names the file is a use, and other configuration that names it is a place', () => {
  const script = graph(project({ 'd/package.json': '{\n"scripts":{"x":"node --test run/a.mjs && true"}}', 'd/run/a.mjs': '' }), 'show', 'd/run/a.mjs', '--live');
  assert.match(script.text, /^d\/package\.json:2 {2}references/m);
  for (const [file, text] of [['Dockerfile', 'CMD ["node", "run/a.mjs"]\n'], ['Makefile', 'x:\n\tnode run/a.mjs\n'], ['jest.config.json', '{"setup":"<rootDir>/run/a.mjs"}\n']]) {
    const r = graph(project({ 'run/a.mjs': '', [file]: text }), 'impact', 'run/a.mjs', '--live');
    assert.equal(r.code, 2, `${file}: ${r.text}`);
    assert.match(r.text, new RegExp(`^  ${file}:\\d+  names it`, 'm'));
  }
  assert.equal(graph(project({ 'run/a.mjs': '', LICENSE: 'run/a.mjs\n', 'x.log': 'run/a.mjs\n' }), 'impact', 'run/a.mjs', '--live').code, 0);
});

const NAMED = {
  'a script, without the ending': ['tools/run.js', { 'package.json': '{"scripts":{"x":"node tools/run"}}' }],
  'a script that starts a file of its own folder': ['server.js', { 'package.json': '{"scripts":{"start":"node --watch server"}}' }],
  'jest <rootDir>, in a settings file and without the ending': ['test/setup.js', { 'jest.config.json': '{"setupFiles":["<rootDir>/test/setup"]}' }],
  'jest <rootDir>, in a source file': ['setup.js', { 'jest.config.js': "module.exports = { setupFiles: ['<rootDir>/setup.js'] };\n" }],
  'the entry point of a Python project': ['shop/cli.py', { 'pyproject.toml': '[project.scripts]\nshop = "shop.cli:main"\n' }],
  'a Python path in a string': ['shop/apps.py', { 'settings.py': "INSTALLED_APPS = ['shop.apps.ShopConfig']\n" }],
};
for (const [name, [file, by]] of Object.entries(NAMED)) {
  test(`a place that may hold a use: ${name}`, () => {
    const r = graph(project({ [file]: '', ...by }), 'impact', file, '--live');
    assert.equal(r.code, 2, r.text);
    assert.match(r.text, new RegExp(`^  ${Object.keys(by)[0].replaceAll('.', '\\.')}:\\d+  names it`, 'm'));
  });
}

test('a word that is only like the name of a file is no place', () => {
  const files = { 'run.js': '', 'shop/cli.py': '', 'package.json': '{"scripts":{"run":"eslint run"},"keywords":["cli"]}', 'x.toml': 'cli = "cli"\n', 'y.py': "print('cli')\n" };
  for (const f of ['run.js', 'shop/cli.py']) { const r = graph(project(files), 'impact', f, '--live'); assert.equal(r.code, 0, r.text); }
});

test('neighbours with only possible lines is could not measure, as importers is', () => {
  const r = graph(project({ 'app/db/redis.py': '', 'app/db/x.py': 'import redis\n' }), 'neighbours', 'app/db/redis.py', '--live', '--budget', '40');
  assert.equal(r.code, 2, r.text);
  assert.match(r.lines[0], /^could not measure: no certain edge of app\/db\/redis\.py was found, and 1 possible:$/);
  assert.match(r.text, /search the text: /);
});

test('the help says what [matched] means on each kind of line', () => {
  assert.match(graph(project({ 'a.js': '' }), 'help').text, /\[matched\] on an imports line[^]*on a references line/);
});

test('an import of the package a file belongs to is a place that may hold a use of it', () => {
  const pnpm = { 'pnpm-workspace.yaml': 'packages: ["p/*"]\n', 'p/o/package.json': '{"name":"@o/orders","main":"src/start.js"}', 'p/o/src/start.js': '', 'm.js': "require('@o/orders');\n" };
  assert.equal(graph(project(pnpm), 'importers', 'p/o/src/start.js', '--live').code, 2);
  const built = { 'package.json': '{"workspaces":["p/*"]}', 'p/o/package.json': '{"name":"@o/x","main":"dist/index.js"}', 'p/o/src/index.ts': '', 'q/z.ts': '', 'm.ts': "import '@o/x';\n" };
  const r = graph(project(built), 'importers', 'p/o/src/index.ts', '--live');
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /^ {2}m\.ts:1 {2}/m);
  assert.equal(graph(project(built), 'importers', 'q/z.ts', '--live').code, 0, 'another folder');
  const hash = { 'package.json': '{"imports":{"#db":{"node":"./src/database.js","default":"./src/other.js"}}}', 'src/database.js': '', 'src/other.js': '', 'm.js': "import '#db';\n" };
  assert.deepEqual(maybe(hash, 'm.js'), ['src/database.js', 'src/other.js']);
});

test('the advised search finds the name from any folder', { skip: process.platform === 'win32' }, () => {
  for (const git of [true, false]) {
    const root = project({ 'src/a.mjs': '', 'app/m.txt': 'load a here\n' }, { git });
    const { text } = graph(root, 'importers', 'src/a.mjs', '--live');
    const command = /search the text: (.*)$/m.exec(text)[1];
    assert.match(execFileSync('/bin/sh', ['-c', command], { cwd: path.join(root, 'src'), encoding: 'utf8' }), /app\/m\.txt:1:load a here/);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('no budget is small enough to drop an empty answer, its warning or its search', () => {
  for (const files of [{ 'a.mjs': '' }, { 'a.mjs': '', 'm.mjs': "new URL('./a.mjs', import.meta.url);\n" }]) {
    for (const command of ['importers', 'impact', 'show']) {
      const r = graph(project(files), command, 'a.mjs', '--live', '--budget', '5');
      assert.match(r.text, /^(?:could not measure: )?no (?:import|use) of a\.mjs was found/);
      assert.match(r.text, /search the text: grep -rnF -e "a" /);
    }
  }
});

test('a name followed to one file on a line is no doubt about another of the same name', () => {
  const r = graph(project({ 'tsconfig.json': TS({ paths: { '@/*': ['./two/*'] } }), 'one/x.ts': '', 'two/x.ts': '', 'm.ts': "import '@/x';\n" }), 'importers', 'one/x.ts', '--live');
  assert.equal(r.code, 0, r.text);
});
