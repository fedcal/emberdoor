/** Target size and reflow on a rendered page, the dark version and pages that leave (REQ-CRAFT-043, -044, issue 349). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../skills/check-rendered-page/scripts/browser.mjs';
import { main, parseArgs } from '../skills/check-rendered-page/scripts/check-page.mjs';
import { clean } from '../skills/check-rendered-page/scripts/judge.mjs';
import { exceptionOf, judgeTargets } from '../skills/check-rendered-page/scripts/targets.mjs';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mobile');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-targets-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const run = async (file, ...args) => {
  const out = path.join(dir, `r${n += 1}`);
  const lines = [];
  const code = await main([file, '--out', out, ...args], { log: (l) => lines.push(l), error: (l) => lines.push(l) });
  const report = path.join(out, 'report.json');
  return { code, all: lines.join('\n'), report: fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, 'utf8')) : null };
};
const page = (body, head = '') => { const f = path.join(dir, `p${n += 1}`, 'page.html'); fs.mkdirSync(path.dirname(f)); fs.writeFileSync(f, `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>t</title>${head}<body>${body}</body></html>`); return f; };
const skip = findBrowser({}).error ? 'no browser on this machine' : false;

describe('judging targets, with no browser', () => {
  const t = (over = {}) => ({ w: 20, h: 20, tag: 'button', disabled: false, el: 'button#x', text: 'x', allowed: null, spaced: false, inline: false, untouched: false, label: 0, ...over });
  test('each exception of the criterion has its name, and a target with none is a finding', () => {
    assert.equal(exceptionOf(t()), null);
    for (const [over, why] of [[{ spaced: true }, /^spacing/], [{ inline: true }, /^inline/], [{ label: 30 }, /^equivalent/], [{ untouched: true }, /^user agent/], [{ allowed: "--allow '.map=essential'" }, /^claimed.*essential/]]) assert.match(exceptionOf(t(over)), why);
    assert.equal(exceptionOf(t({ label: 20 })), null, 'a label that is small too excuses nothing');
  });
  test('24 px passes, 23.9 does not, and one side is enough to fail', () => {
    assert.equal(judgeTargets([t({ w: 24, h: 24 })], clean).findings.length, 0);
    assert.equal(judgeTargets([t({ w: 23.9, h: 24 })], clean).findings.length, 1);
    assert.equal(judgeTargets([t({ w: 200, h: 18 })], clean).findings.length, 1);
  });
  test('44 px is advice and never a finding; a disabled or hidden target is not judged', () => {
    const r = judgeTargets([t({ w: 60, h: 30 }), t({ disabled: true }), null], clean);
    assert.deepEqual([r.measured, r.findings.length, r.advice.length], [1, 0, 1]);
    assert.match(r.advice[0], /2\.5\.5 \(AAA\).*60 x 30/);
  });
  test('--targets needs a phone width', () => {
    assert.throws(() => parseArgs(['p.html', '--targets', '--widths', '1440']), /--widths 320,390/);
    assert.equal(parseArgs(['p.html', '--targets']).targets, true);
    assert.throws(() => parseArgs(['p.html', '--stay', '500']), /up to 120/);
  });
});

describe('on a rendered page', { skip }, () => {
  test('the target of 20 px is a finding with its size; each exception is listed with its reason', async () => {
    const r = await run(path.join(FIXTURES, 'targets.html'), '--widths', '390', '--targets', '--allow', '.map=essential: the pins lie where the places are');
    assert.equal(r.code, 1, r.all);
    const found = r.report.findings.filter((f) => f.kind === 'target-size').map((f) => f.element);
    assert.deepEqual(found, ['button#close', 'button#next']);
    assert.match(r.all, /button#close: "x" is 20 x 20 CSS px, under 24 x 24/);
    for (const why of [/button#alone: .*spacing/, /a#inline: .*inline/, /button#pin: .*claimed.*essential/, /input#labelled: .*(equivalent|spacing)/]) assert.match(r.all, why);
    assert.doesNotMatch(r.all, /button#off/);
    assert.match(r.all, /advice: \d+ target\(s\).*under 44 x 44/);
    assert.equal(r.report.widths[0].targets.findings, 2);
  });
  test('an icon button beside words is not excused by the words', async () => {
    const r = await run(page('<p>Remove this <button style="width:18px;height:18px;padding:0" id="a">x</button><button style="width:18px;height:18px;padding:0" id="b">y</button> now</p>'), '--widths', '390', '--targets');
    assert.equal(r.code, 1, r.all);
    assert.equal(r.report.findings.length, 2, r.all);
  });
  test('without --targets nothing is said about them', async () => {
    const r = await run(path.join(FIXTURES, 'targets.html'), '--widths', '390');
    assert.equal(r.code, 0, r.all);
    assert.equal(r.report.widths[0].targets, undefined);
  });
  test('at 320 px the element that makes the page scroll sideways is named, at 390 the page is clean', async () => {
    const r = await run(path.join(FIXTURES, 'sideways.html'), '--widths', '320,390');
    assert.equal(r.code, 1, r.all);
    assert.deepEqual(r.report.findings.map((f) => [f.kind, f.element, f.widths]), [['sideways-scroll', 'div#offer', ['width 320']]]);
    assert.deepEqual(r.report.widths[0].reflow, { window: 320, page: 360, causes: [{ element: 'div#offer', claimed: false }] });
    assert.deepEqual(r.report.widths[1].reflow.causes, []);
  });
  test('content that needs two dimensions is a claimed exception, with its reason', async () => {
    const r = await run(path.join(FIXTURES, 'sideways.html'), '--widths', '320', '--allow', '#offer=a floor plan, which needs both directions');
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /excused {2}sideways-scroll {2}div#offer: .*floor plan/);
  });
  test('--dark opens the dark version: a defect that only it has is found', async () => {
    const file = page('<p>Always here</p><p id="p">Words to read</p>', '<style>@media (prefers-color-scheme: dark){#p{opacity:0}}</style>');
    assert.equal((await run(file, '--widths', '390')).code, 0);
    const r = await run(file, '--widths', '390', '--dark');
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /hidden-text .*p#p/);
  });
  test('a page that sends the visitor on: a refresh tag is a finding, a timer is seen with --stay', async () => {
    const tag = await run(page('<p>Words</p>', '<meta http-equiv="Refresh" content="60; url=/next">'), '--widths', '390');
    assert.equal(tag.code, 1, tag.all);
    assert.match(tag.all, /timed-redirect .*60; url=\/next/);
    const timer = page('<p>Words</p><script>setTimeout(() => { location.href = "other.html"; }, 6000)</script>');
    fs.writeFileSync(path.join(path.dirname(timer), 'other.html'), '<p>Another page</p>');
    const r = await run(timer, '--widths', '390', '--stay', '8');
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /the page was replaced while it was measured/);
  });
});

describe('a page that scrolls inside itself', { skip }, () => {
  const app320 = (body, css = '') => page(body, `<style>body{margin:0}main{overflow:auto;height:100vh}${css}</style>`);
  test('a wide block in the scrolling main at 320 px is found, with its name and how far it reaches', async () => {
    const r = await run(app320('<main id="app"><p>Some text</p><div id="wide" style="width:900px;height:40px">wide</div></main>'), '--widths', '320');
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /sideways-scroll.*div#wide: the scrolling area main#app is 900 px wide in a 320 px window/);
    assert.deepEqual(r.report.widths[0].reflow.causes.map((c) => c.element), ['div#wide']);
  });
  test('--allow, a table in its own strip, a carousel and content that fits are no finding', async () => {
    const r = await run(app320('<main id="app"><p>Some text</p><div id="strip"><table><tr><td><div style="width:900px">cell</div></td></tr></table></div><div id="rail"><div style="width:900px;height:60vh">slide</div></div></main>', '#strip,#rail{overflow-x:auto}#rail{scroll-snap-type:x mandatory}'), '--widths', '320');
    assert.equal(r.code, 0, r.all);
    const allowed = await run(app320('<main id="app"><p>Text</p><div id="wide" style="width:900px">wide</div></main>'), '--widths', '320', '--allow', '#wide=a map');
    assert.equal(allowed.code, 0, allowed.all);
    assert.match(allowed.all, /excused {2}sideways-scroll.*a map/);
  });
  test('running text in a low scrolling box is found, and a row of slides that each fit is excused', async () => {
    const words = 'Seventy-seven characters of plain text that one person has to read on a phone.';
    const box = await run(page(`<main><p>Text</p><div id="terms" style="height:300px;overflow:auto"><p id="prose" style="width:900px">${words}</p></div></main>`), '--widths', '320');
    assert.equal(box.code, 1, box.all);
    assert.match(box.all, /sideways-scroll.*p#prose/);
    const slides = await run(page('<main><p>Text</p><div id="rail" style="height:90vh;overflow-x:auto"><div id="track" style="display:flex;width:900px">' + '<div style="width:300px">One slide</div>'.repeat(3) + '</div></div></main>'), '--widths', '320');
    assert.equal(slides.code, 0, slides.all);
    assert.match(slides.all, /excused {2}sideways-scroll.*parts side by side that each fit/);
  });
  test('--dark says that contrast is not measured', async () => {
    const f = page('<main><p>Some text</p></main>');
    assert.match((await run(f, '--widths', '390', '--dark')).all, /note {2}the contrast of the dark version is not measured.*check-token-contrast\.mjs/);
  });
});
