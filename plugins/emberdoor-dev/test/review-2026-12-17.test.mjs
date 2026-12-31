/**
 * The findings of the independent review of 2026-12-17 (M1 to M7, L3, L5, L6).
 *
 * Each case failed on the code the review read, and each has a twin that keeps a correct case passing,
 * so that a fix cannot turn the check into one that fails everything.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = path.join(PLUGIN, 'skills');
const CONTRAST = path.join(SKILLS, 'design-tokens', 'scripts', 'check-token-contrast.mjs');
const PALETTE = path.join(SKILLS, 'design-palette', 'scripts', 'check-palette.mjs');
const GENERATE = path.join(SKILLS, 'design-palette', 'scripts', 'generate-palette.mjs');
const GLASS = path.join(SKILLS, 'apply-visual-style', 'scripts', 'check-glass.mjs');
const { parseCssColor, measurePair, fromLinear, toLinear } = await import('../skills/design-tokens/scripts/check-token-contrast.mjs');
const { simulate, toHex } = await import('../skills/design-palette/scripts/palette-color.mjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-review-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const TEXT_PAIR = { pairs: [{ foreground: '--fg', background: '--bg' }] };
const PERSON = { person: 'A. Designer', date: '2026-12-17', reason: 'the brand mark is decorative here' };

function run(script, css, manifest, args = []) {
  const base = path.join(dir, `c${n += 1}`);
  fs.mkdirSync(base);
  const files = [];
  if (css !== null) { fs.writeFileSync(path.join(base, 'tokens.css'), css); files.push(path.join(base, 'tokens.css')); }
  fs.writeFileSync(path.join(base, 'm.json'), JSON.stringify(manifest));
  const r = spawnSync(process.execPath, [script, ...files, '--manifest', path.join(base, 'm.json'), ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr };
}
const contrast = (css, manifest = TEXT_PAIR, args = []) => run(CONTRAST, css, manifest, args);

describe('M1: a colour is measured as the 8-bit value the screen paints', () => {
  test('hsl() and percentages are rounded to whole channels', () => {
    assert.deepEqual(parseCssColor('hsl(0 0% 46.5%)').rgb, [119, 119, 119]);
    assert.deepEqual(parseCssColor('rgb(46.5% 46.5% 46.5%)').rgb, [119, 119, 119]);
  });
  test('a grey that reaches 4.5:1 only before rounding fails', () => {
    const r = contrast(':root { --bg: #fff; --fg: hsl(0 0% 46.5%) }');
    assert.equal(r.code, 1, r.all);
  });
  test('twin: a grey that passes once rounded still passes', () => {
    assert.equal(contrast(':root { --bg: #fff; --fg: hsl(0 0% 46%) }').code, 0);
  });
});

describe('M2: --complete is not a pass when it compared nothing', () => {
  const css = ':root { --bg: #fff; --fg: #000; --surface: #eee } [data-theme="dark"] { --bg: #000; --fg: #fff }';
  test('no token under the theme prefixes is could-not-measure', () => {
    const r = contrast(css, TEXT_PAIR, ['--complete']);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /themeTokens/);
  });
  test('twin: the prefixes a project names are compared', () => {
    const r = contrast(css, { ...TEXT_PAIR, themeTokens: ['--bg', '--fg', '--surface'] }, ['--complete']);
    assert.equal(r.code, 1, r.all);
    assert.match(r.err, /MISSING {2}\[dark\] does not set --surface/);
    const full = css.replace('--fg: #fff }', '--fg: #fff; --surface: #222 }');
    assert.equal(contrast(full, { ...TEXT_PAIR, themeTokens: ['--bg', '--fg', '--surface'] }, ['--complete']).code, 0);
  });
});

describe('M3: a scope that redefines a token of a pair is measured', () => {
  test('white text on white inside .card fails', () => {
    const r = contrast(':root { --bg: #fff; --fg: #000 } .card { --fg: #fff }');
    assert.equal(r.code, 1, r.all);
    assert.match(r.err, /FAIL {2}\[scope \.card\] --fg on --bg/);
  });
  test('twin: a readable scope, or a scope that touches no pair, passes', () => {
    assert.equal(contrast(':root { --bg: #fff; --fg: #000 } .card { --fg: #111 }').code, 0);
    assert.equal(contrast(':root { --bg: #fff; --fg: #000 } .card { --shadow: #000 }').code, 0);
  });
});

describe('M5: a minimum can be raised freely and lowered only by a recorded person', () => {
  const css = ':root { --bg: #fff; --fg: #999 }'; // 2.85:1
  test('a lower minimum with no record is could-not-measure', () => {
    for (const manifest of [
      { pairs: [{ foreground: '--fg', background: '--bg', min: 1 }] },
      { ...TEXT_PAIR, thresholds: { text: 2 } },
      { ...TEXT_PAIR, themeThresholds: { default: { text: 2 } } },
    ]) {
      const r = contrast(css, manifest);
      assert.equal(r.code, 2, `${JSON.stringify(manifest)}\n${r.all}`);
      assert.match(r.err, /loweredBy/);
    }
  });
  test('twin: with a person, a date and a reason it is measured and said', () => {
    const r = contrast(css, { pairs: [{ foreground: '--fg', background: '--bg', min: 2.5, loweredBy: PERSON }] });
    assert.equal(r.code, 0, r.all);
    assert.match(r.out, /LOWERED {2}\[default\] --fg on --bg: 2\.5:1 instead of 4\.5:1, by A\. Designer on 2026-12-17/);
    assert.equal(contrast(css, { pairs: [{ foreground: '--fg', background: '--bg', min: 2.5, loweredBy: { person: 'x' } }] }).code, 2);
  });
  test('N4: a record needs a real person, a valid past date and a reason in words', () => {
    for (const loweredBy of [
      { ...PERSON, person: 'x' },
      { ...PERSON, person: 'TBD' },
      { ...PERSON, date: '2026-13-45' },
      { ...PERSON, date: '2999-01-01' },
      { ...PERSON, date: 'yesterday' },
      { ...PERSON, reason: 'ok' },
      { ...PERSON, reason: '   ' },
    ]) {
      const r = contrast(css, { pairs: [{ foreground: '--fg', background: '--bg', min: 2.5, loweredBy }] });
      assert.equal(r.code, 2, `${JSON.stringify(loweredBy)}\n${r.all}`);
    }
  });
  test('twin: raising needs no record', () => {
    assert.equal(contrast(':root { --bg: #fff; --fg: #595959 }', { pairs: [{ foreground: '--fg', background: '--bg', min: 7 }] }).code, 0);
    assert.equal(contrast(':root { --bg: #fff; --fg: #767676 }', { pairs: [{ foreground: '--fg', background: '--bg', min: 7 }] }).code, 1);
  });
  const palette = (separation) => ({
    tokens: { light: { '--bg': '#ffffff', '--fg': '#1b1b1f', '--a': '#0c8462', '--b': '#0c8463' } },
    pairs: [{ foreground: '--fg', background: '--bg' }],
    states: { success: { solid: '--a', cue: { icon: 'check' } }, error: { solid: '--b', cue: { icon: 'cross' } } },
    separation,
  });
  test('the separation limit of the palette check follows the same rule', () => {
    const r = run(PALETTE, null, palette({ min: 0.0001 }));
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /loweredBy/);
    const ok = run(PALETTE, null, palette({ min: 0.0001, loweredBy: PERSON }));
    assert.equal(ok.code, 0, ok.all);
    assert.match(ok.out, /LOWERED {2}separation: 0\.0001 instead of 0\.08, by A\. Designer/);
  });
});

describe('M4: a cue that is only spaces is no cue, and cues are said to be declared', () => {
  const manifest = (icon) => ({
    tokens: { light: { '--bg': '#ffffff', '--fg': '#1b1b1f', '--ok': '#0c8462', '--bad': '#8a1026' } },
    pairs: [{ foreground: '--fg', background: '--bg' }],
    states: { success: { solid: '--ok', cue: { icon: 'check' } }, error: { solid: '--bad', cue: { icon } } },
  });
  test('whitespace is reported as colour alone', () => {
    const r = run(PALETTE, null, manifest('  '));
    assert.equal(r.code, 1, r.all);
    assert.match(r.err, /COLOUR ALONE {2}error has no cue/);
  });
  test('twin: a real cue passes, and the report says the page was not looked at', () => {
    const r = run(PALETTE, null, manifest('cross'));
    assert.equal(r.code, 0, r.all);
    assert.match(r.out, /declared in the manifest, not seen on the page/);
  });
});

describe('M6: the tritan simulation and the translucent "over" are pinned', () => {
  // Brettel, Vienot and Mollon (1997) since 2026-12-31, for linear RGB: blue lies on one side of the plane, yellow on the other.
  const PLANES = [[[1.01277, 0.13548, -0.14826], [-0.01243, 0.86812, 0.14431], [0.07589, 0.80500, 0.11911]], [[0.93678, 0.18979, -0.12657], [0.06154, 0.81526, 0.12320], [-0.37562, 1.12767, 0.24796]]];
  const expected = (hex) => {
    const lin = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16)));
    const rows = PLANES[0.03901 * lin[0] - 0.02788 * lin[1] - 0.01113 * lin[2] >= 0 ? 0 : 1];
    return toHex(rows.map((row) => fromLinear(Math.max(0, Math.min(1, row.reduce((s, k, j) => s + k * lin[j], 0))))));
  };
  for (const hex of ['#0000ff', '#ffff00', '#3a7f2c', '#c14b42']) {
    test(`tritan ${hex} matches the published matrices`, () => assert.equal(simulate(hex, 'tritan'), expected(hex)));
  }
  test('twin: typical vision leaves a colour as it is', () => assert.equal(simulate('#3a7f2c', 'typical'), '#3a7f2c'));
  test('a translucent "over" is refused, an opaque one is used', () => {
    const tokens = new Map([['--fg', '#000'], ['--veil', 'rgb(255 255 255 / 0.5)'], ['--glass', 'rgb(0 0 0 / 0.5)'], ['--page', '#fff']]);
    assert.match(measurePair(tokens, { foreground: '--fg', background: '--veil', over: '--glass' }).error, /translucent too/);
    assert.ok(measurePair(tokens, { foreground: '--fg', background: '--veil', over: '--page' }).ratio > 20);
  });
});

describe('M7: EN 301 549 V3.2.1 has no clause for criteria new in WCAG 2.2', () => {
  const text = fs.readFileSync(path.join(PLUGIN, 'agents', 'accessibility-engineer.md'), 'utf8');
  const section = text.slice(text.indexOf('## EN 301 549 mapping'));
  test('the mapping names every criterion that has no clause', () => {
    for (const sc of ['2.4.11', '2.4.12', '2.4.13', '2.5.7', '2.5.8', '3.2.6', '3.3.7', '3.3.8', '3.3.9']) assert.ok(section.includes(sc), sc);
    assert.match(section, /no clause in V3\.2\.1/);
  });
  test('twin: the mapping of a WCAG 2.1 criterion is kept', () => {
    assert.match(section, /1\.4\.3 → clause 9\.1\.4\.3/);
  });
});

describe('L3: the generator leaves nothing behind when its own check fails', () => {
  const out = (name) => path.join(dir, name);
  test('two states given the same colour write no file', () => {
    const r = spawnSync(process.execPath, [GENERATE, '--seed', '#0b5fff', '--state', 'error=#ff0000', '--state', 'success=#ff0000', '--strategy', 'conventional', '--out', out('rejected')], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(fs.existsSync(path.join(out('rejected'), 'palette.css')), false);
    assert.match(r.stderr, /nothing was written/i);
  });
  test('twin: a palette that passes is written', () => {
    const r = spawnSync(process.execPath, [GENERATE, '--seed', '#0b5fff', '--strategy', 'conventional', '--out', out('kept')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(fs.existsSync(path.join(out('kept'), 'palette.css')));
  });
});

describe('L5: a folder whose name ends in .js does not break the bundle gate', () => {
  const body = fs.readFileSync(path.join(PLUGIN, 'agents', 'frontend-performance-engineer.md'), 'utf8');
  const script = /node -e '\n([\s\S]*?)\n' dist\//.exec(body)?.[1];
  test('it is skipped, and the files are measured', () => {
    const d = path.join(dir, 'bundle');
    fs.mkdirSync(path.join(d, 'vendor.js'), { recursive: true });
    fs.writeFileSync(path.join(d, 'vendor.js', 'a.js'), 'console.log(1)');
    fs.writeFileSync(path.join(d, 'main.js'), 'console.log(2)');
    const r = spawnSync(process.execPath, ['-e', script, d], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^2 files/);
  });
});

describe('L6: text coloured inside the glass is measured too', () => {
  const glass = (child) => `.glass { background: #ffffff; color: #1b1b1f; border: 1px solid #767676 }
@supports (backdrop-filter: blur(1px)) { .glass { background: rgb(255 255 255 / 0.72); backdrop-filter: blur(12px) } }
@media (prefers-reduced-transparency: reduce) { .glass { background: #ffffff; backdrop-filter: none } }
${child}`;
  const runGlass = (css, extra = []) => {
    const f = path.join(dir, `g${n += 1}.css`);
    fs.writeFileSync(f, css);
    const r = spawnSync(process.execPath, [GLASS, f, ...extra], { encoding: 'utf8' });
    return { code: r.status, all: r.stdout + r.stderr };
  };
  test('white text set on a child of light glass fails', () => {
    const r = runGlass(glass('.glass p { color: #ffffff }'));
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /\.glass p/);
  });
  test('twin: dark text on a child passes', () => {
    assert.equal(runGlass(glass('.glass p { color: #111111 }')).code, 0);
  });
  test('M5 for glass: --min below 4.5 needs --lowered-by', () => {
    const r = runGlass(glass(''), ['--min', '3']);
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /--lowered-by/);
    const ok = runGlass(glass(''), ['--min', '3', '--lowered-by', 'A. Designer, 2026-12-17, only large text sits on this glass']);
    assert.equal(ok.code, 0, ok.all);
    assert.match(ok.all, /LOWERED {2}3:1 instead of 4\.5:1, by A\. Designer on 2026-12-17/);
    assert.equal(runGlass(glass(''), ['--min', '7']).code, 0);
  });
});
