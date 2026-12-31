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
    const more = ':root{--ring:0 0 0 1px #0003}.d{border:1px solid #111;box-shadow:var(--elevation-raised), var(--ring)}.a:focus-visible{box-shadow:0 0 0 3px #06f}.b{transition:background-color var(--duration-fast) var(--easing-standard)}.c{transition:transform var(--duration-slow) var(--easing-standard)}@media (prefers-reduced-motion: reduce){:root{--duration-slow:0ms}}';
    const r = run('check-layers.mjs', [put('t.css', layered + more)]);
    assert.equal(r.code, 0, r.all);
  });
  test('levels that are not there are not a pass', () => assert.equal(run('check-layers.mjs', [put('e.css', '.a{color:#111}')]).code, 2));
});

describe('layers and dark first, measured like glass (Q185)', () => {
  const both = [['layered-elevation', layered, []], ['dark-first', dark, ['--dark-first']]];
  test('the recipes print the contrast that the check measures, text and edge of a control', () => {
    for (const [name, css, flags] of both) {
      const r = run('check-layers.mjs', [put('m.css', css), ...flags]);
      assert.equal(r.code, 0, r.all);
      const text = page(`references/recipe-${name}.md`);
      const ratios = [...r.all.matchAll(/: (\d+\.\d+):1, needs/g)].map((m) => m[1]);
      assert.ok(ratios.length >= 10 && /needs 3:1 \[WCAG 2\.2 SC 1\.4\.11\]/.test(r.all), r.all);
      for (const ratio of ratios) assert.ok(text.includes(`${ratio}:1`), `${name} does not print ${ratio}:1`);
      for (const h of ['## Contrast, measured', '## Limits']) assert.ok(text.includes(h), `${name}: ${h}`);
    }
  });
  for (const [what, add, why] of [
    ['text of a rule on its own surface', '.card{color:#9a9da3}', /\[default\] \.card: 2\.\d+:1, needs 4\.5:1/],
    ['text inside a surface, in the dark theme only', '.dialog p{color:#5a5e66}', /\[dark\] \.dialog p: \d\.\d+:1, needs 4\.5:1/],
    ['a control whose edge is that of a card', 'input{background-color:var(--color-surface-raised);border:1px solid var(--color-border-subtle)}', /\[default\] input: the edge is .*needs 3:1 \[WCAG 2\.2 SC 1\.4\.11\]/],
    ['a fourth height with a shadow', ':root{--elevation-a:0 0 1px #000;--elevation-b:0 0 1px #000}.a,.b{border:1px solid #000}.a{box-shadow:var(--elevation-a)}.b{box-shadow:var(--elevation-b)}', /4 heights cast a shadow.*Emberdoor's own limit is 3/],
  ]) test(`finding: ${what}`, () => { const r = run('check-layers.mjs', [put('x.css', layered + add)]); assert.equal(r.code, 1, r.all); assert.match(r.err, why); });
  test('a button that differs by its fill, and one that is disabled, need no edge', () => {
    const r = run('check-layers.mjs', [put('b.css', `${layered}.button{background-color:#0b57d0;color:#fff;border:1px solid transparent}input:disabled{border:1px solid var(--color-border-subtle)}`)]);
    assert.equal(r.code, 1, 'the same blue is too dark for the dark theme');
    assert.doesNotMatch(r.err, /\[default\] \.button|input/);
  });
  test('text with no surface of its own, and a surface that is a picture, are named and not passed', () => {
    const r = run('check-layers.mjs', [put('u.css', `${layered}.hint{color:#777}.hero{background:linear-gradient(#000,#fff);color:#fff}`)]);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT MEASURED .*\.hint.*no surface/);
    assert.match(r.err, /NOT MEASURED .*\.hero.*linear-gradient/);
  });
  test('a rule under @media is measured in that condition', () => {
    for (const [add, code, why] of [
      ['@media (prefers-color-scheme: dark){.card{background-color:#000;color:#333}}', 1, /prefers-color-scheme: dark.*\.card: 1\.\d+:1/],
      ['@media (min-width: 600px){.dialog p{color:#9a9da3}}', 1, /min-width: 600px.*\.dialog p: /],
      ['@media (prefers-color-scheme: dark){.card{color:var(--color-text-default)}}', 0, null],
    ]) {
      const r = run('check-layers.mjs', [put('q.css', layered + add)]);
      assert.equal(r.code, code, r.all);
      if (why) assert.match(r.err, why);
    }
  });
  test('opacity changes the contrast, so it is named', () => {
    const r = run('check-layers.mjs', [put('o.css', `${layered}.card p{color:var(--color-text-default);opacity:.4}`)]);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT MEASURED .*\.card p.*opacity/);
  });
  test('glass: a colour under a colour scheme is not passed over', () => {
    const r = run('check-glass.mjs', [put('g.css', `${cssOf('glassmorphism')}@media (prefers-color-scheme: dark){.glass{color:#777}}`)]);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT MEASURED .*\.glass.*prefers-color-scheme/);
  });
  test('a second text token goes on every height', () => {
    const r = run('check-layers.mjs', [put('t2.css', `${layered}:root{--color-text-muted:#8a8d92}.hint{color:var(--color-text-muted)}`), '--text', '--color-text-default,--color-text-muted']);
    assert.equal(r.code, 1, r.all);
    assert.match(r.err, /--color-text-muted on --color-surface-raised/);
  });
  test('the other styles say why they are refused, and that these two were asked for', () => assert.match(page('references/refused-styles.md'), /Layered elevation and dark first were named by the maintainer/));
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
