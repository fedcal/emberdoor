/** The cost of blur, the further recipes, the refused styles and the comparison (REQ-CRAFT-034 to -037, -120). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../skills/check-rendered-page/scripts/browser.mjs';
import { drawingTimes, overBudget, summary } from '../skills/apply-visual-style/scripts/measure-blur.mjs';
import { readRecipes, readRefused } from '../skills/apply-visual-style/scripts/compare-styles.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.join(HERE, '..', 'skills', 'apply-visual-style');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-style-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const put = (name, text) => { const f = path.join(dir, `${n += 1}-${name}`); fs.writeFileSync(f, text); return f; };
const run = (script, args, env = {}) => { const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', script), ...args], { encoding: 'utf8', timeout: 110_000, env: { ...process.env, ...env } }); return { code: r.status, all: r.stdout + r.stderr, err: r.stderr }; };
const page = (rel) => fs.readFileSync(path.join(SKILL, rel), 'utf8').replace(/\r\n/g, '\n');
const cssOf = (recipe) => [...page(`references/recipe-${recipe}.md`).matchAll(/```css\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n');
const scrollPage = () => put('page.html', fs.readFileSync(path.join(HERE, 'fixtures', 'style', 'scroll-page.html'), 'utf8').replace('/* RECIPE */', cssOf('glassmorphism')));
const skip = findBrowser({}).error ? 'no browser on this machine' : false;

describe('the cost of blur', () => {
  test('frame times with and without it, the area and the nesting are measured on a slowed processor', { skip }, () => {
    const out = path.join(dir, 'blur.json');
    const r = run('measure-blur.mjs', [scrollPage(), '--slow', '4', '--frames', '30', '--json', out]);
    assert.equal(r.code, 0, r.all);
    const m = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.equal(m.surfaces.count, 1);
    assert.equal(m.surfaces.nested, 1);
    assert.ok(m.surfaces.area > 390 * 60 && m.surfaces.area < 390 * 70, String(m.surfaces.area));
    for (const side of [m.withBlur, m.without]) for (const part of ['frame', 'drawing']) for (const k of ['median', 'p95']) assert.ok(side[part][k] > 0, `${part}.${k}`);
    assert.match(r.all, /processor time slowed 4 times/);
  });
  test('over the budget is a finding, a budget with no limit is not a budget', { skip }, () => {
    const r = run('measure-blur.mjs', [scrollPage(), '--frames', '20', '--budget', put('b.json', '{"blurredShare":0.01}')]);
    assert.equal(r.code, 1, r.all);
    assert.match(r.err, /FINDING {2}over the budget: 8% of the window is blurred, the budget is 1%/);
    assert.equal(run('measure-blur.mjs', [scrollPage(), '--budget', put('c.json', '{}')]).code, 2);
  });
  test('a browser that does not finish in time is not measured, and the stage is named', { skip }, () => {
    const r = run('measure-blur.mjs', [scrollPage(), '--frames', '1000', '--timeout', '6']);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /could not measure: the 6 s limit was reached while (opening|counting|scrolling)/);
  });
  test('with no browser the surfaces are counted in the CSS and the cost reads not measured', () => {
    const r = run('measure-blur.mjs', [scrollPage(), '--css', put('s.css', '.sheet{backdrop-filter:blur(4px)}')], { EMBERDOOR_BROWSER: '/nonexistent' });
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /2 rule\(s\) blur what is behind them: \.sheet, \.glass/);
    assert.match(r.err, /NOT MEASURED {2}the cost of the blur/);
  });
  test('drawing time belongs to the frame that began before it', () => {
    const e = (name, ts, dur) => ({ name, ts, dur });
    const draw = 'Display::DrawAndSwap';
    const pass = 'SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass';
    assert.deepEqual(drawingTimes([e(pass, 1, 9000), e(draw, 10, 1000), e(pass, 12, 500), e('Other', 13, 7000), e(draw, 20, 2000)]), [1.5, 2]);
    assert.equal(summary([]), null);
  });
  test('each limit of the budget has its own line', () => {
    const side = (p95) => ({ drawing: { p95 } });
    const lines = overBudget({ surfaces: { area: 50, window: 100, nested: 3 }, withBlur: side(9), without: side(1) }, { addedP95Ms: 2, blurredShare: 0.25, nested: 1 });
    assert.equal(lines.length, 3, lines.join());
    assert.deepEqual(overBudget({ surfaces: { area: 5, window: 100, nested: 1 }, withBlur: side(2), without: side(1) }, { addedP95Ms: 2, blurredShare: 0.25, nested: 1 }), []);
  });
  test('the recipe prints what was recorded, with the profile', () => {
    const text = page('references/recipe-glassmorphism.md');
    const record = JSON.parse(page('data/blur-cost.json'));
    assert.ok(record.runs.length >= 2 && record.runs.every((r) => text.includes(`${r.withBlur.frame.median.toFixed(1)} ms`)));
    for (const r of record.runs) for (const v of [r.withBlur.drawing.median, r.without.drawing.median, r.withBlur.drawing.p95, r.without.drawing.p95]) assert.ok(text.includes(`${v.toFixed(2)} ms`), `${r.page}: ${v}`);
    for (const s of [record.machine, record.browser, record.recorded, `slowed ${record.slow} times`]) assert.ok(text.includes(s), s);
  });
});

const layered = cssOf('layered-elevation');
const dark = cssOf('dark-first');
describe('the further recipes', () => {
  test('there are at least two beside glass, and each passes its own check', () => {
    assert.ok(readRecipes().size >= 3);
    const a = run('check-layers.mjs', [put('l.css', layered)]);
    assert.equal(a.code, 0, a.all);
    const b = run('check-layers.mjs', [put('d.css', dark), '--dark-first']);
    assert.equal(b.code, 0, b.all);
  });
  for (const [what, css, why, ...flags] of [
    ['a shadow with no border', layered.replaceAll(/border: 1px solid[^;]*;/g, ''), /\.card: a shadow and no border/],
    ['a shadow written in place', layered.replace('box-shadow: var(--elevation-raised)', 'box-shadow: 0 2px 4px #0003'), /use an elevation token/],
    ['a dark height that is not lighter', layered.replace('#1e2024', '#141518'), /\[dark\] --color-surface-raised is not lighter than --color-surface-default/],
    ['text that does not read on the highest surface', layered.replace('#282b30', '#8a8d92'), /\[dark\] --color-text-default on --color-surface-overlay/],
    ['a time written in place', layered.replace('var(--duration-fast)', '200ms'), /writes a time or a curve in place/],
    ['a curve written in place', layered.replace('var(--easing-standard)', 'ease-out'), /writes a time or a curve in place/],
    ['movement that goes on', layered.replace('transition: none', 'color: inherit'), /prefers-reduced-motion.*level AAA/],
    ['a dark-first product with light base colours', layered, /they are the dark ones/, '--dark-first'],
    ['no light theme', dark.replace("[data-theme='light']", '.unused'), /there is no light theme/, '--dark-first'],
    ['a light theme that forgets a token', dark.replace('--color-text-default: #18191b;', ''), /\[light\] --color-text-default is not set/, '--dark-first'],
    ['no color-scheme', dark.replaceAll(/color-scheme: \w+;/g, ''), /no `color-scheme: dark`/, '--dark-first'],
  ]) test(`finding: ${what}`, () => { const r = run('check-layers.mjs', [put('x.css', css), ...flags]); assert.equal(r.code, 1, r.all); assert.match(r.err, why); });

  test('twins: a focus ring, a fade of colour and a token set to zero are not findings', () => {
    const more = '.a:focus-visible{box-shadow:0 0 0 3px #06f}.b{transition:background-color var(--duration-fast) var(--easing-standard)}.c{transition:transform var(--duration-slow) var(--easing-standard)}@media (prefers-reduced-motion: reduce){:root{--duration-slow:0ms}}';
    const r = run('check-layers.mjs', [put('t.css', layered + more)]);
    assert.equal(r.code, 0, r.all);
  });
  test('levels that are not there are not a pass', () => assert.equal(run('check-layers.mjs', [put('e.css', '.a{color:#111}')]).code, 2));
});

describe('the plain version beside the style asked for', () => {
  test('every recipe is shown with the plain one, and both have the three costs', () => {
    for (const { name } of readRecipes().values()) {
      const r = run('compare-styles.mjs', [name]);
      assert.equal(r.code, 0, r.all);
      assert.match(r.all, /^Plain/, name);
      for (const cost of ['legibility', 'speed', 'upkeep']) assert.equal([...r.all.matchAll(new RegExp(`^ {2}${cost} +\\S`, 'gm'))].length, 2, `${name}: ${cost}`);
    }
  });
  test('each candidate that is no recipe is refused with a reason and an alternative', () => {
    assert.ok(readRefused().size >= 4);
    for (const { name, reason, instead } of readRefused().values()) {
      assert.ok(reason.length > 40 && instead.length > 10, name);
      const r = run('compare-styles.mjs', [name]);
      assert.equal(r.code, 1);
      assert.match(r.err, /^REFUSED/);
    }
    assert.match(readRefused().get('neumorphic').reason, /3:1.*1\.4\.11/);
  });
  test('a style nobody considered is not measured, and is not a pass', () => assert.equal(run('compare-styles.mjs', ['vaporwave']).code, 2));
  test('the skill runs the comparison before it applies anything, and names every recipe', () => {
    const text = page('SKILL.md');
    assert.ok(text.indexOf('compare-styles.mjs') > 0 && text.indexOf('compare-styles.mjs') < text.indexOf('## Step 3'));
    for (const { file } of readRecipes().values()) assert.ok(text.includes(file), file);
  });
});
