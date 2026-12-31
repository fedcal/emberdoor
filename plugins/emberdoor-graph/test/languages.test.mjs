/** Imports of Python and Java, on small projects laid out as those languages lay them out. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { project, graph, stored } from './helpers.mjs';
import { blank, javaImports, pythonImports } from '../lib/extract-langs.mjs';

const build = (files) => { const root = project(files); assert.equal(graph(root, 'build').code, 0); return { root, g: stored(root) }; };
const targets = (g, from) => g.edges.filter((e) => e.kind === 'imports' && e.from === `file:root/${from}`).map((e) => `${e.evidence.line} ${e.to.replace('file:root/', '')}`).sort();
const reasons = (g, path) => g.build.unresolved.filter((u) => u.path === path).map((u) => `${u.line} ${u.reason}`);

const PYTHON = {
  'pyproject.toml': '',
  'src/shop/__init__.py': '', 'src/shop/orders.py': 'from . import money\nfrom .money import (\n    Price,\n    round_up as up,\n)\nimport shop.stock as stock, os\n',
  'src/shop/money.py': 'class Price: pass\n', 'src/shop/stock.py': 'from ..shop import money\n',
  'tests/test_orders.py': '"""from shop import nothing"""\nfrom shop.orders import place  # from shop import stock\nimport requests\ntry: import shop.stock\nexcept ImportError: pass\nname = "import shop.money"\n',
};

test('Python: relative, absolute under src, several names and several lines', () => {
  const { g } = build(PYTHON);
  assert.deepEqual(targets(g, 'src/shop/orders.py'), ['1 src/shop/money.py', '2 src/shop/money.py', '6 src/shop/__init__.py', '6 src/shop/stock.py']);
  assert.deepEqual(targets(g, 'src/shop/stock.py'), ['1 src/shop/__init__.py', '1 src/shop/money.py']);
  // Whether src is on the module path of the tests, only a run says.
  assert.deepEqual(targets(g, 'tests/test_orders.py'), []);
  assert.deepEqual(reasons(g, 'tests/test_orders.py'), ['2 possible', '3 not-in-tree', '4 possible']);
  assert.deepEqual(reasons(g, 'src/shop/orders.py'), ['6 not-in-tree']);
});

test('Python: a module that two folders hold gets no edge and is counted', () => {
  const { root, g } = build({ 'util.py': '', 'app/util.py': '', 'app/main.py': 'import util\nfrom . import gone\n' });
  assert.deepEqual(targets(g, 'app/main.py'), []);
  assert.deepEqual(reasons(g, 'app/main.py'), ['1 possible', '2 missing']);
  assert.match(graph(root, 'importers', 'app/util.py').text, /1 possible/);
});

test('Python: an absolute import means the root, never a file inside a package', () => {
  const { g } = build({ 'types.py': '', 'app/__init__.py': '', 'app/types.py': '', 'app/main.py': 'import types\nfrom . import types\nimport only\n', 'app/only.py': '' });
  assert.deepEqual(targets(g, 'app/main.py'), ['2 app/types.py'], 'types is in the standard library');
  assert.deepEqual(reasons(g, 'app/main.py'), ['1 possible', '3 possible']);
});

test('Python: a lazy import (PEP 810, Python 3.15) is an import, and __main__ is not a file', () => {
  const { g } = build({ 'pkg/__init__.py': '', 'pkg/a.py': 'lazy import pkg.b\nlazy from . import c\nimport __main__\nfrom __main__ import x\ndef f(): import pkg.d\n', 'pkg/b.py': '', 'pkg/c.py': '', 'pkg/d.py': '', 'pkg/__main__.py': '' });
  assert.deepEqual(targets(g, 'pkg/a.py'), ['1 pkg/__init__.py', '1 pkg/b.py', '2 pkg/c.py', '5 pkg/__init__.py', '5 pkg/d.py']);
  assert.deepEqual(reasons(g, 'pkg/a.py'), []);
});

test('Python: a file that cannot be followed is an extractor error, not a file with no imports', () => {
  assert.match(pythonImports('x = """never closed\nimport a\n').error, /unterminated/);
  assert.match(pythonImports('f(\nimport a\n').error, /never ends/);
  assert.deepEqual(pythonImports('import a; import b\nfrom .c import *\n').python.map((i) => [i.level, i.module, i.names]), [[0, 'a', null], [0, 'b', null], [1, 'c', ['*']]]);
});

const J = 'src/main/java/com/acme';
const JAVA = {
  [`${J}/order/Order.java`]: 'package com.acme.order;\n\nimport com.acme.money.Price;\nimport static com.acme.money.Rounding.up;\nimport com.acme.money.*;\nimport java.util.List;\nimport org.springframework.stereotype.Service;\n// import com.acme.money.Tax;\n/*\nimport com.acme.money.Tax;\n*/\npublic class Order { String s = "import com.acme.money.Tax;"; }\n',
  [`${J}/money/Price.java`]: 'package com.acme.money;\npublic class Price { public static class Currency {} }\n',
  [`${J}/money/Rounding.java`]: '', [`${J}/money/Tax.java`]: '',
  'src/test/java/com/acme/order/OrderTest.java': 'package com.acme.order;\nimport com.acme.money.Price.Currency;\nclass OrderTest { Order order; }\n',
  'pom.xml': '<project/>\n',
};

test('Java: classes, static members, nested classes; wildcards and libraries are counted', () => {
  const { root, g } = build(JAVA);
  assert.deepEqual(targets(g, `${J}/order/Order.java`), [`3 ${J}/money/Price.java`, `4 ${J}/money/Rounding.java`]);
  assert.deepEqual(reasons(g, `${J}/order/Order.java`), ['5 wildcard', '7 not-in-tree']);
  assert.deepEqual(targets(g, 'src/test/java/com/acme/order/OrderTest.java'), [`2 ${J}/money/Price.java`]);
  const r = graph(root, 'importers', `${J}/order/Order.java`);
  assert.equal(r.code, 0);
  assert.match(r.text, /was found in what was read/);
  assert.match(r.text, /Java classes of one package use each other without an import/);
});

test('Java: a class that two modules hold gets no edge', () => {
  const { g } = build({ 'a/com/x/T.java': '', 'b/com/x/T.java': '', 'c/com/y/U.java': 'import com.x.T;\n' });
  assert.deepEqual(targets(g, 'c/com/y/U.java'), []);
  assert.deepEqual(reasons(g, 'c/com/y/U.java'), ['1 possible']);
});

test('text that only looks like code is blanked, with every line kept', () => {
  assert.equal(blank('a "x\\"y" b # c\n', { comment: '#' }).text, 'a        b    \n');
  assert.equal(javaImports('/* never closed').error, 'unterminated comment');
  assert.equal(blank('/* a\nb */c', { comment: '//', block: ['/*', '*/'] }).text.split('\n').length, 2);
});

test('a long hostile file is read in linear time', () => {
  const started = Date.now();
  pythonImports(`${'from '.repeat(180_000)}\n`);
  pythonImports(`${'if x '.repeat(180_000)}\n`);
  pythonImports('(\n'.repeat(400_000));
  javaImports(`${'import a.'.repeat(100_000)}\n`);
  javaImports(`${' '.repeat(900_000)}import\n`);
  javaImports(`import a${'.a'.repeat(400_000)}\n`);
  assert.ok(Date.now() - started < 10_000, `${Date.now() - started} ms`);
});

test('a language whose imports are not read is could-not-measure, never "nothing imports it"', () => {
  const { root } = build({ 'main.go': 'package main\n', 'a.mjs': '', 'ci.yml': 'run: go build main.go\n' });
  for (const command of ['importers', 'imports']) {
    const r = graph(root, command, 'main.go');
    assert.equal(r.code, 2, r.text);
    assert.match(r.text, /imports of \.go files are not read/);
  }
  const r = graph(root, 'impact', 'main.go');
  assert.equal(r.code, 2);
  assert.match(r.text, /^1 {2}ci\.yml:1 {2}references {2}main\.go/m);
  assert.match(graph(root, 'importers', 'a.mjs').text, /1 file\(s\) can import and are not read for imports \(1 \.go\)/);
});
