/**
 * check-token-contrast.mjs, run as a process on fixtures (REQ-CRAFT-100 to -107).
 *
 * Every defect pinned here made the checker exit 0 on input it should have failed or could not
 * measure, so each test asserts the exit code first: 0 clean, 1 findings, 2 could not measure.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-tokens', 'scripts', 'check-token-contrast.mjs');
const { contrastRatio, parseCssColor } = await import('../skills/design-tokens/scripts/check-token-contrast.mjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-contrast-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;

const TEXT_PAIR = { pairs: [{ foreground: '--fg', background: '--bg' }] };

/** Writes a stylesheet and a manifest, runs the script, returns { code, out, err, json }. */
function run(css, { manifest = TEXT_PAIR, ext = 'css', args = [], script = SCRIPT } = {}) {
  const base = path.join(dir, `case-${n += 1}`);
  fs.mkdirSync(base);
  const file = path.join(base, `tokens.${ext}`);
  const man = path.join(base, 'm.json');
  const report = path.join(base, 'report.json');
  if (css !== null) fs.writeFileSync(file, css);
  fs.writeFileSync(man, typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
  const r = spawnSync(process.execPath, [script, file, '--manifest', man, '--json', report, ...args], { encoding: 'utf8' });
  const json = fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, 'utf8')) : null;
  return { code: r.status, out: r.stdout, err: r.stderr, json };
}

describe('token contrast: published reference values', () => {
  // Black on white is 21:1 by the definition of contrast ratio in WCAG 2.2.
  test('black on white is 21:1 and a colour on itself is 1:1', () => {
    assert.ok(Math.abs(contrastRatio([0, 0, 0], [255, 255, 255]) - 21) < 1e-9);
    assert.equal(contrastRatio([18, 52, 86], [18, 52, 86]), 1);
  });
  test('the order of the two colours does not matter', () => {
    assert.equal(contrastRatio([59, 111, 212], [255, 255, 255]), contrastRatio([255, 255, 255], [59, 111, 212]));
  });
});

describe('token contrast: copied alone into a project', () => {
  test('the one file runs outside the plugin, as references/contrast-validation.md promises', () => {
    const alone = path.join(dir, 'alone.mjs');
    fs.copyFileSync(SCRIPT, alone);
    const r = run(':root{--fg:#000;--bg:#fff}', { script: alone });
    assert.equal(r.code, 0, r.err);
  });
});

describe('token contrast: what used to pass without being measured', () => {
  test('a ratio just under the limit fails; it is not rounded up first (Understanding SC 1.4.3)', () => {
    // #6c7b67 on white is 4.4999996:1.
    const r = run(':root{--bg:#ffffff;--fg:#6c7b67}');
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.err, /4\.49/, 'the printed ratio must not read as the limit');
  });

  test('a translucent text colour is composited over its background', () => {
    const r = run(':root{--bg:#ffffff;--fg:rgb(0 0 0 / .3)}');
    assert.equal(r.code, 1, r.out + r.err);
    assert.ok(r.json.results[0].ratio < 2.2, `ratio was ${r.json.results[0].ratio}`);
  });

  test('a translucent background is not measured unless the pair names what is under it', () => {
    const css = ':root{--page:#000000;--bg:rgb(255 255 255 / .1);--fg:#ffffff}';
    assert.equal(run(css).code, 2);
    const named = run(css, { manifest: { pairs: [{ foreground: '--fg', background: '--bg', over: '--page' }] } });
    assert.equal(named.code, 0, named.err);
  });

  test('no pairs is could-not-measure', () => {
    for (const manifest of [{ pairs: [] }, {}]) {
      const r = run(':root{--bg:#fff;--fg:#000}', { manifest });
      assert.equal(r.code, 2);
      assert.match(r.err, /no pairs/i);
    }
  });

  test('an unknown --theme is could-not-measure and lists the themes that exist', () => {
    const r = run(":root{--bg:#fff;--fg:#000}[data-theme='dark']{--bg:#000;--fg:#fff}", { args: ['--theme', 'drak'] });
    assert.equal(r.code, 2);
    assert.match(r.err, /dark/);
  });

  test('a missing file, a malformed manifest, an undefined token and an unreadable colour exit 2', () => {
    assert.equal(run(null).code, 2);
    assert.equal(run(':root{--bg:#fff;--fg:#000}', { manifest: '{' }).code, 2);
    assert.equal(run(':root{--bg:#fff}').code, 2);
    assert.equal(run(':root{--bg:#fff;--fg:color-mix(in oklch, red, blue)}').code, 2);
  });

  test('a failing pair wins over one that could not be measured, and both are reported', () => {
    const r = run(':root{--bg:#fff;--fg:#eee;--x:nonsense}', { manifest: { pairs: [{ foreground: '--fg', background: '--bg' }, { foreground: '--x', background: '--bg' }] } });
    assert.equal(r.code, 1);
    assert.match(r.err, /--x/);
  });
});

describe('token contrast: it runs wherever it is', () => {
  const failing = ':root{--bg:#fff;--fg:#eee}';
  test('from a path with a space', () => {
    const d = path.join(dir, 'with space');
    fs.mkdirSync(d);
    fs.copyFileSync(SCRIPT, path.join(d, 'check.mjs'));
    assert.equal(run(failing, { script: path.join(d, 'check.mjs') }).code, 1);
  });
  test('through a symbolic link', { skip: process.platform === 'win32' }, () => {
    const link = path.join(dir, 'link.mjs');
    fs.symlinkSync(SCRIPT, link);
    assert.equal(run(failing, { script: link }).code, 1);
  });
});

describe('token contrast: themes', () => {
  const light = '--bg:#ffffff;--fg:#eeeeee';
  const dark = '--bg:#000000;--fg:#eeeeee';

  test('a dark block in a media query does not replace the light values', () => {
    const r = run(`:root{${light}} @media (prefers-color-scheme: dark){:root{${dark}}}`);
    assert.equal(r.code, 1, r.out);
    const byTheme = Object.fromEntries(r.json.results.map((x) => [x.theme, x.status]));
    assert.equal(byTheme.default, 'fail');
    assert.equal(byTheme['(prefers-color-scheme: dark)'], 'pass');
  });

  test(":root:not([data-theme='light']) is not the light theme", () => {
    const r = run(`:root,[data-theme='light']{${light}} @media (prefers-color-scheme: dark){:root:not([data-theme='light']){${dark}}}`);
    assert.equal(r.code, 1);
    assert.equal(r.json.results.find((x) => x.theme === 'light').status, 'fail');
  });

  test('tokens in @layer and in a Tailwind @theme block belong to the default theme', () => {
    assert.equal(run(`@layer base{:root{${light}}}`).code, 1);
    assert.equal(run(`@theme{${light}}`).code, 1);
  });

  test('a media query nested inside :root is read as a theme too', () => {
    const r = run(`:root{${dark};@media (prefers-color-scheme: light){${light}}}`);
    assert.equal(r.code, 1);
    assert.equal(r.json.results.find((x) => x.theme === 'default').status, 'pass');
  });
});

describe('token contrast: how other stacks name a theme', () => {
  const css = (sel) => `:root{--bg:#ffffff;--fg:#000000} ${sel}{--bg:#000000;--fg:#222222}`;
  for (const sel of ['.dark', 'html.dark', ':root.theme-dark', "[data-bs-theme='dark']", ':root[data-mode="dark"]', '[data-color-scheme=dark]']) {
    test(`${sel} is measured`, () => assert.equal(run(css(sel)).code, 1));
  }
  test('a scope that sets colour tokens and is not read as a theme is named', () => {
    const r = run(':root{--bg:#fff;--fg:#000} .card{--shade:#111}');
    assert.equal(r.code, 0);
    assert.match(r.out, /not read as a theme: \.card/);
  });
  test('a scope that sets a token of a pair is measured, not only named (review M3)', () => {
    const r = run(':root{--bg:#fff;--fg:#000} .card{--bg:#111}');
    assert.equal(r.code, 1, r.err);
    assert.match(r.err, /\[scope \.card\]/);
  });
});

describe('token contrast: syntax', () => {
  test('a commented-out SCSS line is not a token, and // inside url() is kept', () => {
    const r = run(':root{--bg:#fff;--img:url(https://example.test/a.png);--fg:#eee;\n// --fg: #000;\n}', { ext: 'scss' });
    assert.equal(r.code, 1, r.out);
  });

  test('oklch(), oklab(), hsl with units and named colours are read', () => {
    // CSS Color 4 gives rebeccapurple as #663399.
    assert.deepEqual(parseCssColor('rebeccapurple').rgb, [102, 51, 153]);
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.6);
    assert.ok(near(parseCssColor('hsl(0.5turn 100% 50%)').rgb, [0, 255, 255]));
    assert.ok(near(parseCssColor('oklch(1 0 0)').rgb, [255, 255, 255]));
    assert.ok(near(parseCssColor('oklab(0% 0 0)').rgb, [0, 0, 0]));
    // sRGB red is oklch(0.62796 0.25768 29.2339) in the CSS Color 4 conversion code.
    assert.ok(near(parseCssColor('oklch(62.796% 0.25768 29.2339)').rgb, [255, 0, 0]));
    assert.equal(parseCssColor('#ff000080').alpha.toFixed(2), '0.50');
    assert.equal(parseCssColor('rgb(1 2)'), null);
  });

  test('a colour outside sRGB is not measured: its contrast depends on the screen', () => {
    const r = run(':root{--bg:#fff;--fg:oklch(0.7 0.4 150)}');
    assert.equal(r.code, 2);
    assert.match(r.err, /sRGB/);
  });

  test('a var() fallback that is itself a function is read', () => {
    assert.equal(run(':root{--bg:#fff;--fg:var(--missing, rgb(0, 0, 0))}').code, 0);
  });
});

describe('token contrast: --complete', () => {
  const css = ":root,[data-theme='light']{--color-text-default:#000;--color-text-muted:#555;--color-bg:#fff;--color-brand:#123456}[data-theme='dark']{--color-text-default:#fff;--color-bg:#000}";
  const pairs = [{ foreground: '--color-text-default', background: '--color-bg' }];
  test('names a colour token that a theme does not set', () => {
    const r = run(css, { manifest: { pairs }, args: ['--complete'] });
    assert.equal(r.code, 1);
    assert.match(r.err, /\[dark\].*--color-text-muted/);
  });
  test('a token declared theme-independent is not a finding', () => {
    const r = run(css, { manifest: { pairs, themeIndependent: ['--color-brand', '--color-text-mut*'] }, args: ['--complete'] });
    assert.equal(r.code, 0, r.err);
  });
  test('with one theme only there is nothing to compare: exit 2', () => {
    assert.equal(run(':root{--color-text-default:#000;--color-bg:#fff}', { manifest: { pairs }, args: ['--complete'] }).code, 2);
  });
});
