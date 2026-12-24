import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { colour, parseSvg, scaleOf } from '../lib/svg.mjs';
import { ON, PLUGIN, png, put, row, run, tmp } from './helpers.mjs';

const svg = ({ viewBox = '0 0 1080 1080', body = '<text id="t" x="80" y="200" font-size="60" fill="#ffffff">We wrote a check</text>' } = {}) =>
  `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`;

function set({ source = svg(), format = {}, top = {}, files = {}, rows = [], stamp = true } = {}) {
  const dir = tmp();
  put(dir, 'a.svg', source);
  put(dir, 'a.png', png(1080, 1080));
  for (const [n, d] of Object.entries(files)) put(dir, n, d);
  put(dir, 'asset-rights.json', { rows });
  put(dir, 'image-set.json', {
    format: 'image-set.1', commercial: true, ...top,
    formats: [{ id: 'sq', width: 1080, height: 1080, source: 'a.svg', export: 'a.png', texts: [{ id: 't', box: [80, 120, 900, 120], plate: '#000000' }], ...format }],
  });
  if (stamp) run('check-image-set.mjs', [dir, '--stamp']);
  return dir;
}
const check = (dir) => run('check-image-set.mjs', [dir, '--root', dir, '--on', ON]);
const expect = (r, code, ...patterns) => {
  assert.equal(r.code, code, r.out + r.err);
  for (const p of patterns) assert.match(r.out, p);
};

describe('a measured set', () => {
  test('exit 0 and says what is not covered', () => expect(check(set()), 0, /Not covered: whether text fits/));
  test('no image-set.json is exit 2', () => expect(check(tmp()), 2));
});

describe('size', () => {
  test('viewBox that does not match gives both', () => expect(check(set({ source: svg({ viewBox: '0 0 800 800' }) })), 1, /0 0 800 800.*0 0 1080 1080/));
  test('export of another size', () => expect(check(set({ files: { 'a.png': png(540, 540) } })), 1, /export is 540x540/));
  test('not well formed is exit 2', () => expect(check(set({ source: '<svg><text></svg>' })), 2, /not a well formed SVG/));
});

describe('text on a phone', () => {
  const text = (attrs, wrap = (s) => s) => svg({ body: wrap(`<text id="t" x="80" y="200" ${attrs} fill="#fff">Small</text>`) });
  test('too small gives the computed size', () => expect(check(set({ source: text('font-size="24"') })), 1, /8\.0 px on a 360 px wide phone, under 11/));
  test('a parent group scale counts', () => {
    expect(check(set({ source: text('font-size="60"', (s) => `<g transform="translate(5,5) scale(0.4)">${s}</g>`) })), 1, /8\.0 px/);
  });
  test('a rotation is exit 2', () => expect(check(set({ source: text('font-size="60"', (s) => `<g transform="rotate(10)">${s}</g>`) })), 2, /turns, skews or stretches/));
  test('a font size that is not pixels is exit 2', () => expect(check(set({ source: text('font-size="2em"') })), 2, /not a number of pixels/));
  test('a style block is exit 2', () => expect(check(set({ source: svg({ body: '<style>text{fill:red}</style>' }) })), 2, /<style> block/));
});

describe('contrast', () => {
  const grey = (size) => svg({ body: `<g fill="#777777"><text id="t" x="80" y="200" font-size="${size}">Grey</text></g>` });
  const white = { texts: [{ id: 't', box: [80, 120, 900, 120], plate: '#ffffff' }] };
  test('under 4.5 for normal text', () => expect(check(set({ source: grey(40), format: white })), 1, /contrast 4\.47:1, under 4\.5:1/));
  test('the same pair passes when large', () => expect(check(set({ source: grey(90), format: white })), 0));
  test('no solid plate is exit 2, never 0', () => expect(check(set({ format: { texts: [{ id: 't', box: [80, 120, 900, 120] }] } })), 2, /no solid plate/));
  test('the contrast code is the same as emberdoor-dev', () => {
    const theirs = fs.readFileSync(path.join(PLUGIN, '../emberdoor-dev/skills/design-tokens/scripts/check-token-contrast.mjs'), 'utf8');
    const ours = fs.readFileSync(path.join(PLUGIN, 'lib/contrast.mjs'), 'utf8');
    for (const name of ['toLinear', 'luminance', 'contrastRatio', 'showRatio']) {
      const grab = (code) => new RegExp(`^export (?:const ${name} =|function ${name}\\()[\\s\\S]*?(?:;|^\\})$`, 'm').exec(code)?.[0];
      assert.ok(grab(ours), name);
      assert.equal(grab(ours), grab(theirs), name);
    }
  });
});

describe('safe area, rights, figures, export', () => {
  const safeArea = { top: 100, right: 200, bottom: 100, left: 60 };
  test('a box outside, chosen by the user', () => expect(check(set({ format: { safeArea } })), 1, /leaves the safe area/, /safe area: chosen by you/));
  test('an image and a named font need rows', () => {
    const body = '<image href="logo.png" width="10" height="10"/><text id="t" x="80" y="200" font-size="60" fill="#fff" font-family="Inter, sans-serif">Hi</text>';
    expect(check(set({ source: svg({ body }) })), 1, /uses logo\.png: no rights row/, /uses Inter: no rights row/);
  });
  test('with rows they pass', () => {
    const body = '<image href="logo.png" width="10" height="10"/>';
    const format = { texts: [], assets: [{ ref: 'logo.png', rights: 'logo' }] };
    expect(check(set({ source: svg({ body }), format, rows: [row('logo', 'logo.png')] })), 0);
  });
  test('a figure absent from claims and data', () => {
    const body = '<text id="t" x="80" y="200" font-size="60" fill="#fff">Down <tspan>37%</tspan></text>';
    expect(check(set({ source: svg({ body }) })), 1, /"37%" is drawn and is neither/);
    expect(check(set({ source: svg({ body }), top: { data: ['d.csv'] }, files: { 'd.csv': 'k,v\nx,37\n' } })), 0);
  });
  test('a source edited after export', () => {
    const dir = set();
    put(dir, 'a.svg', svg({ body: '' }));
    expect(check(dir), 1, /older than its source/);
  });
  test('a missing export is exit 2', () => {
    const dir = set({ format: { export: 'none.png' } });
    expect(check(dir), 2, /none\.png does not exist/);
  });
});

describe('parser', () => {
  test('entities, CDATA and nesting', () => assert.equal(parseSvg('<svg><text>a&amp;b<![CDATA[<c>]]></text></svg>').children[0].children.length, 2));
  test('scale and colour', () => {
    assert.equal(scaleOf('matrix(0.5 0 0 0.5 10 10)'), 0.5);
    assert.equal(scaleOf('scale(1,2)'), null);
    assert.deepEqual(colour('#0af'), [0, 170, 255]);
    assert.equal(colour('url(#g)'), null);
  });
});
