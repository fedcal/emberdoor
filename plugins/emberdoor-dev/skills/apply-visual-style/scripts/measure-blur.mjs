#!/usr/bin/env node
// Emberdoor: the paint budget of a page, blur and animation. Scrolls a page with its blur and without it, on a slowed
// processor, and gives for both the time between frames and the work of drawing one, the area blurred and how deep the blurs nest.
// Apache-2.0. Node >= 22, standard library only. The browser is one already on the machine, run without a window.
//
// Usage:
//   node measure-blur.mjs <URL | built.html> [--root dist] [--width 390] [--slow 4] [--budget budget.json]
//        [--css styles.css]... [--browser <path>] [--json report.json] [--frames 120] [--timeout 90]
//
// The time between frames alone would mislead: it stays at 16.7 ms until a machine can no longer keep up, so on a fast
// one 24 nested blurs look free. The work of drawing is read from the browser's own trace. It is processor time spent
// on giving orders to the graphics chip, not the time of the chip, and the slowed processor does not slow it.
//
// budget.json: { "addedP95Ms": 2, "blurredShare": 0.25, "nested": 1,
//                "layoutOrPaint": 0, "running": 3, "animatedShare": 0.25, "endless": 0, "notStoppedByReducedMotion": 0 }.
// A page over it is a finding. There is no default: a limit belongs to the weakest device a product supports, and
// nobody here knows it. The last five are about animation, read by animation-budget.mjs; what it could not read is
// named, and is not a pass.
//
// Without a browser the surfaces are counted in the stylesheets given with --css, or in a local page, and the
// cost reads "not measured".
//
// Exit codes: 0 measured and within the budget, 1 over the budget, 2 not measured or not all read. 1 wins over 2.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { extractDeclarations, isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { findBrowser, launch } from '../../check-rendered-page/scripts/browser.mjs';
import { target } from '../../check-rendered-page/scripts/check-page.mjs';
import { visit } from '../../check-rendered-page/scripts/page.mjs';
import { flat } from '../../../lib/printable.mjs';
import { MOTION_KEYS, judgeMotion, measureMotion, reportMotion } from './animation-budget.mjs';

const BLUR_KEYS = ['addedP95Ms', 'blurredShare', 'nested'];

const ROUNDS = 3;
// A machine that reduces transparency, or asks for more contrast, turns the blur off, and then there is nothing to
// measure. The cost is that of the visitor who sees the blur, so the page is told that nothing of that is asked.
const SEES_THE_BLUR = [{ name: 'prefers-reduced-transparency', value: 'no-preference' }, { name: 'prefers-contrast', value: 'no-preference' }, { name: 'forced-colors', value: 'none' }];

/** Runs in the page: surfaces that blur what is behind them, their area in the window and how deep they nest. */
export function findBlurs() {
  const on = (el) => { const s = getComputedStyle(el); const v = s.backdropFilter || s.webkitBackdropFilter || 'none'; return /blur\(/.test(v) && !/blur\(0(px)?\)/.test(v); };
  const surfaces = [...document.querySelectorAll('*')].filter(on);
  const inWindow = (el) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); };
  const depth = (el) => { let n = 0; for (let e = el; e; e = e.parentElement) if (surfaces.includes(e)) n += 1; return n; };
  return { count: surfaces.length, area: Math.round(surfaces.reduce((sum, el) => sum + inWindow(el), 0)), window: innerWidth * innerHeight, nested: Math.max(0, ...surfaces.map(depth)), scrolls: document.documentElement.scrollHeight - innerHeight };
}

/** Runs in the page: scrolls it for some frames and gives the time between them, in milliseconds. */
export async function scrollFrames({ frames, blur }) {
  const off = document.createElement('style');
  off.textContent = '*, *::before, *::after { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }';
  if (!blur) document.documentElement.append(off);
  const room = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const next = () => new Promise((r) => { requestAnimationFrame(r); });
  for (let i = 0; i < 10; i += 1) await next();
  const times = [];
  let last = await next();
  for (let i = 0; i < frames; i += 1) {
    const at = (i * 24) % (2 * room);
    window.scrollTo({ top: at < room ? at : 2 * room - at, behavior: 'instant' });
    const now = await next();
    times.push(now - last);
    last = now;
  }
  off.remove();
  window.scrollTo({ top: 0, behavior: 'instant' });
  return times;
}

/** Names in the trace of Chromium for drawing one frame: composing it, each layer that needs its own pass, showing it. */
const COMPOSE = 'Display::DrawAndSwap';
const DRAWING = new Set([COMPOSE, 'SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass', 'SkiaOutputSurfaceImplOnGpu::SwapBuffers']);

/** Milliseconds of drawing for each frame: every event belongs to the last frame that began before it. */
export function drawingTimes(events) {
  const mine = events.filter((e) => DRAWING.has(e.name) && e.dur > 0).toSorted((a, b) => a.ts - b.ts);
  const frames = [];
  for (const e of mine) {
    if (e.name === COMPOSE) frames.push(e.dur / 1000);
    else if (frames.length) frames[frames.length - 1] += e.dur / 1000;
  }
  return frames;
}

async function traced(client, work) {
  const events = [];
  let finished;
  const complete = new Promise((r) => { finished = r; });
  const stop = client.on((m) => { if (m.method === 'Tracing.dataCollected') events.push(...m.params.value.filter((e) => DRAWING.has(e.name))); if (m.method === 'Tracing.tracingComplete') finished(); });
  try {
    await client.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['viz', 'gpu'] } });
    const result = await work();
    await client.send('Tracing.end');
    await complete;
    return { result, drawing: drawingTimes(events) };
  } finally { stop(); }
}

export function summary(times) {
  if (!times.length) return null;
  const s = times.toSorted((a, b) => a - b);
  const at = (q) => s[Math.min(s.length - 1, Math.floor(s.length * q))];
  return { median: at(0.5), p95: at(0.95), slow: times.filter((t) => t > 1000 / 30).length / times.length };
}

/** Lines that name what is over the budget. */
export function overBudget({ surfaces, withBlur, without }, budget) {
  const share = surfaces.area / surfaces.window;
  const added = withBlur ? withBlur.drawing.p95 - without.drawing.p95 : 0;
  return [
    budget.addedP95Ms !== undefined && added > budget.addedP95Ms && `the blur adds ${added.toFixed(1)} ms of drawing to the 95th percentile frame, the budget is ${budget.addedP95Ms} ms`,
    budget.blurredShare !== undefined && share > budget.blurredShare && `${Math.round(share * 100)}% of the window is blurred, the budget is ${Math.round(budget.blurredShare * 100)}%`,
    budget.nested !== undefined && surfaces.nested > budget.nested && `blurs are nested ${surfaces.nested} deep, the budget is ${budget.nested}`,
  ].filter(Boolean);
}

/** Selectors that blur in these stylesheets. Used when there is no browser. */
export const blurRules = (css) => [...new Set(extractDeclarations(css).filter((d) => /^(-webkit-)?backdrop-filter$/.test(d.name) && /blur\(/.test(d.value)).map((d) => d.selector))];

function parseArgs(args) {
  const o = { css: [], width: '390', slow: '4', frames: '120', timeout: '90' };
  for (let i = 0; i < args.length; i += 1) {
    if (!args[i].startsWith('--')) { if (o.input) throw new Error('one page at a time'); o.input = args[i]; continue; }
    const name = args[i].slice(2);
    if (!['root', 'width', 'slow', 'budget', 'css', 'browser', 'json', 'frames', 'timeout'].includes(name)) throw new Error(`unknown option ${args[i]}`);
    const value = args[i += 1];
    if (value === undefined) throw new Error(`--${name} needs a value`);
    if (name === 'css') o.css.push(value); else o[name] = value;
  }
  if (!o.input) throw new Error('usage: measure-blur.mjs <URL | built.html> [--root dist] [--width 390] [--slow 4] [--budget budget.json] [--css styles.css]');
  const [width, slow] = [Number(o.width), Number(o.slow)];
  if (!(width >= 200 && width <= 4000) || !(slow >= 1 && slow <= 20)) throw new Error('--width is 200 to 4000, --slow is 1 to 20');
  const [frames, timeout] = [Number(o.frames), Number(o.timeout)];
  if (!Number.isInteger(frames) || frames < 20 || frames > 1000 || !(timeout > 0 && timeout <= 900)) throw new Error('--frames is 20 to 1000, --timeout is a number of seconds, up to 900');
  const budget = o.budget ? JSON.parse(readFileSync(o.budget, 'utf8')) : null;
  const keys = [...BLUR_KEYS, ...MOTION_KEYS];
  // A misspelt key or a limit written as text would judge nothing, and the run would read as a pass.
  const wrong = Object.entries(budget ?? {}).filter(([k, v]) => !keys.includes(k) || !(Number.isFinite(v) && v >= 0)).map(([k]) => `"${k}"`);
  if (wrong.length) throw new Error(`${o.budget}: not a limit: ${wrong.join(', ')}. Each is one of ${keys.join(', ')}, with a number of 0 or more`);
  if (budget && !keys.some((k) => typeof budget[k] === 'number')) throw new Error(`${o.budget} sets no limit: ${keys.join(', ')}`);
  return { ...o, width, slow, budget, frames, timeout };
}

function countOnly(o, why) {
  const texts = [...o.css.map((f) => readFileSync(f, 'utf8')), ...(/^https?:/i.test(o.input) ? [] : [...readFileSync(o.input, 'utf8').matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]))];
  const rules = texts.flatMap(blurRules);
  console.log(flat(`${rules.length} rule(s) blur what is behind them${rules.length ? `: ${rules.join(', ')}` : ''}`));
  console.error(flat(`NOT MEASURED  the cost of the blur: ${why}`));
  console.error(flat(`NOT MEASURED  the animation: ${why}`));
  return 2;
}

/** The whole run has a limit: a browser that stops answering is "not measured", never a script that waits for ever. */
async function measurePage(o, found) {
  const spec = target(o.input, { root: o.root });
  const browser = await launch(found, { offline: spec.offline });
  let timer;
  const stage = { now: 'opening the page' };
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`the ${o.timeout} s limit was reached while ${stage.now}: the machine is busy, or the browser stopped answering`)), o.timeout * 1000); });
  const motionAsked = !o.budget || MOTION_KEYS.some((k) => o.budget[k] !== undefined);
  const work = measureIn(browser, spec, o, stage).then(async (blur) => {
    if (!motionAsked) return blur;
    stage.now = 'reading the animations';
    return { ...blur, motion: await measureMotion(browser.client, spec, sizeOf(o.width)) };
  });
  work.catch(() => {}); // after the limit it ends with the browser, and nobody waits for it
  try { return await Promise.race([work, limit]); } finally { clearTimeout(timer); await browser.close(); }
}

const sizeOf = (width) => ({ width, height: width < 1100 ? 844 : 900, mobile: width < 1100 });

async function measureIn(browser, spec, o, stage) {
  return visit(browser.client, spec, sizeOf(o.width), { media: SEES_THE_BLUR }, async ({ send, evaluate }) => {
    stage.now = 'counting the surfaces';
    const surfaces = await evaluate(findBlurs, {});
    if (!surfaces.count || surfaces.scrolls <= 0) return { surfaces };
    await send('Emulation.setCPUThrottlingRate', { rate: o.slow });
    const runs = { with: { frame: [], drawing: [] }, without: { frame: [], drawing: [] } };
    // The order is turned at each round, so that neither side always runs on the warmer machine.
    for (let i = 0; i < ROUNDS; i += 1) for (const blur of i % 2 ? [false, true] : [true, false]) {
      stage.now = `scrolling ${blur ? 'with' : 'without'} the blur, round ${i + 1} of ${ROUNDS}`;
      const { result, drawing } = await traced(browser.client, () => evaluate(scrollFrames, { frames: o.frames, blur }));
      const side = runs[blur ? 'with' : 'without'];
      side.frame.push(...result);
      side.drawing.push(...drawing);
    }
    const both = (side) => ({ frame: summary(side.frame), drawing: summary(side.drawing) });
    return { surfaces, withBlur: both(runs.with), without: both(runs.without) };
  });
}

/** Why the cost of the blur was not measured, or null. */
function blurNotMeasured({ surfaces, withBlur, without }) {
  if (!withBlur) return surfaces.count ? 'the page does not scroll, so nothing moves behind the glass' : 'no surface of this page blurs what is behind it';
  return withBlur.drawing && without.drawing ? null : 'this browser does not say in its trace how long it draws';
}

function printCost(o, r) {
  const line = (name, { frame, drawing }) => console.log(flat(`${name}  a frame every ${frame.median.toFixed(1)} ms, 95th percentile ${frame.p95.toFixed(1)} ms, ${Math.round(frame.slow * 100)}% over 33 ms | drawing one: median ${drawing.median.toFixed(2)} ms, 95th percentile ${drawing.p95.toFixed(2)} ms`));
  line('with blur   ', r.withBlur);
  line('without blur', r.without);
  console.log(flat(`${ROUNDS * o.frames} frames each, ${o.width} px wide, the page's processor time slowed ${o.slow} times, on this machine and without a window. A phone has another graphics chip: record there too.`));
}

/** Prints both halves and gives the exit code: a finding wins over what was not measured. */
function judge(o, r) {
  const { surfaces, motion } = r;
  const { budget } = o;
  console.log(flat(`${surfaces.count} blurred surface(s), ${surfaces.area} of ${surfaces.window} square pixels of the window (${Math.round((surfaces.area / surfaces.window) * 100)}%, each surface counted), nested ${surfaces.nested} deep`));
  const why = blurNotMeasured(r);
  if (!why) printCost(o, r);
  const unread = motion ? reportMotion(motion, budget) : [];
  const asksMotion = MOTION_KEYS.some((k) => budget?.[k] !== undefined);
  // A page with no blur is within any limit of blur. With a budget of blur alone it stays "not measured", as it was.
  const blurMatters = why && !(asksMotion && !surfaces.count) && (!asksMotion || BLUR_KEYS.some((k) => budget[k] !== undefined));
  const nothing = !budget && why && !(motion?.running || motion?.notStopped.length);
  if (blurMatters || nothing) console.error(flat(`NOT MEASURED  ${why}`));
  const measured = why ? { ...r, withBlur: undefined, without: undefined } : r;
  const over = budget ? [...overBudget(measured, budget), ...(motion ? judgeMotion(motion, budget) : [])] : [];
  over.forEach((l) => console.error(flat(`FINDING  over the budget: ${l}`)));
  if (!budget) console.log('No budget was given, so nothing was judged.');
  if (o.json) writeFileSync(path.resolve(o.json), `${JSON.stringify({ ...r, slow: o.slow, width: o.width, over }, null, 2)}\n`);
  if (over.length) return 1;
  return blurMatters || nothing || unread.length ? 2 : 0;
}

export async function main(args) {
  try {
    const o = parseArgs(args);
    const found = findBrowser({ explicit: o.browser });
    if (found.error) return countOnly(o, found.error);
    const r = await measurePage(o, found);
    return judge(o, r);
  } catch (e) {
    console.error(flat(`could not measure: ${String(e.message).slice(0, 400)}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
