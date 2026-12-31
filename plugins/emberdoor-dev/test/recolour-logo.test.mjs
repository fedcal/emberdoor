/** Logo colour variants (REQ-CRAFT-020). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { contrastRatio, parseCssColor } from '../skills/design-tokens/scripts/check-token-contrast.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-palette', 'scripts', 'recolour-logo.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-logo-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const VARIANTS = ['on-light', 'on-dark', 'ink-dark', 'ink-light'];
const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function run(svg, ...args) {
  const dir = path.join(tmp, `l${n += 1}`);
  fs.mkdirSync(dir);
  const file = path.join(dir, 'mark.svg');
  fs.writeFileSync(file, svg);
  const before = hash(file);
  const r = spawnSync(process.execPath, [SCRIPT, file, '--out', path.join(dir, 'out'), ...args], { encoding: 'utf8' });
  const out = Object.fromEntries(VARIANTS.map((v) => [v, path.join(dir, 'out', `mark-${v}.svg`)]).filter(([, f]) => fs.existsSync(f)).map(([v, f]) => [v, fs.readFileSync(f, 'utf8')]));
  assert.equal(hash(file), before, 'the original must keep its hash');
  return { code: r.status, all: r.stdout + r.stderr, out, file };
}
const svg = (body, attrs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"${attrs}><title>Mark</title>${body}</svg>`;
const on = (a, b) => contrastRatio(parseCssColor(a).rgb, parseCssColor(b).rgb);
const hexes = (text) => [...text.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase());

describe('one colour', () => {
  const r = run(svg('<path fill="#0b5fff" d="M0 0h10v10H0z"/>'));
  test('four variants, the original unchanged, exit 0', () => {
    assert.equal(r.code, 0, r.all);
    assert.deepEqual(Object.keys(r.out), VARIANTS);
  });
  test('a colour that already stands out is kept; one that does not moves in lightness until it does', () => {
    assert.deepEqual(hexes(r.out['on-light']), ['#0b5fff']);
    const [dark] = hexes(r.out['on-dark']);
    assert.ok(on(dark, '#14161c') >= 3, dark);
    const faint = run(svg('<path fill="#ffe600" d="M0 0h1v1z"/>'));
    assert.ok(on(hexes(faint.out['on-light'])[0], '#ffffff') >= 3);
    assert.match(faint.all, /CHANGED {2}on-light: #ffe600 -> #[0-9a-f]{6}/);
  });
  test('a single ink has one colour', () => {
    assert.deepEqual([...new Set(hexes(r.out['ink-dark']))], ['#111111']);
    assert.deepEqual([...new Set(hexes(r.out['ink-light']))], ['#ffffff']);
  });
  test('the contrast of each variant with its surface is reported, and a low one is a warning only', () => {
    for (const v of VARIANTS) assert.match(r.all, new RegExp(`contrast {2}${v} on #[0-9a-f]{6}: \\d+\\.\\d\\d:1`));
    const low = run(svg('<path fill="#888888" d="M0 0h1v1z"/>'), '--ink-dark', '#dddddd');
    assert.equal(low.code, 0, low.all);
    assert.match(low.all, /WARNING {2}ink-dark/);
  });
});

describe('where colours are written', () => {
  test('attributes, style attributes, a style element, single quotes, names and short forms', () => {
    const r = run(svg(`<style>.a{fill:#f00;stroke:rgb(255, 0, 0)}</style><path class="a" d="M0 0h1z"/><path fill='red' d="M0 0h1z"/><path style="fill: #F00; stroke-width:2" d="M0 0h1z"/>`));
    assert.equal(r.code, 0, r.all);
    assert.doesNotMatch(r.out['ink-dark'], /red|#f00|rgb\(/i);
    assert.match(r.out['ink-dark'], /stroke-width:2/);
  });
  test('a shape with no fill is black by default, and is recoloured too', () => {
    const r = run(svg('<path d="M0 0h1z"/>'));
    assert.ok(on(hexes(r.out['on-dark'])[0], '#14161c') >= 3, r.out['on-dark']);
    assert.deepEqual([...new Set(hexes(r.out['ink-light']))], ['#ffffff']);
  });
  test('currentColor becomes a colour: a file has no text colour around it', () => {
    assert.doesNotMatch(run(svg('<path fill="currentColor" d="M0 0h1z"/>')).out['ink-light'], /currentColor/i);
  });
  test('none stays none, and the colours of a mask are light and dark, not paint', () => {
    const r = run(svg('<mask id="m"><rect fill="#fff" width="9" height="9"/></mask><path mask="url(#m)" fill="#0b5fff" stroke="none" d="M0 0h1z"/>'));
    assert.equal(r.code, 0, r.all);
    assert.match(r.out['ink-dark'], /<mask id="m"><rect fill="#fff"/);
    assert.match(r.out['ink-dark'], /stroke="none"/);
  });
});

describe('several colours', () => {
  const badge = svg('<rect fill="#0b5fff" width="10" height="10"/><path fill="#ffffff" d="M2 2h6v6z"/>');
  test('with no answer about the holes it does not call itself done', () => {
    const r = run(badge);
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT DECIDED.*#ffffff.*--cutout/);
  });
  test('a cut-out becomes a real hole in one ink, and stays as it is in the colour variants', () => {
    const r = run(badge, '--cutout', '#fff');
    assert.equal(r.code, 0, r.all);
    assert.match(r.out['ink-dark'], /<mask id="emberdoor-ink"/);
    assert.match(r.out['ink-dark'], /<rect fill="#ffffff" width="10"[^>]*>.*<path fill="#000000"/);
    assert.match(r.out['ink-dark'], /fill="#111111"[^>]*mask="url\(#emberdoor-ink\)"/);
    assert.ok(r.out['ink-dark'].indexOf('<title>') < r.out['ink-dark'].indexOf('<mask'), 'the name of the mark stays outside the mask');
    assert.ok(hexes(r.out['on-light']).includes('#ffffff'));
  });
  test('--cutout none is an answer', () => assert.equal(run(badge, '--cutout', 'none').code, 0));
  test('a cut-out that is not in the logo is an error', () => assert.equal(run(badge, '--cutout', '#123456').code, 2));
});

describe('what it cannot recolour is named', () => {
  for (const [what, body, said] of [
    ['a gradient', '<linearGradient id="g"><stop stop-color="#f00"/><stop stop-color="#00f"/></linearGradient><path fill="url(#g)" d="M0 0h1z"/>', /NOT RECOLOURED {2}gradient "g"/],
    ['an embedded picture', '<image href="data:image/png;base64,AAAA" width="4" height="4"/><path fill="#0b5fff" d="M0 0h1z"/>', /NOT RECOLOURED {2}embedded picture/],
    ['a pattern', '<pattern id="p"><path fill="#f00" d="M0 0h1z"/></pattern><path fill="url(#p)" d="M0 0h1z"/>', /NOT RECOLOURED {2}pattern "p"/],
    ['a translucent colour', '<path fill="rgb(255 0 0 / .5)" d="M0 0h1z"/>', /NOT RECOLOURED {2}colour "rgb/],
    ['a colour from a variable', '<path fill="var(--brand)" d="M0 0h1z"/>', /NOT RECOLOURED {2}colour "var/],
  ]) test(what, () => {
    const r = run(svg(body));
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, said);
    assert.equal(Object.keys(r.out).length, 4);
  });
  test('a raster file: nothing is written', () => {
    const r = run('\u0089PNG\r\n\u001a\n0000');
    assert.equal(r.code, 2);
    assert.match(r.all, /not an SVG/);
    assert.deepEqual(r.out, {});
  });
});

test('surfaces come from the palette of the project', () => {
  const css = path.join(tmp, 'palette.css');
  fs.writeFileSync(css, ':root{--color-surface-default:#fff8e7}[data-theme=dark]{--color-surface-default:#202020}');
  const r = run(svg('<path fill="#0b5fff" d="M0 0h1z"/>'), '--tokens', css);
  assert.match(r.all, /on-light on #fff8e7/);
  assert.match(r.all, /on-dark on #202020/);
});
test('it never writes over the logo, nor over a file it did not make', () => {
  const r = run(svg('<path fill="#0b5fff" d="M0 0h1z"/>'));
  const out = path.join(path.dirname(r.file), 'out');
  assert.equal(spawnSync(process.execPath, [SCRIPT, r.file, '--out', out]).status, 0, 'its own files may be written again');
  fs.writeFileSync(path.join(out, 'mark-on-dark.svg'), '<svg><!-- drawn by a person --></svg>');
  const again = spawnSync(process.execPath, [SCRIPT, r.file, '--out', out], { encoding: 'utf8' });
  assert.equal(again.status, 2);
  assert.match(again.stderr, /mark-on-dark\.svg/);
  assert.match(fs.readFileSync(path.join(out, 'mark-on-dark.svg'), 'utf8'), /drawn by a person/);
});
test('a long broken file ends', () => {
  const started = Date.now();
  run(`<svg ${'a="'.repeat(20000)}`);
  assert.ok(Date.now() - started < 8000);
});
