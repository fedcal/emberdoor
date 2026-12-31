/** The glass recipe and its checker (REQ-CRAFT-030 to -033). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'apply-visual-style');
const SCRIPT = path.join(SKILL, 'scripts', 'check-glass.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-glass-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const run = (...args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' }); return { code: r.status, all: r.stdout + r.stderr }; };
const runCss = (css) => { const f = path.join(dir, `g${n += 1}.css`); fs.writeFileSync(f, css); return run(f); };

describe('text on a tint, over the worst background', () => {
  test('a faint white tint with dark text fails over black and names the opacity that passes', () => {
    const r = run('--tint', 'rgb(255 255 255 / .2)', '--text', '#111111');
    assert.equal(r.code, 1);
    const alpha = Number(/smallest opacity that passes: (0\.\d+)/.exec(r.all)?.[1]);
    assert.ok(alpha > 0.2 && alpha < 1);
    assert.equal(run('--tint', `rgb(255 255 255 / ${alpha})`, '--text', '#111111').code, 0);
    assert.equal(run('--tint', `rgb(255 255 255 / ${alpha - 0.02})`, '--text', '#111111').code, 1);
  });
  test('a ratio known by hand: half white over black is #808080 and black text on it is 5.3:1', () => {
    assert.match(run('--tint', 'rgb(255 255 255 / .50196)', '--text', '#000000').all, /5\.31:1/);
  });
  test('a text colour that some background can match exactly is 1:1, though both ends look fine', () => {
    // Over black the tint is dark, over white it is light; a background in between gives the text colour itself.
    const r = run('--tint', 'rgb(128 128 128 / .1)', '--text', '#777777');
    assert.equal(r.code, 1);
    assert.match(r.all, /1\.00:1/);
  });
  test('a tint that cannot carry the text at any opacity says so', () => {
    const r = run('--tint', 'rgb(120 120 120 / .5)', '--text', '#808080');
    assert.equal(r.code, 1);
    assert.match(r.all, /no opacity/);
  });
  test('known backgrounds narrow the range', () => {
    assert.equal(run('--tint', 'rgb(255 255 255 / .2)', '--text', '#111111', '--over', '#dddddd,#ffffff').code, 0);
  });
  test('unreadable or missing input exits 2', () => {
    assert.equal(run('--tint', 'frosted', '--text', '#111').code, 2);
    assert.equal(run('--tint', 'rgb(255 255 255 / .5)').code, 2);
    assert.equal(run().code, 2);
    assert.equal(run(path.join(dir, 'missing.css')).code, 2);
  });
});

const layers = (css, ...flags) => { const f = path.join(dir, `l${n += 1}.css`); fs.writeFileSync(f, css); const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'check-layers.mjs'), f, ...flags], { encoding: 'utf8' }); return { code: r.status, all: r.stdout + r.stderr }; };
const safe = `:root{--tint:rgb(255 255 255 / .8);--solid:#fff;--fg:#111}
.glass{background-color:var(--solid);color:var(--fg);border:1px solid #666}
@supports (backdrop-filter: blur(1px)){.glass{background-color:var(--tint);backdrop-filter:blur(12px)}}
@media (prefers-reduced-transparency: reduce){.glass{background-color:var(--solid);backdrop-filter:none}}`;

describe('the stylesheet obeys the person', () => {
  test('a complete rule passes', () => { const r = runCss(safe); assert.equal(r.code, 0, r.all); });
  for (const [what, css, why] of [
    ['blur outside @supports', safe.replace('@supports (backdrop-filter: blur(1px)){', '@layer x{'), /@supports/],
    ['no reduced-transparency rule', safe.replace('prefers-reduced-transparency', 'prefers-reduced-data'), /prefers-reduced-transparency/],
    ['a reduced-transparency rule that keeps the blur', safe.replace('background-color:var(--solid);backdrop-filter:none', 'opacity:1'), /prefers-reduced-transparency/],
    ['no border for forced colours', safe.replace('border:1px solid #666', 'box-shadow:0 0 4px #000'), /border/],
    ['movement with no reduced-motion rule', `${safe} .glass{transition:transform .3s}`, /prefers-reduced-motion/],
    ['a tint that is too thin', safe.replace('/ .8', '/ .1'), /smallest opacity/],
  ]) test(what, () => { const r = runCss(css); assert.equal(r.code, 1, r.all); assert.match(r.all, why); });

  test('no glass in the file is not a pass, and neither is a tint it cannot resolve', () => {
    assert.equal(runCss('.card{color:#000}').code, 2);
    const r = runCss(safe.replace('--tint:rgb(255 255 255 / .8);', ''));
    assert.equal(r.code, 2, r.all);
  });
  test('each theme is measured', () => {
    const r = runCss(`${safe} [data-theme='dark']{--fg:#eeeeee}`);
    assert.equal(r.code, 1);
    assert.match(r.all, /\[dark\]/);
  });
});

describe('recipes', () => {
  const files = fs.readdirSync(path.join(SKILL, 'references')).filter((f) => f.startsWith('recipe-'));
  test('there is one for glass', () => assert.ok(files.includes('recipe-glassmorphism.md')));
  for (const f of files) {
    const text = fs.readFileSync(path.join(SKILL, 'references', f), 'utf8').replace(/\r\n/g, '\n');
    test(`${f} has every part a recipe owes`, () => {
      for (const h of ['When to use it', 'When not to use it', 'Beside the plain version', 'Tokens', 'Code', 'Fallbacks', 'Cost', 'Check']) assert.match(text, new RegExp(`^## ${h}$`, 'm'), h);
    });
    test(`the code of ${f} passes its own check`, () => {
      const css = [...text.matchAll(/```css\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n');
      const r = f.includes('glass') ? runCss(css) : layers(css, ...(f.includes('dark-first') ? ['--dark-first'] : []));
      assert.equal(r.code, 0, r.all);
    });
  }
});
