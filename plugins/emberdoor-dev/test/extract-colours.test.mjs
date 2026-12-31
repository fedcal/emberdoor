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
  test('a JavaScript theme object is read whole when it is only data', () => {
    const r = run({ 'theme.ts': "import type { Theme } from './types';\n// '#999999'\nexport const theme = {\n  palette: { error: { main: '#d32f2f' }, ink: \"#111\" },\n  space: [0, 4, 800],\n} as const satisfies Theme;\nexport default theme;\n" });
    assert.equal(r.code, 0, r.all);
    assert.deepEqual(r.report.colours.map((c) => c.hex).sort(), ['#111111', '#d32f2f']);
    assert.ok(r.colour('#d32f2f').roles.includes('state: error'));
  });
  test('a script with a program in it: its colours are listed, and the file is named', () => {
    const r = run({ 'theme.ts': "// '#999999'\nexport const theme = {\n  palette: { error: { main: '#d32f2f' } },\n};\nexport const Box = styled.div`\n  background: #fafafa;\n`;\nconst id = document.querySelector('#abcdefg');\n" });
    assert.equal(r.code, 2, r.all);
    assert.deepEqual(r.report.colours.map((c) => c.hex).sort(), ['#d32f2f', '#fafafa']);
    assert.match(r.all, /NOT READ {2}TypeScript.*theme\.ts/);
  });
  test('platform files: Android with its alpha first, an Apple colour set', () => {
    const set = (color) => JSON.stringify({ colors: [{ idiom: 'universal', color }] });
    const files = {
      'res/values/colors.xml': '<?xml version="1.0"?>\n<resources>\n  <!-- x -->\n  <color name="primary">#FF0B5FFF</color>\n</resources>\n',
      'Assets.xcassets/Brand.colorset/Contents.json': set({ 'color-space': 'srgb', components: { red: '0x0B', green: '0x5F', blue: '1.000', alpha: '1.000' } }),
    };
    const r = run(files);
    assert.equal(r.code, 0, r.all);
    assert.equal(r.colour('#0b5fff').uses.length, 2);
    const more = run({ ...files, 'res/values/styles.xml': '<resources><color name="a">#fff</color><style name="x"><item name="android:textColor">@android:color/holo_red_dark</item></style></resources>\n' });
    assert.equal(more.code, 2, more.all);
    assert.match(more.all, /NOT READ {2}XML.*styles\.xml/);
    const system = run({ ...files, 'B.colorset/Contents.json': set({ platform: 'ios', reference: 'systemRedColor' }) });
    assert.equal(system.code, 2, system.all);
    assert.match(system.all, /NOT READ .*systemRedColor/);
  });
  test('Flutter: what is found is listed, and Dart is never read whole', () => {
    for (const text of ['const brand = Color(0xFF0B5FFF);\n', 'const brand = Color(0xFF0B5FFF);\nvar t = TextStyle(color: Colors.red);\n', 'void main() {}\n']) {
      const r = run({ 'lib/theme.dart': text, 'b.css': 'a{color:#111}' });
      assert.equal(r.code, 2, r.all);
      assert.match(r.all, /NOT READ {2}Dart.*lib\/theme\.dart/);
      if (/0B5F/.test(text)) assert.equal(r.colour('#0b5fff').uses[0].name, 'brand');
    }
  });
  test('styles inside a component file are listed, and the component is named', () => {
    const r = run({ 'A.vue': '<template><p style="color:#111111">x</p></template>\n<style scoped>\n.a { background: #eeeeee; }\n</style>\n', 'B.svelte': '<p>x</p>\n<style>p { color: #111111 }</style>\n' });
    assert.equal(r.code, 2, r.all);
    assert.equal(r.colour('#111111').uses.length, 2);
    assert.equal(r.colour('#eeeeee').uses[0].line, 3);
    assert.match(r.all, /NOT READ {2}Vue.*A\.vue/);
    assert.match(r.all, /NOT READ {2}Svelte.*B\.svelte/);
  });
});

describe('a format that is read whole', () => {
  const each = (r, list) => { for (const [hex, line] of list) assert.deepEqual(r.colour(hex)?.uses.filter((u) => !u.through).map((u) => u.line), [line], `${hex}: ${r.all}`); assert.equal(r.report.colours.length, list.length, r.all); };
  test('SCSS: maps, returns, arguments, filters, vendor properties, pictures written in place', () => {
    const r = run({ 'a.scss': `$map: (
  primary: #a00001,
  danger: #a00002
);
@function f() { @return #a00003; }
.a { @include btn(#a00004); filter: drop-shadow(0 0 1px #a00005); -webkit-text-stroke: 1px #a00006; }
.m { mask-image: linear-gradient(#a00007, transparent); fill: url(#fade); background: url(red.png); content: "#a0ffff"; }
@mixin m($c: #a00008) { top: 0 }
.b { background: url("data:image/svg+xml,%3Csvg fill='%23a00009'/%3E"); }
a:not(#beef), #cafe:hover { grid-area: tan; font-family: Tan; --empty: ; }
@property --x { syntax: '<color>'; initial-value: #a0000a; inherits: false }
.c { border: { color: #a0000b } &:hover { color: #a0000c } }
.d { @include x { color: #a0000d } }
.e { width: 1px; unknown: #a0000e }
` });
    assert.equal(r.code, 0, r.all);
    each(r, [['#a00001', 2], ['#a00002', 3], ['#a00003', 5], ['#a00004', 6], ['#a00005', 6], ['#a00006', 6], ['#a00007', 7], ['#a00008', 8], ['#a00009', 9], ['#a0000a', 11], ['#a0000b', 12], ['#a0000c', 12], ['#a0000d', 13], ['#a0000e', 14]]);
  });
  test('Less and PostCSS: a variable, a call, a mixin with a default, an applied class', () => {
    const r = run({ 'a.less': '@c: #b00001;\n.btn(#b00002);\n.m(@x: #b00003) { top: 0 }\n#ns > .m();\n', 'b.pcss': '.c {\n  @apply bg-[#b00004];\n}\n' });
    assert.equal(r.code, 0, r.all);
    each(r, [['#b00001', 1], ['#b00002', 2], ['#b00003', 3], ['#b00004', 2]]);
  });
  for (const [what, css] of [
    ['a colour made by Sass', '.a { color: invert(#fff) }'], ['one made in a return', '@function f($c) { @return rgba($c, .5); }'], ['one made by Less', '.a { color: spin(#f00, 10) }'], ['a sum', '$c: #111111 + #010101;'],
    ['a deep calculation', 'a { color: rgb(calc(calc(var(--r) * 1) + 1) 0 0) }'], ['a class of the palette of Tailwind', '.a { @apply text-red-500; }'], ['a word in a call', '@include badge(red);'], ['a word in an unknown property', 'a { tone: red }'],
    ['a file cut in the middle', 'a { color: rgb(1, 2'],
  ]) test(`${what} is named`, () => { const r = run({ 'a.scss': css, 'b.css': 'a{color:#111}' }); assert.equal(r.code, 2, r.all); assert.match(r.all, /NOT READ .*a\.scss/); });
  test('system colours are said, and are no gap', () => {
    const r = run({ 'a.css': '@media (forced-colors: active) { a { color: CanvasText; border-color: ButtonText } }\nb{color:#111}' });
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /System colours.*CanvasText.*a\.css:1/i);
  });
  test('a key of a map is no colour, a word in quotes is a doubt, a variable is no system colour', () => {
    const r = run({ 'a.scss': '$c: (red: #111111, "blue": #222222);\n.a { color: $highlight }\n' });
    assert.equal(r.code, 0, r.all);
    assert.deepEqual(r.report.colours.map((c) => c.hex).sort(), ['#111111', '#222222']);
    assert.doesNotMatch(r.all, /System colours/);
    const q = run({ 'a.scss': '$x: map-get($c, "red");\n.a { color: #111 }\n' });
    assert.equal(q.code, 2, q.all);
    assert.match(q.all, /NOT READ {2}word that is also a colour name.*a\.scss:1/);
  });
  test('indented Sass is named', () => { const r = run({ 'a.sass': 'a\n  color: #ff0000\n', 'b.css': 'a{color:#111}' }); assert.equal(r.code, 2, r.all); assert.match(r.all, /NOT READ {2}Sass \(indented\).*a\.sass/); });
  test('a page with no program: attributes of every age, with and without quotes, and animations', () => {
    const r = run({ 'a.html': `<body bgcolor=#c00001 text="c00002">
<font color=#c00003>x</font><input type="color" value="#c00004"><p style=color:#c00005>x</p>
<meta name="msapplication-TileColor" content="#c00006"><script type="application/json">{"accent":"#c00007"}</script>
<my-badge tone="#c00008"></my-badge><a href="#c0ffee" title="#c0ffee">#c0ffee</a>
<script src="x.js"></script>
`, 'b.svg': '<?xml version="1.0"?>\n<svg><animate attributeName="fill" values="#c00009;#c0000a"/><set attributeName="stroke" to="#c0000b"/><animate attributeName="x" values="1;2"/><style><![CDATA[.a{fill:#c0000c}]]></style><path fill="url(#fade)"/></svg>\n' });
    assert.equal(r.code, 0, r.all);
    each(r, [['#c00001', 1], ['#c00002', 1], ['#c00003', 2], ['#c00004', 2], ['#c00005', 2], ['#c00006', 3], ['#c00007', 3], ['#c00008', 4], ['#c00009', 2], ['#c0000a', 2], ['#c0000b', 2], ['#c0000c', 2]]);
  });
  test('a page with a program in it is named', () => {
    for (const text of ['<script>paint(255, 0, 0)</script>', '<p onclick="paint()">x</p>', '<p [style.color]="c()"></p>', '<p :style="look"></p>', '<p>{{ x }}</p>', '<p (click)="x()">y</p>', '<p>{% if a %}</p>', '<a href="javascript:x()">y</a>', '<iframe srcdoc="x"></iframe>', '<svg><script>x()</script></svg>', '<!DOCTYPE svg [<!ENTITY st "fill:#f00;">]><svg style="&st;"/>']) {
      const r = run({ 'a.html': text, 'b.css': 'a{color:#111}' });
      assert.equal(r.code, 2, `${text}: ${r.all}`);
      assert.match(r.all, /NOT READ .*a\.html/, text);
    }
  });
  test('JSON: every string is a colour, not one, or named', () => {
    const ok = run({ 'x.json': '{"fill":"red","a":"\\u0023d00001","g":"linear-gradient(#d00002, rgb(208 0 3))","name":"facade","size":[1000,2000,3000],"url":"/x#abc","color":"#abc"}\n', 'tokens.json': '{"a":{"$type":"color","$value":{"colorSpace":"srgb","components":[0,0.37255,1],"alpha":1,"hex":"#005fff"}}}\n' });
    assert.equal(ok.code, 0, ok.all);
    assert.deepEqual(ok.report.colours.map((c) => c.hex).sort(), ['#005fff', '#aabbcc', '#d00001', '#d00002', '#d00003', '#ff0000']);
    for (const text of ['{"label":"red"}', '{"code":"#123"}', '{"brand":"ff0000"}', '{"x":"a1b2c3"}', '{"brand":[255,0,0]}', '{"k":[1,0,0,1]}', '{"x":{"r":1,"g":0,"b":0}}', '{"v":"255, 0, 0"}', '{"v":"0 72% 51%"}', '{"color":16711680}', '{"c":"color-mix(in srgb, red, blue)"}', '{"c":"bg-red-500"}', '{ not json']) {
      const r = run({ 'x.json': text, 'b.css': 'a{color:#111}' });
      assert.equal(r.code, 2, `${text}: ${r.all}`);
      assert.match(r.all, /NOT READ .*x\.json/, text);
    }
  });
  test('a colour by its name inside a longer string of data is listed, as it is in CSS', () => {
    const wants = ['#0000ff', '#222222', '#ff0000'];
    for (const [f, text] of [
      ['a.ts', 'export default { border: "1px solid blue", background: "linear-gradient(to right, red, blue 50%)", text: "#222222" }'],
      ['a.json', '{"boxShadow":"0 0 2px red, inset 0 1px blue","g":"linear-gradient(red, blue)","text":"#222222"}'],
      ['a.css', 'a{border:1px solid blue;background:linear-gradient(red, blue);color:#222222}'],
      ['a.json', '{"#0000ff":"sea","fill":"var(--x, red)","text":"#222222"}'],
    ]) {
      const r = run({ [f]: text });
      assert.deepEqual(r.report.colours.map((c) => c.hex).sort(), wants, `${text}: ${r.all}`);
      assert.equal(r.code, 0, `${text}: ${r.all}`);
    }
    assert.ok(run({ 'a.js': "const G = 'linear-gradient(red, blue)';\nf(G);\n" }).colour('#0000ff'), 'in a program too');
  });
  test('a string that cannot be decided is named, and is no colour', () => {
    for (const text of ['{"x":"1px solid blue"}', '{"label":"The red button"}', '{"label":"No red: it alarms"}', '{"primaryLabel":"The red button"}', '{"theme":{"animation":"red 2s"}}', '{"css":"a{color:red}"}', '{"note":"see #1234"}', '{"x":"red/blue"}', '{"#abc":"x"}', '{"border":"1px solid color-mix(in srgb, #fff, #000)"}']) {
      const r = run({ 'x.json': text, 'b.css': 'a{color:#111}' });
      assert.equal(r.code, 2, `${text}: ${r.all}`);
      assert.match(r.all, /NOT READ .*x\.json:1/, text);
      assert.equal(r.colour('#ff0000'), undefined, text);
    }
    assert.match(run({ 'a.html': '<my-line look="1px solid blue"></my-line>', 'b.css': 'a{color:#111}' }).all, /NOT READ .*blue.*a\.html:1/);
    const plain = run({ 'x.json': '{"content":["./src/red/*.ts","https://x.test/blue"],"icon":"red.png","pkg":"@red/blue","cls":"btn-red","fontFamily":"Inter, sans-serif"}', 'b.css': 'a{color:#111}' });
    assert.equal(plain.code, 0, plain.all);
  });
  test('a number that may be a colour is named, one that is a measure is not', () => {
    for (const text of ['{"primary":16711680}', '{"accent":65280}', '{"accent":255}', '{"colors":{"brand":{"500":65280}}}', '{"palette":[16711680,65280]}', '{"c":16711680}', '{"c":4294901760}', '{"brand":"16711680"}']) {
      const r = run({ 'x.json': text, 'b.css': 'a{color:#111}' });
      assert.equal(r.code, 2, `${text}: ${r.all}`);
      assert.match(r.all, /NOT READ {2}colour written as a number.*x\.json:1/, text);
    }
    const r = run({ 'x.json': '{"theme":{"fontWeight":{"bold":700},"space":[0,4,800],"borderWidth":300,"border":1,"shadowBlur":400},"port":8080}', 'b.css': 'a{color:#111}' });
    assert.equal(r.code, 0, r.all);
  });
  test('a script is data only when nothing in it is worked out', () => {
    for (const text of ["module.exports = { a: '#ff0000' };", "const config = { a: '#ff0000', dark: true, n: -1.5e3 };\nexport default config;", "export default { 'a-b': [`#ff0000`], } satisfies Config"]) assert.equal(run({ 'a.ts': text }).code, 0, text);
    for (const text of ["export default { a: '#ff0000', b: red };", "export default { a: '#ff' + '0000' };", "export default { a: f('#ff0000') };", "export default { a: x ? '#ff0000' : '#00ff00' };", "export default { ...base, a: '#ff0000' };", 'export default { a: `#${x}` };', "export default { a: 0xff0000 };", "ctx.fillStyle = 'red';", "const c = [255, 0, 0];", '']) {
      const r = run({ 'a.ts': text, 'b.css': 'a{color:#111}' });
      assert.equal(r.code, 2, `${text}: ${r.all}`);
      assert.match(r.all, /NOT READ .*a\.ts/, text);
    }
  });
});

describe('folders with no interface, named by the project', () => {
  const css = { 'web/b.css': 'a{color:#111}' };
  const config = (list) => ({ '.emberdoor/config.json': JSON.stringify({ architecture: { foldersWithoutInterface: list } }) });
  test('they are left out, and the output lists them', () => {
    const files = { ...css, 'backend/Main.java': 'class Main {}\n', 'backend/x/a.py': 'x = 1\n', 'tools/a.js': 'f();\n' };
    assert.equal(run(files).code, 2);
    const r = run({ ...files, ...config(['backend', './tools/']) });
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /Excluded by the project.*foldersWithoutInterface.*backend \(2 files\), tools \(1 file\)/);
    assert.deepEqual(r.report.excludedByProject.map((e) => e.folder), ['backend', 'tools']);
  });
  test('only that folder: not one with the same name elsewhere, nor one that begins like it', () => {
    const r = run({ ...css, ...config(['api']), 'web/api/a.js': 'f();\n', 'api-client/b.js': 'f();\n', 'api/c.js': 'f();\n' });
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT READ .*api-client\/b\.js, web\/api\/a\.js/);
    assert.doesNotMatch(r.all, /api\/c\.js/);
  });
  test('styles in such a folder are said, and a name that matches nothing too', () => {
    const r = run({ ...css, ...config(['backend', 'bakend']), 'backend/mail.css': 'a{color:#123456}\n' });
    assert.match(r.all, /backend \(1 file, 1 of them a stylesheet or a page\)/);
    assert.match(r.all, /bakend \(no such folder/);
  });
  test('a setting that cannot be used stops the check', () => {
    for (const bad of [['.'], ['..'], ['../x'], ['/abs'], [''], ['*'], [3], 'backend']) { const r = run({ ...css, ...config(bad) }); assert.equal(r.code, 2, JSON.stringify(bad)); assert.match(r.all, /could not measure: .*foldersWithoutInterface/, JSON.stringify(bad)); }
    assert.match(run({ ...css, '.emberdoor/config.json': '{ no' }).all, /could not measure: .*config\.json/);
  });
  test('from a folder inside the project the paths stay those of the project', () => {
    const root = fs.mkdtempSync(path.join(tmp, 'sub-'));
    const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), t); };
    put('.emberdoor/config.json', config(['src/server'])['.emberdoor/config.json']); put('src/server/a.js', 'f();\n'); put('src/a.css', 'a{color:#111}');
    assert.equal(spawnSync('git', ['-C', root, 'init', '-q']).status, 0);
    const r = spawnSync(process.execPath, [SCRIPT, path.join(root, 'src')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /src\/server \(1 file\)/);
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
test('a second run does not read the report of the first', () => {
  const root = fs.mkdtempSync(path.join(tmp, 'again-'));
  fs.writeFileSync(path.join(root, 'a.css'), 'a{color:#123456}');
  const go = () => spawnSync(process.execPath, [SCRIPT, '.', '--json', 'colours.json'], { cwd: root, encoding: 'utf8' });
  go();
  const r = go();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /#123456 {2}1 use/);
  assert.match(r.stdout, /Left out: 1 report of this check/);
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
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT READ {2}JavaScript|NOT READ {2}TypeScript.*A\.tsx/);
    assert.doesNotMatch(r.all, /NOT READ .*theme\.ts/);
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
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT READ .*a\.html/);
    assert.doesNotMatch(r.all, /NOT READ .*logo\.svg/);
  });
  test('templates of a server: the page, its styles and the code in it', () => {
    const r = hexes({ 'page.php': "<?php $brand = '#112233'; ?>\n<p style=\"color: #445566\" class=\"bg-[#778899]\">x</p>\n<style>.a { color: teal }</style>\n", 'mail.twig': "{% set ink = '#0a0b0c' %}\n<td bgcolor=\"#0d0e0f\">x</td>\n" });
    assert.deepEqual(r.list, ['#008080', '#0a0b0c', '#0d0e0f', '#112233', '#445566', '#778899']);
    assert.equal(r.code, 2, r.all);
    for (const f of ['page.php', 'mail.twig']) assert.match(r.all, new RegExp(`NOT READ .*${f}`));
  });
  test('every program that can draw is named with exit 2, whatever stands in it', () => {
    const base = { 'a.css': 'a { color: #111 }\n' };
    const files = ['B.java', 'b.go', 'B.cs', 'b.rs', 'b.sh', 'b.tex', 'b.kt', 'b.newlang', 'c.swift', 'e.m', 'g.py', 'i.gradle', 'j.plist', 'k.resx', 'l.dot', 'm.rb', 'n.dart', 'o.js', 'p.ts', 'q.tsx', 'r.vue', 's.svelte', 't.astro', 'u.php', 'v.yaml', 'w.toml', 'x.xml', 'y.sass', 'z.cpp', 'noextension',
      'Notice.java', 'License.kt', 'changelog.py', 'authors.go', 'readme.swift', 'notice.sh', 'theme.env.kt', 'a.styl', 'a.pug', 'a.haml', 'a.slim', 'a.mdx', 'a.xaml', 'a.qml', 'a.storyboard', 'a.xib', 'cues.vtt'];
    const all = run({ ...base, ...Object.fromEntries(files.map((f) => [f, 'x\n'])) });
    const named = Object.values(all.report.unread).flat().join('\n');
    for (const f of files) assert.ok(named.includes(f), `${f}: ${named}`);
    for (const [f, text] of Object.entries({ 'b.py': 'fg = "red"\n', 'c.py': 'C = "#f00"\n', 'd.kt': 'paint.setARGB(255, 255, 0, 0)\n', 'e.swift': 'x(.systemRed)\n', 'f.cpp': 'p.setPen(Qt::red);\n', 'g.sh': "printf '\\033[31m'\n", 'h.yaml': 'brand: "ff0000"\n', 'i.py': 'def print_colour(x): pass\n', 'j.java': 'class Main {}\n' })) {
      const r = run({ ...base, [f]: text });
      assert.equal(r.code, 2, `${f}: ${r.all}`);
      assert.match(r.all, new RegExp(`NOT READ .*${f.replaceAll('.', '\\.')}`), f);
    }
    assert.match(run({ ...base, 'a.py': 'x = 1\n', 'z.py': "INK = '#ff8800'\n" }).all, /NOT READ {2}Python: z\.py \(a colour was seen in it\), a\.py/);
    assert.equal(run({ ...base, 'b.py': "x = '#ff8800'\n" }, '--exclude', '*.py').code, 0, 'left out on purpose');
  });
  test('a kind that holds no interface is named, and changes the exit code only with a colour in it', () => {
    const base = { 'a.css': 'a { color: #111 }\n' };
    for (const [f, text] of Object.entries({ Dockerfile: 'FROM node:22\nRUN npm ci\n', '.github/workflows/ci.yml': 'on: push\njobs: {}\n', 'docker-compose.yml': 'services: {}\n', Makefile: 'all:\n\tprint_colour(x)\n', 'a.sql': 'select print_colour(x);\n', 'pyproject.toml': '[project]\n', 'main.tf': 'x = 1\n' })) {
      const r = run({ ...base, [f]: text });
      assert.equal(r.code, 0, `${f}: ${r.all}`);
      assert.match(r.all, new RegExp(`No reader, and no colour noticed.*${f.replaceAll('.', '\\.')}`), f);
    }
    const both = run({ ...base, 'pnpm-lock.yaml': 'a: 1\n', 'theme.yaml': 'a: 1\n', 'infra/a.timer': '[Timer]\n', 'infra/Caddyfile': 'x\n' });
    assert.match(both.all, /NOT READ {2}\.yaml files: theme\.yaml\n/);
    assert.match(both.all, /No reader, and no colour noticed.*pnpm-lock\.yaml/);
    for (const [f, text] of Object.entries({ Dockerfile: 'ENV THEME="#ff0000"\n', 'a.sql': "insert into t values ('#ff0000');\n" })) assert.equal(run({ ...base, [f]: text }).code, 2, f);
  });
  test('a file with a NUL byte is named, also one of a kind that is read', () => {
    for (const f of ['a.java', 'tool', 'b.css', 'c.json', 'd.ts', 'Dockerfile']) {
      const r = run({ 'a.css': 'a { color: #111 }\n', [f]: 'x\0y\n' });
      assert.equal(r.code, 2, `${f}: ${r.all}`);
      assert.match(r.all, new RegExp(`NOT READ {2}file with a NUL byte: ${f.replace('.', '\\.')}`), f);
    }
    assert.match(run({ 'a.css': 'a { color: #111 }\n', 'late.py': `${'x = 1\n'.repeat(3000)}\0` }).all, /NOT READ {2}file with a NUL byte: late\.py/);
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
  test('a function with a part that is worked out is said, and the file is read to its end', () => {
    for (const f of ['hsl(${h} 58% 34%)', 'rgb(${r}, 0, 0)', 'oklch(${l} 0.1 20)', 'hsl(abc 10% 10%)']) {
      const r = run({ 'a.ts': `const a = \`${f}\`;\nconst b = '#a60000';\n` });
      assert.match(r.all, /NOT READ {2}computed colour or another colour space: .* at a\.ts:1/, f);
      assert.doesNotMatch(r.all, /could not be understood|NaN/, f);
      assert.ok(r.colour('#a60000'), r.all);
    }
  });
  test('a colour bound in a template is found, whatever the framework, and the file is named', () => {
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
      assert.equal(r.code, 2, `${f}: ${r.all}`);
      assert.match(r.all, new RegExp(`NOT READ .*${f.replaceAll('.', '\\.')}`), f);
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
  test('any JSON is read, and what may be the number of an issue is not counted but said', () => {
    const r = hexes({ 'chart.json': '{"series":["#ff00aa","#1234"],"issue":"#123"}\n' });
    assert.deepEqual(r.list, ['#ff00aa']);
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT READ .*#123 at chart\.json:1/);
  });
  test('a number that may be a colour is said', () => { const r = run({ 'a.js': "const m = { color: 0xff0000, ink: '#111111' };\n" }); assert.equal(r.code, 2); assert.match(r.all, /NOT READ {2}colour written as a number: color: 0xff0000/); });
  test('a long Dart file is read in no time, and the name of its colour is kept', () => {
    const started = Date.now();
    const r = run({ 'a.dart': `${'final wordWithoutAnyColourInIt = compute(anotherLongWord);\n'.repeat(12000)}static const Color brand = const Color(0xFF0B5FFF);\n` });
    assert.equal(r.colour('#0b5fff').uses[0].name, 'brand', r.all);
    assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
  });
});
