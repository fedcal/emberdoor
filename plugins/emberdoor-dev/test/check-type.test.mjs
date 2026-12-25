/** Rules for type, measured from stylesheets or from values given by hand (design-typography). */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-typography');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-type-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const run = (...args) => {
  const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'check-type.mjs'), ...args], { encoding: 'utf8' });
  assert.ok(!(r.status === 0 && /NOT MEASURED/.test(r.stdout + r.stderr)), `clean, with something not measured: ${r.stderr}`);
  return { code: r.status, all: r.stdout + r.stderr };
};
/** Writes the files in one new folder and checks that folder. */
const check = (files, ...args) => {
  const root = path.join(dir, `${n += 1}`);
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), typeof text === 'string' ? text : JSON.stringify(text));
  }
  return run(root, ...args);
};
const lines = (r, tag) => r.all.split('\n').filter((l) => l.startsWith(`${tag}  `));

const GOOD = `:root{--body:Georgia,serif;--h:"Literata",serif}
@font-face{font-family:"Literata";src:url(literata.woff2)}
body{font-family:var(--body);font-size:1.125rem;line-height:1.6}
h1,h2,h3{font-family:var(--h)}
h1{font-size:2.5rem} h2{font-size:1.75rem;margin:2.5rem 0 .75rem} h3{font-size:1.375rem;margin-top:2rem;margin-bottom:.5rem}
p{max-width:62ch}
code{font-family:ui-monospace,monospace}`;
const FONTS = { fonts: [{ family: 'Literata', licence: 'OFL-1.1', source: 'https://example.org/literata' }] };
const good = (css, manifest = FONTS) => check({ 's.css': css, 'type.manifest.json': manifest });

describe('a clean sheet', () => {
  test('passes, and says what it leaves to a person', () => {
    const r = good(GOOD);
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /LEFT TO A PERSON/);
  });
  test('system fonts alone are a complete choice, with no licence row and no manifest', () => {
    const r = check({ 's.css': GOOD.replace(/@font-face\{[^}]*\}/, '').replace('"Literata",serif', 'system-ui,sans-serif') });
    assert.equal(r.code, 0, r.all);
  });
});

describe('the fixture of the requirement: four defects, four findings', () => {
  test('three families, a flat scale, a 120-character line and a font with no licence row', () => {
    const r = check({ 's.css': `@font-face{font-family:Brand;src:url(b.woff2)}
body{font-family:Georgia,serif;font-size:16px;line-height:1.5} h1{font-family:Brand;font-size:18px} h2{font-family:Verdana,sans-serif;font-size:20px;margin:32px 0 8px}
p{max-width:104ch}` });
    assert.equal(r.code, 1);
    for (const tag of ['FAMILIES', 'SCALE', 'LINE LENGTH', 'LICENCE']) assert.equal(lines(r, tag).length, 1, `${tag}\n${r.all}`);
    assert.match(lines(r, 'LINE LENGTH')[0], /at least 120 characters a line, about 132/);
  });
});

describe('families', () => {
  test('code and icon fonts are not text families; two system stacks for one thing are one', () => {
    const r = good(`${GOOD}\n.icon{font-family:"My Icons"}\nbutton{font:600 1rem/1.2 -apple-system,sans-serif}`.replace('Georgia,serif', 'system-ui'), {
      fonts: [...FONTS.fonts, { family: 'My Icons', licence: 'MIT', source: 'fonts/LICENSE', role: 'icon' }],
    });
    assert.equal(r.code, 0, r.all);
  });
  test('a third family inside the font shorthand is seen', () => {
    const r = good(`${GOOD}\n.x{font:italic 700 1.75rem/1.2 "Trebuchet MS",sans-serif}`);
    assert.equal(lines(r, 'FAMILIES').length, 1, r.all);
  });
});

describe('licences', () => {
  test('a font loaded from another host is shipped too, from CSS or from the page', () => {
    for (const files of [
      { 's.css': `@import url("https://fonts.example/css2?family=Fraunces:wght@400;700&family=Work+Sans&display=swap");\n${GOOD}` },
      { 's.css': GOOD, 'index.html': '<link rel="stylesheet" href="https://fonts.example/css2?family=Fraunces:wght@400&amp;family=Work+Sans">' },
    ]) {
      const r = check({ ...files, 'type.manifest.json': FONTS });
      assert.equal(r.code, 1);
      assert.deepEqual(lines(r, 'LICENCE').map((l) => /"([^"]+)"/.exec(l)[1]).sort(), ['Fraunces', 'Work Sans']);
    }
  });
  test('a row with no source, or a licence nobody knows, is not a row', () => {
    for (const row of [{ family: 'Literata', licence: 'OFL-1.1' }, { family: 'Literata', licence: 'unknown', source: 'https://example.org' }, { family: 'Literata', licence: 'free', source: 'https://example.org' }]) {
      const r = good(GOOD, { fonts: [row] });
      assert.equal(lines(r, 'LICENCE').length, 1, JSON.stringify(row) + r.all);
    }
  });
  test('a font named and never loaded cannot be judged', () => {
    const r = check({ 's.css': GOOD.replace(/@font-face\{[^}]*\}/, '') });
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT MEASURED.*Literata/);
  });
  test('a face that only points at an installed font ships nothing', () => {
    const r = check({ 's.css': GOOD.replace('src:url(literata.woff2)', 'src:local("Georgia")') });
    assert.equal(lines(r, 'LICENCE').length, 0, r.all);
  });
});

describe('scale', () => {
  test('two sizes one pixel apart are one finding that names both', () => {
    const r = good(`${GOOD}\n.lead{font-size:19px}`);
    assert.equal(r.code, 1);
    assert.match(lines(r, 'SCALE')[0], /18px.*19px/);
  });
  test('clamp() is measured at both ends', () => {
    assert.equal(good(GOOD.replace('font-size:2.5rem', 'font-size:clamp(2.25rem, 1rem + 4vw, 4rem)')).code, 0);
    const r = good(GOOD.replace('font-size:2.5rem', 'font-size:clamp(1.8rem, 1rem + 4vw, 4rem)'));
    assert.match(lines(r, 'SCALE').join('\n'), /small screens/);
  });
  test('the root size counts, and sizes in em are named as not compared', () => {
    const r = good(`html{font-size:62.5%}\n${GOOD.replaceAll('rem', 'em')}\nbody{font-size:1.8rem}h1{font-size:4rem}h2{font-size:2.8rem}h3{font-size:2.2rem}small{font-size:.8em}`);
    assert.doesNotMatch(r.all, /SCALE/);
    assert.match(r.all, /not compared.*em/);
  });
  test('plain headings in em are read from the body, as in a sheet written by hand', () => {
    const r = check({ 's.css': 'body{font-size:125%}h1{font-size:2em}h2{font-size:105%}' });
    assert.match(lines(r, 'SCALE')[0], /20px \(body\) and 21px \(h2\)/);
    assert.doesNotMatch(r.all, /not compared/);
  });
  test('text sized only by the window is a likely failure of SC 1.4.4', () => {
    const r = good(GOOD.replace('font-size:2.5rem', 'font-size:6vw'));
    assert.equal(r.code, 1);
    assert.match(lines(r, 'ZOOM')[0], /1\.4\.4/);
  });
});

describe('line length', () => {
  test('ch, em and px are turned into characters, and the finding is the smallest estimate', () => {
    assert.equal(lines(good(GOOD.replace('62ch', '68ch')), 'LINE LENGTH').length, 0);
    assert.equal(lines(good(GOOD.replace('62ch', '72ch')), 'LINE LENGTH').length, 1);
    assert.equal(lines(good(GOOD.replace('62ch', '34em')), 'LINE LENGTH').length, 0);
    assert.equal(lines(good(GOOD.replace('62ch', '60rem')), 'LINE LENGTH').length, 1);
    assert.equal(lines(good(GOOD.replace('62ch', 'min(100%, 1100px)')), 'LINE LENGTH').length, 1);
  });
  test('no width on reading text is not measured, never a pass', () => {
    const r = good(GOOD.replace('p{max-width:62ch}', '.page{max-width:1200px}'));
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT MEASURED.*line length/);
  });
  test('a narrow page measures the text in it; the project can name its reading text', () => {
    assert.equal(good(GOOD.replace('p{max-width:62ch}', 'main{max-width:38rem}')).code, 0);
    assert.equal(good(GOOD.replace('p{max-width:62ch}', '.story-text{max-width:90ch}'), { ...FONTS, reading: ['.story-text'] }).code, 1);
  });
});

describe('space around headings', () => {
  test('more below than above, or the same, is a finding with both numbers', () => {
    for (const m of ['8px 0 24px', '1rem 0']) {
      const r = good(GOOD.replace('margin:2.5rem 0 .75rem', `margin:${m}`));
      assert.equal(r.code, 1);
      assert.match(lines(r, 'HEADING SPACE')[0], /h2/);
    }
  });
  test('a reset plus a space below is a finding; margins left at zero are not measured', () => {
    assert.equal(lines(good(`*{margin:0}\n${GOOD.replace('margin:2.5rem 0 .75rem', 'margin-bottom:1rem')}`), 'HEADING SPACE').length, 1);
    const r = good(GOOD.replace('margin:2.5rem 0 .75rem', 'margin:0').replace('margin-top:2rem;margin-bottom:.5rem', 'margin:0'));
    assert.equal(r.code, 2);
    assert.match(r.all, /NOT MEASURED.*heading/);
  });
  test('logical properties and a heading inside a block', () => {
    const r = good(`${GOOD}\n.prose h2{margin-block-start:.5rem}`);
    assert.match(lines(r, 'HEADING SPACE')[0], /\.prose h2/);
  });
});

describe('line height of reading text', () => {
  test('tight reading text is a finding, a tight heading is not', () => {
    assert.equal(lines(good(GOOD.replace('line-height:1.6', 'line-height:1.2')), 'LINE HEIGHT').length, 1);
    assert.equal(good(`${GOOD}\nh1{line-height:1.05}`).code, 0);
  });
});

describe('what was not read is said', () => {
  test('reading text with no line height, or with "normal", is not measured', () => {
    for (const css of [GOOD.replace(';line-height:1.6', ''), GOOD.replace('line-height:1.6', 'line-height:normal'), GOOD.replace('line-height:1.6', 'line-height:var(--none)')]) {
      const r = good(css);
      assert.equal(r.code, 2, r.all);
      assert.match(r.all, /NOT MEASURED {2}line height/);
    }
    assert.match(good(`${GOOD.replace(';line-height:1.6', '')}\n.prose p{line-height:1.6}\nli{color:red}`).all, /NOT MEASURED {2}line height.*\bli\b/);
    assert.match(good(`${GOOD}\n.story{line-height:normal}`).all, /NOT MEASURED {2}line height.*\.story/);
    assert.equal(good(`${GOOD.replace(';line-height:1.6', '')}\np{line-height:1.6}`).code, 0);
  });
  test('a skipped folder that holds stylesheets is not measured; one named by the person is read', () => {
    for (const name of ['build', 'dist', 'out', 'vendor']) {
      const r = check({ 's.css': GOOD, [`public/${name}/a/site.css`]: 'p{max-width:200ch}', 'type.manifest.json': FONTS });
      assert.equal(r.code, 2, r.all);
      assert.match(r.all, new RegExp(`NOT MEASURED .*${name}`));
    }
    const none = check({ 's.css': GOOD, 'dist/app.js': 'x', 'node_modules/a/b.css': 'p{max-width:200ch}', 'type.manifest.json': FONTS });
    assert.equal(none.code, 0, none.all);
    assert.match(none.all, /folders not read:.*dist.*node_modules/);
    const root = path.join(dir, `${n}`);
    fs.writeFileSync(path.join(root, 'dist', 'site.css'), 'p{max-width:200ch}');
    const named = run(root, path.join(root, 'dist'));
    assert.equal(lines(named, 'LINE LENGTH').length, 1);
    assert.doesNotMatch(named.all, /NOT MEASURED .*dist|not read:.*dist/);
  });
});

describe('any stack', () => {
  test('SCSS, a style block in a template, and tokens in @theme', () => {
    assert.equal(check({ 's.scss': `// h2 { margin: 0 }\n${GOOD}`, 'type.manifest.json': FONTS }).code, 0);
    assert.equal(check({ 'Page.vue': `<template><p>x</p></template><style>${GOOD}</style>`, 'type.manifest.json': FONTS }).code, 0);
    const r = check({ 's.css': `@theme{--text-lg:18px;--text-xl:19px}\n${GOOD}`, 'type.manifest.json': FONTS });
    assert.equal(lines(r, 'SCALE').length, 1, r.all);
  });
  const values = { families: ['Brand Sans'], sizes: [16, 20, 28], lineLength: 64, headings: [{ name: 'section title', above: 32, below: 12 }], lineHeight: 1.5 };
  const app = (change, fonts = [{ family: 'Brand Sans', licence: 'Commercial, invoice 2026-114', source: 'docs/fonts/invoice.pdf' }]) => run('--manifest', (() => {
    const f = path.join(dir, `${n += 1}.json`);
    fs.writeFileSync(f, JSON.stringify({ fonts, values: { ...values, ...change } }));
    return f;
  })());
  test('a product with no stylesheet gives its values in the manifest', () => {
    assert.equal(app({}).code, 0, app({}).all);
    assert.equal(lines(app({ families: ['Brand Sans', 'B', 'C'] }), 'FAMILIES').length, 1);
    assert.equal(lines(app({ sizes: [16, 17, 28] }), 'SCALE').length, 1);
    assert.equal(lines(app({ lineLength: 95 }), 'LINE LENGTH').length, 1);
    assert.equal(lines(app({ headings: [{ name: 'section title', above: 8, below: 12 }] }), 'HEADING SPACE').length, 1);
    assert.equal(lines(app({}, []), 'LICENCE').length, 1);
  });
  test('a value left out is not measured', () => { for (const name of ['lineLength', 'lineHeight']) assert.equal(app({ [name]: undefined }).code, 2, name); });
});

describe('limits are house rules a project can change', () => {
  test('a changed limit is used and printed', () => {
    const r = good(GOOD.replace('62ch', '72ch'), { ...FONTS, limits: { lineLength: 90 } });
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /LIMIT {2}lineLength.*90.*80/);
  });
  test('a limit that is not a number, or has an unknown name, exits 2', () => {
    assert.equal(good(GOOD, { ...FONTS, limits: { lineLength: 'long' } }).code, 2);
    assert.equal(good(GOOD, { ...FONTS, limits: { length: 90 } }).code, 2);
  });
});

describe('found on real pages, 2026-12-24', () => {
  test('a face with descriptors in any order, twice, does not stop the run', () => {
    const r = good(GOOD.replace('@font-face{', '@font-face{font-display:swap;font-weight:400;').replace('@font-face', '@font-face{font-style:italic;src:url(i.woff2);font-family:Literata}\n@font-face'));
    assert.equal(r.code, 0, r.all);
  });
  test('a hint to connect to a font host is not a font', () => {
    const r = check({ 's.css': GOOD, 'type.manifest.json': FONTS, 'index.html': '<link rel="preconnect" href="https://fonts.example.com"><p>x</p>' });
    assert.equal(r.code, 0, r.all);
  });
  test('a step of exactly the limit passes: 12px and 13.2px', () => {
    const r = check({ 's.css': 'a{font-size:12px}b{font-size:13.2px}i{font-size:32px}' });
    assert.doesNotMatch(r.all, /too close/);
  });
  test('code inside text, and a title whose class says article, are not reading text or steps', () => {
    assert.equal(good(`${GOOD}\ncode{font-size:17px}\n.article-title{line-height:1.1;max-width:90ch}`).code, 0);
  });
  test('the paragraph before a heading gives it space too, as margins collapse', () => {
    const only = GOOD.replace('margin:2.5rem 0 .75rem', 'margin:0 0 1rem');
    assert.equal(lines(good(`${only}\np{margin:0 0 2rem}`), 'HEADING SPACE').length, 0);
    assert.equal(lines(good(`${only}\np{margin:0 0 1rem}`), 'HEADING SPACE').length, 1);
  });
  test('padding above a heading is space above it', () => {
    assert.equal(good(`${GOOD.replace('margin:2.5rem 0 .75rem', 'margin:0 0 1rem;padding-top:20px')}`).code, 0);
  });
  test('selectors wrapped in :where() and :not() are read', () => {
    const r = good(`${GOOD}\n.prose :where(h2):not(:where([class~="not-prose"],.x *)){margin-top:.25rem;margin-bottom:3rem}`);
    assert.match(lines(r, 'HEADING SPACE')[0], /\.prose h2/);
  });
  test('a list inside :is() is read as the elements it names, not as the text around them', () => {
    const headings = good(`${GOOD}\n.prose :is(h1,h2,h3):not(:where(.plain *)){line-height:1.2}`);
    assert.equal(headings.code, 0, headings.all);
    const space = good(`${GOOD}\n.prose :is(h2,h3){margin-top:.25rem;margin-bottom:3rem}`);
    assert.match(lines(space, 'HEADING SPACE')[0], /\.prose h2, \.prose h3/);
    const text = good(`${GOOD}\n.prose :is(p,li){line-height:1.1}`);
    assert.match(lines(text, 'LINE HEIGHT')[0], /\.prose p, \.prose li/);
    const many = `:is(${'a,b'.repeat(40)})`.repeat(12);
    assert.notEqual(check({ 's.css': `${many}{font-size:20px}` }).code, null);
  });
  test('a token that refers to itself is not a family, and a monospaced font is not a text family', () => {
    const r = good(`${GOOD}\n:root{--m:var(--m)}\n.t{font-family:var(--m)}\n.u{font-family:plexMono}`);
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT MEASURED {2}the family of \.t/);
    assert.doesNotMatch(r.all, /FAMILIES/);
  });
  test('many close sizes are one finding', () => {
    const r = good(`${GOOD}${[19, 20, 21, 23, 24, 25, 26, 27, 29].map((n) => `.a${n}{font-size:${n}px}`).join('')}`);
    assert.equal(lines(r, 'SCALE').length, 1);
    assert.match(r.all, /more pairs/);
  });
});

describe('could not measure', () => {
  test('nothing to read, an unknown option, a broken manifest and a sheet with no type', () => {
    assert.equal(run().code, 2);
    assert.equal(run(path.join(dir, 'none')).code, 2);
    assert.equal(check({ 'notes.txt': 'x' }).code, 2);
    assert.equal(check({ 's.css': GOOD }, '--fix').code, 2);
    assert.equal(check({ 's.css': GOOD, 'type.manifest.json': '{' }).code, 2);
    assert.equal(check({ 's.css': '.a{color:red}' }).code, 2);
  });
  test('a family that comes from a missing token is not a pass', () => {
    const r = good(GOOD.replace('--body:Georgia,serif;', ''));
    assert.equal(r.code, 2, r.all);
  });
  test('hostile input ends', () => {
    const r = check({ 's.css': `p{font-family:${'"a'.repeat(30000)}` });
    assert.equal(r.code, 2);
    const wide = Array.from({ length: 20000 }, (_, i) => `h2.a${i}{margin:0 0 1px;font-size:${16 + i}px}`).join('');
    assert.equal(check({ 's.css': wide }).code, 1);
    assert.notEqual(check({ 's.css': `${'h2'.repeat(100000)}{margin:1px;font-size:20px}` }).code, null);
    const doubling = Array.from({ length: 30 }, (_, i) => `--t${i}:var(--t${i + 1}) var(--t${i + 1});`).join('');
    assert.equal(check({ 's.css': `:root{${doubling}--t30:${'x'.repeat(100000)}}p{font-family:var(--t0)}` }).code, 2);
  });
});

describe('the page of the skill', () => {
  const page = fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  test('its starting sheet passes its own check', () => {
    const css = /```css\n([\s\S]*?)```/.exec(page)?.[1];
    assert.ok(css);
    const r = check({ 's.css': css });
    assert.equal(r.code, 0, r.all);
  });
});
