// The site generators write Markdown tables, YAML and patterns from repository text. One shared
// module escapes a table cell (site/scripts/lib/table-cell.mjs); these tests hold it, and the two
// readers beside it, to the inputs a partial escape gets wrong. No site/node_modules needed.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCRIPTS = path.join(REPO, 'site', 'scripts');
const lib = (name) => import(pathToFileURL(path.join(SCRIPTS, 'lib', name)).href);
const b3 = await lib('b3.mjs');
const catalog = await lib('catalog.mjs');
const { cellText } = await lib('roadmap-site.mjs');
const { escapeRegExp } = await lib('gen-util.mjs');

/** Pipes that end a cell: GFM reads `\\` as one escaped character, so only an odd run protects a pipe. */
const dividers = (row) => [...row.matchAll(/(\\*)\|/g)].filter((m) => m[1].length % 2 === 0).length;
/** The characters a reader sees in a `<code>` element written with numeric references. */
const seen = (html) => html.replace(/^<code>|<\/code>$/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));

describe('a backslash before a pipe stays inside its table cell', () => {
  const PATTERN = 'a\\|b'; // a regular expression for the text "a|b"
  for (const [name, code] of [['b3', b3.code], ['catalog', catalog.code]]) {
    test(`${name}.code shows the pattern whole`, () => {
      assert.equal(dividers(code(PATTERN)), 0);
      assert.equal(seen(code(PATTERN)), PATTERN);
    });
  }
  for (const [name, cell] of [['catalog.cell', catalog.cell], ['cellText', cellText]]) {
    test(`${name} does not end the cell`, () => {
      assert.equal(dividers(cell('x\\|y')), 0);
      assert.equal(dividers(cell('x\\\\|y')), 0);
      assert.equal(cell('x|y'), 'x\\|y');
      assert.equal(cell('\\d and \\b'), '\\d and \\b', 'a backslash elsewhere is left alone');
    });
  }
  test('a cell escaped twice is escaped once', () => {
    assert.equal(catalog.cell(catalog.cell('x|y')), 'x\\|y');
    assert.equal(dividers(catalog.table(['h'], [[catalog.cell('x|y')]]).split('\n')[2]), 2);
  });
  test('an ordinary pattern keeps its backslashes and its code span', () => {
    assert.equal(b3.code('\\bA|B\\d'), '`\\bA\\|B\\d`');
  });
  test('code that holds a backtick gets a longer delimiter', () => {
    assert.equal(b3.code('run `x|y`'), '`` run `x\\|y` ``');
  });
  test('text used as a pattern matches only itself', () => {
    const text = 'a\\d.b*(c)[d]{2}|^$+?';
    assert.match(text, new RegExp(`^${escapeRegExp(text)}$`));
    assert.doesNotMatch('0x3x4', new RegExp(`^${escapeRegExp('0.3.4')}$`));
  });
  test('no generator escapes a pipe by hand', () => {
    const files = [SCRIPTS, path.join(SCRIPTS, 'lib')].flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.mjs')).map((f) => path.join(d, f)));
    const own = files.filter((f) => path.basename(f) !== 'table-cell.mjs' && fs.readFileSync(f, 'utf8').includes("replace(/\\|/g, '\\\\|')"));
    assert.deepEqual(own.map((f) => path.basename(f)), []);
  });
});

describe('check-meta decodes a character reference once', () => {
  const check = (description) => {
    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'check-meta-'));
    try {
      fs.mkdirSync(path.join(dist, 'en'));
      fs.writeFileSync(path.join(dist, 'en', 'index.html'), `<title>t</title><meta name="description" content="${description}">`);
      return spawnSync(process.execPath, [path.join(SCRIPTS, 'check-meta.mjs'), dist], { encoding: 'utf8' });
    } finally { fs.rmSync(dist, { recursive: true, force: true }); }
  };
  test('"&amp;lt;" is the four characters "&lt;", so 161 characters are refused', () => {
    const r = check(`${'x'.repeat(157)}&amp;lt;`);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /description is 161 characters/);
  });
  test('twin: 160 characters with single references pass', () => {
    const r = check(`${'x'.repeat(155)}&amp;&lt;&gt;&quot;&#39;`);
    assert.equal(r.status, 0, r.stderr);
  });
});

describe('page frontmatter is read in linear time', () => {
  const read = (text) => spawnSync(process.execPath, ['--input-type=module', '-e',
    `import { pageFacts } from ${JSON.stringify(pathToFileURL(path.join(SCRIPTS, 'lib', 'page-facts.mjs')).href)};
     process.stdout.write(JSON.stringify(pageFacts(${JSON.stringify(text)}, 'page.md')));`], { encoding: 'utf8', timeout: 20000 });
  test('a sidebar block of 60 blank indented lines without an order is answered', () => {
    const r = read(`---\ntitle: T\nsidebar:\n${`${' '.repeat(12)}\n`.repeat(60)}---\n`);
    assert.equal(r.status, 0, r.stderr || `stopped by ${r.signal}`);
    assert.equal(JSON.parse(r.stdout).order, 999);
  });
  test('twin: the order is found after other sidebar keys', () => {
    const r = read('---\ntitle: "A \\"b\\""\ndescription: \'d\'\nsidebar:\n  label: L\n  badge:\n    text: x\n  order: 12\nlast_reviewed: "2026-12-01"\n---\n');
    assert.deepEqual(JSON.parse(r.stdout), { title: 'A "b"', description: 'd', reviewed: '2026-12-01', order: 12 });
  });
});
