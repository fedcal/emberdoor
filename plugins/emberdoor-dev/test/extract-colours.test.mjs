/** The colours a repository already uses (REQ-CRAFT-022). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-palette', 'scripts', 'extract-colours.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-extract-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
function run(files, ...args) {
  const root = path.join(tmp, `r${n += 1}`);
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); }
  const json = path.join(tmp, `r${n}.json`);
  const r = spawnSync(process.execPath, [SCRIPT, root, '--json', json, ...args], { encoding: 'utf8' });
  const report = fs.existsSync(json) ? JSON.parse(fs.readFileSync(json, 'utf8')) : null;
  return { code: r.status, all: r.stdout + r.stderr, report, colour: (hex) => report.colours.find((c) => c.hex === hex) };
}

describe('each styling method', () => {
  test('CSS: every use with its line, the token that holds it and how often the token is used', () => {
    const r = run({ 'a.css': '/* #ff0000 in a comment */\n:root { --color-brand: #0B5FFF; }\n.a { color: var(--color-brand); background: #fff }\n.b { border: 1px solid var(--color-brand); fill: rgb(11 95 255) }\n' });
    assert.equal(r.code, 0, r.all);
    const c = r.colour('#0b5fff');
    assert.deepEqual(c.uses.map((u) => `${u.file}:${u.line}`), ['a.css:2', 'a.css:3', 'a.css:4', 'a.css:4']);
    assert.ok(c.roles.includes('text') && c.roles.includes('border') && c.roles.includes('action'), c.roles.join());
    assert.equal(r.colour('#ff0000'), undefined);
    assert.deepEqual(r.colour('#ffffff').roles, ['surface']);
  });
  test('SCSS: a variable, a line comment, a named colour', () => {
    const r = run({ 'a.scss': '$danger: #b3261e; // was #123456\n.x { color: $danger; border-color: rebeccapurple; }\n' });
    assert.equal(r.code, 0, r.all);
    assert.equal(r.colour('#b3261e').uses.length, 2);
    assert.ok(r.colour('#b3261e').roles.includes('state: error'));
    assert.ok(r.colour('#663399'));
    assert.equal(r.colour('#123456'), undefined);
  });
  test('a Tailwind theme: version 3 in JavaScript, version 4 in CSS', () => {
    const r = run({ 'tailwind.config.js': "module.exports = { theme: { colors: {\n  brand: { 500: '#0b5fff' },\n  ink: 'rgb(17, 17, 17)',\n} } };\n", 'app.css': '@theme {\n  --color-leaf: oklch(0.6 0.15 145);\n}\n' });
    assert.equal(r.code, 0, r.all);
    assert.equal(r.colour('#0b5fff').uses[0].line, 2);
    assert.ok(r.colour('#111111'));
    assert.equal(r.report.colours.length, 3);
  });
  test('a JavaScript theme object and styles written in a template', () => {
    const r = run({ 'theme.ts': "// '#999999'\nexport const theme = {\n  palette: { error: { main: '#d32f2f' } },\n};\nexport const Box = styled.div`\n  background: #fafafa;\n`;\nconst id = document.querySelector('#abcdefg');\n" });
    assert.equal(r.code, 0, r.all);
    assert.deepEqual(r.report.colours.map((c) => c.hex).sort(), ['#d32f2f', '#fafafa']);
    assert.ok(r.colour('#d32f2f').roles.includes('state: error'));
  });
  test('platform files: Android with its alpha first, an Apple colour set, Flutter', () => {
    const r = run({
      'res/values/colors.xml': '<resources>\n  <color name="primary">#FF0B5FFF</color>\n</resources>\n',
      'Assets.xcassets/Brand.colorset/Contents.json': JSON.stringify({ colors: [{ idiom: 'universal', color: { 'color-space': 'srgb', components: { red: '0x0B', green: '0x5F', blue: '1.000', alpha: '1.000' } } }] }),
      'lib/theme.dart': 'const brand = Color(0xFF0B5FFF);\n',
    });
    assert.equal(r.code, 0, r.all);
    assert.equal(r.report.colours.length, 1);
    assert.equal(r.colour('#0b5fff').uses.length, 3);
  });
  test('styles inside a component file', () => {
    const r = run({ 'A.vue': '<template><p style="color:#111111">x</p></template>\n<style scoped>\n.a { background: #eeeeee; }\n</style>\n', 'B.svelte': '<p>x</p>\n<style>p { color: #111111 }</style>\n' });
    assert.equal(r.code, 0, r.all);
    assert.equal(r.colour('#111111').uses.length, 2);
    assert.equal(r.colour('#eeeeee').uses[0].line, 3);
  });
});

describe('near duplicates', () => {
  test('colours closer than 0.02 are one group, under the most used; others are not', () => {
    const r = run({ 'a.css': '.a{color:#3b6fd4}.b{color:#3b6fd4}.c{color:#3c6fd5}.d{color:#b3261e}' });
    assert.deepEqual(r.report.groups.map((g) => g.map((c) => c)), [['#3b6fd4', '#3c6fd5']]);
    assert.match(r.all, /SAME INTENT\?.*#3b6fd4.*#3c6fd5/);
  });
});

describe('what it cannot read is named, with exit 2', () => {
  for (const [what, files, said] of [
    ['Stylus', { 'a.styl': 'body\n  color #fff\n', 'b.css': 'a{color:#111}' }, /NOT READ.*Stylus.*a\.styl/],
    ['a computed colour', { 'a.scss': '.a { color: darken($x, 10%); }\n.b{color:#111}' }, /NOT READ.*computed.*a\.scss:1/],
    ['classes of the default Tailwind palette', { 'a.tsx': 'export const A = () => <p className="bg-red-500 text-white">x</p>;\n', 'b.css': 'a{color:#111}' }, /NOT READ.*Tailwind.*bg-red-500.*a\.tsx:1/],
    ['SwiftUI colours', { 'A.swift': 'let c = Color(red: 0.1, green: 0.2, blue: 0.3)\n', 'b.css': 'a{color:#111}' }, /NOT READ.*Swift.*A\.swift/],
    ['a wide colour space', { 'a.css': 'a{color:color(display-p3 1 0 0)}' }, /NOT READ.*a\.css:1/],
  ]) test(what, () => { const r = run(files); assert.equal(r.code, 2, r.all); assert.match(r.all, said); });
  test('a folder with no style at all', () => { const r = run({ 'a.md': 'x' }); assert.equal(r.code, 2); assert.match(r.all, /no colour/i); });
  test('a Tailwind class whose colour the theme defines is counted there', () => {
    const r = run({ 'app.css': '@theme { --color-red-500: #ee2222; }', 'a.html': '<p class="bg-red-500">x</p>' });
    assert.equal(r.code, 0, r.all);
    assert.equal(r.colour('#ee2222').uses.length, 2);
  });
});
test('vendored files are left out and counted', () => {
  const r = run({ 'node_modules/x/a.css': 'a{color:#123456}', 'a.css': 'a{color:#111111}' });
  assert.equal(r.code, 0);
  assert.equal(r.report.colours.length, 1);
  assert.match(r.all, /Left out: 1 vendored/);
});

describe('colours that were passed over in silence', () => {
  const hexes = (files) => { const r = run(files); return { ...r, list: r.report.colours.map((c) => c.hex).sort() }; };
  test('a colour by its name in a JavaScript theme, a border and an attribute', () => {
    const r = hexes({ 'theme.ts': "export const theme = { palette: { primary: 'rebeccapurple' }, border: '1px solid #cccccc' };\n", 'A.tsx': 'export const A = () => <path fill="tomato" style={{ background: "linear-gradient(#000, gold)" }} />;\n' });
    assert.deepEqual(r.list, ['#000000', '#663399', '#cccccc', '#ff6347', '#ffd700']);
    assert.equal(r.code, 0, r.all);
  });
  test('a word that is also a colour, where nothing says so, is not counted and is said', () => {
    const r = hexes({ 'a.js': "const c = { color: '#111111' };\nconst team = { name: 'red' };\n" });
    assert.deepEqual(r.list, ['#111111']);
    assert.equal(r.code, 2);
    assert.match(r.all, /NOT READ {2}word that is also a colour name: name: red at a\.js:2/);
  });
  test('SVG files, and SVG and old attributes inside a page', () => {
    const r = hexes({ 'logo.svg': '<svg><style>.a{fill:#0b5fff}</style><path class="a"/><path fill="red" stroke="none"/><stop stop-color="rgb(1,2,3)"/></svg>\n', 'a.html': '<meta name="theme-color" content="#abcdef">\n<svg><path fill="#123456"/></svg>\n<script>const c = { color: "#654321" };</script>\n' });
    assert.deepEqual(r.list, ['#010203', '#0b5fff', '#123456', '#654321', '#abcdef', '#ff0000']);
    assert.equal(r.code, 0, r.all);
  });
  test('templates of a server: the page, its styles and the code in it', () => {
    const r = hexes({ 'page.php': "<?php $brand = '#112233'; ?>\n<p style=\"color: #445566\" class=\"bg-[#778899]\">x</p>\n<style>.a { color: teal }</style>\n", 'mail.twig': "{% set ink = '#0a0b0c' %}\n<td bgcolor=\"#0d0e0f\">x</td>\n" });
    assert.deepEqual(r.list, ['#008080', '#0a0b0c', '#0d0e0f', '#112233', '#445566', '#778899']);
    assert.equal(r.code, 0, r.all);
  });
  test('every kind of file with no reader is named, also one nobody thought of, whether a colour was seen in it or not', () => {
    const base = { 'a.css': 'a { color: #111 }\n' };
    const files = { 'B.java': 'c = Color.RED;\n', 'b.go': 'c := color.RGBA{255, 0, 0, 255}\n', 'B.cs': 'var c = Color.FromArgb(255, 0, 0);\n', 'b.rs': 'let c = Color::Rgb(255, 0, 0);\n', 'b.sh': "INK='#ff0000'\n", 'b.tex': '\\definecolor{x}{HTML}{FF0000}\n', 'b.gradle': 'x = 1\n', 'b.plist': '<plist/>\n', 'b.resx': '<root/>\n', 'b.py': 'x = 1\n', 'b.kt': 'val c = Color.Red\n', 'b.newlang': 'colour is red\n', Makefile: 'all:\n' };
    for (const [f, text] of Object.entries(files)) {
      const r = run({ ...base, [f]: text });
      assert.equal(r.code, 2, `${f}: ${r.all}`);
      assert.match(r.all, new RegExp(`NOT READ .*${f.replace('.', '\\.')}`), f);
    }
    assert.match(run({ ...base, 'a.py': 'x = 1\n', 'z.py': "INK = '#ff8800'\n" }).all, /NOT READ {2}Python: z\.py \(a colour was seen in it\), a\.py/);
    assert.equal(run({ ...base, 'b.py': 'x = 1\n' }, '--exclude', '*.py').code, 0, 'left out on purpose');
  });
  test('a web manifest and an XHTML page are read', () => {
    const r = run({ 'm.webmanifest': '{ "theme_color": "#112233" }\n', 'a.xhtml': '<p style="color:#445566">x</p>\n' });
    assert.equal(r.code, 0, r.all);
    for (const c of ['#112233', '#445566']) assert.ok(r.all.includes(c), r.all);
  });
  test('documents, pictures and fonts are counted, and do not change the exit code', () => {
    const r = run({ 'a.css': 'a { color: #111 }\n', 'README.md': 'x\n', 'a.png': 'x', 'a.woff2': 'x', LICENSE: 'x\n', '.gitignore': 'x\n', '.env.prod': 'KEY=#ff0000\n' });
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /Not opened, because such a file styles nothing: .*1 \.png/);
    assert.match(r.all, /1 environment files/);
  });
  test('any JSON is read for whole colours, and the number of an issue is not one', () => {
    const r = hexes({ 'chart.json': '{"series":["#ff00aa","#1234"],"issue":"#123"}\n' });
    assert.deepEqual(r.list, ['#ff00aa']);
    assert.equal(r.code, 0, r.all);
  });
  test('a number that may be a colour is said', () => { const r = run({ 'a.js': "const m = { color: 0xff0000, ink: '#111111' };\n" }); assert.equal(r.code, 2); assert.match(r.all, /NOT READ {2}colour written as a number: color: 0xff0000/); });
  test('a long Dart file is read in no time, and the name of its colour is kept', () => {
    const started = Date.now();
    const r = run({ 'a.dart': `${'final wordWithoutAnyColourInIt = compute(anotherLongWord);\n'.repeat(12000)}static const Color brand = const Color(0xFF0B5FFF);\n` });
    assert.equal(r.colour('#0b5fff').uses[0].name, 'brand', r.all);
    assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
  });
});
