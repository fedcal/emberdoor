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
  test('a file with no reader is always named, and changes the exit code when a colour is noticed in it or its kind draws', () => {
    const base = { 'a.css': 'a { color: #111 }\n' };
    const seen = { 'B.java': 'c = Color.RED;\n', 'b.go': 'c := color.RGBA{255, 0, 0, 255}\n', 'B.cs': 'var c = Color.FromArgb(255, 0, 0);\n', 'b.rs': 'let c = Color::Rgb(255, 0, 0);\n', 'b.sh': "INK='#ff0000'\n", 'b.tex': '\\definecolor{x}{HTML}{FF0000}\n', 'b.kt': 'val c = Color.Red\n', 'b.newlang': 'colour is red\n',
      'c.swift': 'x = UIColor.systemRed\n', 'd.swift': 'Text("a").foregroundStyle(.red)\n', 'e.m': 'c = [NSColor redColor];\n', 'f.kt': 'tint = Colors.red\n', 'g.py': 'ax.plot(x, color="red")\n', 'h.py': "INK = '#ff8800'\n", 'i.gradle': 'x = "#ff0000"\n', 'j.plist': '<key>TintColor</key><string>red</string>\n', 'k.resx': '<value>#ff0000</value>\n', 'l.dot': 'a [fillcolor=red]\n', 'm.kt': 'val c = 0xFFFF0000\n', Dockerfile: 'ENV THEME="#ff0000"\n',
      'Notice.java': 'c = Color.RED;\n', 'License.kt': 'val c = Color.Red\n', 'changelog.py': 'INK = "#ff0000"\n', 'authors.go': 'c := color.RGBA{1, 0, 0, 255}\n', 'readme.swift': 'x = UIColor.red\n', 'notice.sh': "INK='#ff0000'\n", 'theme.env.kt': 'val c = Color.Red\n' };
    const drawing = { 'a.styl': 'a\n  margin 0\n', 'a.pug': 'p x\n', 'a.haml': '%p x\n', 'a.slim': 'p x\n', 'a.mdx': '# x\n', 'a.xaml': '<Grid/>\n', 'a.qml': 'Item {}\n', 'a.storyboard': '<document/>\n', 'a.xib': '<document/>\n' };
    for (const [f, text] of Object.entries({ ...seen, ...drawing })) {
      const r = run({ ...base, [f]: text });
      assert.equal(r.code, 2, `${f}: ${r.all}`);
      assert.match(r.all, new RegExp(`NOT READ .*${f.replaceAll('.', '\\.')}`), f);
    }
    for (const [f, text] of Object.entries({ Dockerfile: 'FROM node:22\nRUN npm ci\n', '.github/workflows/ci.yml': 'on: push\njobs: {}\n', 'b.py': '# the color. Then x = 1\n', 'b.gradle': 'x = 1\n', 'LICENSE-MIT': 'x\n', 'Main.java': 'class Main {}\n' })) {
      const r = run({ ...base, [f]: text });
      assert.equal(r.code, 0, `${f}: ${r.all}`);
      assert.match(r.all, new RegExp(`No reader, and no colour noticed.*${f.replaceAll('.', '\\.')}`), f);
    }
    assert.match(run({ ...base, 'a.py': 'x = 1\n', 'z.py': "INK = '#ff8800'\n" }).all, /NOT READ {2}Python: z\.py \(a colour was seen in it\), a\.py/);
    assert.equal(run({ ...base, 'b.py': "x = '#ff8800'\n" }, '--exclude', '*.py').code, 0, 'left out on purpose');
  });
  test('a linked file or folder and a repository inside this one are named', () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-colour-out-'));
    try {
      fs.writeFileSync(path.join(outside, 'theme.css'), 'a{color:#abcdef}\n');
      const sub = fs.mkdtempSync(path.join(outside, 'repo-'));
      const git = (dir, ...a) => assert.equal(spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).status, 0);
      fs.writeFileSync(path.join(sub, 'a.css'), 'a { color: #111 }\n');
      git(sub, 'init', '-q');
      const go = () => { const r = spawnSync(process.execPath, [SCRIPT, sub], { encoding: 'utf8' }); return { code: r.status, all: r.stdout + r.stderr }; };
      assert.equal(go().code, 0);
      fs.symlinkSync('a.css', path.join(sub, 'same.css'));
      assert.equal(go().code, 0, 'a link to a file that is read is not a second one');
      fs.symlinkSync(path.join(outside, 'theme.css'), path.join(sub, 'linked.css'));
      assert.match(go().all, /NOT READ {2}link to a place that is not read: linked\.css/);
      assert.equal(go().code, 2);
      fs.rmSync(path.join(sub, 'linked.css'));
      const inner = path.join(sub, 'theme'); fs.mkdirSync(inner); fs.writeFileSync(path.join(inner, 'b.css'), 'a{color:#123456}\n');
      git(inner, 'init', '-q'); git(inner, 'add', '-A'); git(inner, 'commit', '-qm', 'x'); git(sub, 'add', 'theme');
      const r = go();
      assert.equal(r.code, 2, r.all);
      assert.match(r.all, /NOT READ {2}another repository inside this one: theme/);
    } finally { fs.rmSync(outside, { recursive: true, force: true }); }
  });
  test('a colour inside a longer string of a script is found, and the number of an issue is not one', () => {
    const r = run({ 'a.ts': "const GRAD = 'linear-gradient(90deg, #a10000, rgb(0, 161, 0))';\nel.setAttribute('style', 'color:#a20000');\nel.style.cssText = \"background: #a30000\";\nconst b = `1px solid #a40000`;\nconst msg = 'see #1234 and x/#a50000';\n" });
    for (const c of ['#a10000', '#00a100', '#a20000', '#a30000', '#a40000']) assert.equal([...r.all.matchAll(new RegExp(`^${c}  1 use`, 'gm'))].length, 1, `${c}: ${r.all}`);
    assert.doesNotMatch(r.all, /#a50000|#112233/);
  });
  test('a colour bound in a template is found, whatever the framework', () => {
    const files = {
      'a.component.html': `<p [ngStyle]="{ color: on ? '#a00001' : '#a00002' }" [style.color]="'#a00003'" [style]="'color: #a00004'" [attr.fill]="'#a00005'"></p>\n`,
      'b.component.ts': "@Component({ host: { '[style.color]': \"on ? '#b00001' : null\", style: 'background: #b00002' }, template: `<p style=\"color:#b00003\" [style.color]=\"'#b00004'\"></p>`, styles: `a{color:#b00005}` })\nclass X { @HostBinding('style.color') c = '#b00006'; }\n",
      'C.svelte': '<p style:color="#c00001" style:background-color={on ? "#c00002" : "#c00003"} style="color:#c00004"></p>\n',
      'D.astro': '---\nconst s = { color: "#d00001" };\n---\n<p style={{ color: "#d00002" }} style={s}></p>\n',
      'E.vue': `<template><rect :fill="'#e00001'" :style="[base, on ? { color: '#e00002' } : '', 'background: #e00003']" v-bind:style="{ color: '#e00004' }"/></template>\n`,
      'f.html': '<p :style="{ color: on ? \'red\' : \'#f00001\' }"></p>\n',
    };
    for (const [f, text] of Object.entries(files)) {
      const r = run({ [f]: text });
      for (const c of text.match(/#[0-9a-f]{6}/g)) assert.ok(r.all.includes(c), `${f} ${c}: ${r.all}`);
      assert.equal(r.code, 0, `${f}: ${r.all}`);
    }
    assert.match(run({ 'f.html': files['f.html'] }).all, /#ff0000/, 'a named one too');
    for (const text of ['<p style:color="hsl({h}, 50%, 50%)"></p>', '<p [style.color]="\'hsl(\' + h + \', 50%, 50%)\'"></p>', '<p style="color: {{ c }}"></p>']) {
      const r = run({ [/style:/.test(text) ? 'A.svelte' : 'a.html']: text, 'b.css': 'a{color:#111}' });
      assert.equal(r.code, 2, `${text}: ${r.all}`);
      assert.match(r.all, /NOT READ {2}computed colour/);
    }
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
