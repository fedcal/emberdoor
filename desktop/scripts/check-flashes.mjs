#!/usr/bin/env node
/**
 * Measures the flashes of every movement of the figures (flash-count.mjs) in the real engine, in a window that is never
 * shown. The clock is not used: each movement is taken to the moment of each picture.
 *
 *   node scripts/check-flashes.mjs [light|dark|both] [scenario,…|all] [agent,…|all] [200|330|660]
 *
 * "works" is measured for every agent, the other scenarios for one agent of each face and of each tool, the desks side by
 * side as in a room, and drawn without the graphics card, whose pictures of a still page differ. It exits 1 when more of a
 * field of view flashes than WCAG allows (flash-count.mjs); the pixels that change that often are told all the same. It
 * takes minutes: it is run when a movement changes.
 *
 * The last word is the width of a figure: 200 px at a desk, 330 px in the portrait of an agent's page, and 660 px, that
 * portrait in a window at 200% zoom.
 */
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';
import { QUIET, quietEngine } from '../test/quiet/engine.mjs';
import { wordsFor } from '../test/e2e/start.mjs';
import { FIELD, MOST_CHANGES } from './flash-count.mjs';

const BRAND = fileURLToPath(new URL('../../brand/source/', import.meta.url));
const COUNTER = fileURLToPath(new URL('flash-count.mjs', import.meta.url));
const PROGRAM = fileURLToPath(new URL('../test/e2e/figures-app.cjs', import.meta.url));
const FPS = 30;
/** By the width of a figure: what draws it, how many are in one picture, and the picture. */
const SIZES = {
  200: { draw: 'desk', atOnce: 18, view: { width: 1260, height: 560 } },
  330: { draw: 'portrait', atOnce: 8, view: { width: 1340, height: 640 } },
  660: { draw: 'portrait', atOnce: 1, view: { width: 700, height: 700 } },
};
/** What goes round begins when what is done once is over, as in motion.mjs. */
const LEAD = { sit: 1950, working: 900, asking: 1100, waiting: 1400, delivered: 3300, resting: 4700, stopped: 2000 };
/** [name, marks, milliseconds, every agent] */
const SCENARIOS = [
  ['works', { state: 'working', live: true }, 14_600, true],
  ['starts', { state: 'working', live: true, fresh: true }, 3000],
  ['after an answer', { state: 'working', live: true, fresh: true, from: 'asking' }, 3000],
  ['after a stop', { state: 'working', live: true, fresh: true, from: 'stopped' }, 3000],
  ['arrives and works', { state: 'working', live: true, fresh: true, move: 'sit' }, 4000],
  ['asks', { state: 'asking', live: true, fresh: true }, 11_000],
  ['waits', { state: 'waiting', live: true, fresh: true }, 12_000],
  ['delivers', { state: 'delivered', live: true, fresh: true }, 14_000],
  ['ends', { state: 'resting', live: true, fresh: true }, 16_000],
  ['stops', { state: 'stopped', live: true, fresh: true }, 8000],
  ['arrives', { state: 'resting', live: true, move: 'sit' }, 4000],
  ['leaves', { state: 'resting', move: 'leave', gone: true }, 3000],
];

const [looks = 'both', wanted = 'all', only = 'all', width = '200'] = process.argv.slice(2);
if (!Object.hasOwn(SIZES, width)) throw new Error(`no figure is ${width} px wide: ${Object.keys(SIZES).join(', ')}`);
const { draw, atOnce, view } = SIZES[width];
const scenarios = SCENARIOS.filter(([name]) => wanted === 'all' || wanted.split(',').includes(name));
const server = http.createServer(({ url }, response) => {
  const file = url === '/flash-count.mjs' ? COUNTER : /^\/(palette|figures\/[a-z]+)\.mjs$/.test(url) ? path.join(BRAND, url) : null;
  if (file) response.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(file));
  else response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><body style="margin:0"><div id="room" style="display:flex;flex-wrap:wrap;gap:4px"></div>');
});
await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
const folder = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-flashes-'));
const app = await _electron.launch({ executablePath: await quietEngine(), args: [...wordsFor({ code: PROGRAM, quiet: QUIET }), '--disable-gpu', '--num-raster-threads=1', '--disable-partial-raster'], env: { ...process.env, FIGURES_DATA: folder } });
let failures = 0;
try {
  const page = await app.firstWindow();
  await page.setViewportSize(view);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const agents = await page.evaluate(async () => {
    const kit = await import('/figures/index.mjs');
    const { flashCounter } = await import('/flash-count.mjs');
    const style = document.head.appendChild(document.createElement('style'));
    const room = document.querySelector('#room');
    let counter;
    Object.assign(window, {
      show(names, marks, look, lead, draw, width) {
        style.textContent = kit.figureStyle();
        document.body.dataset.look = look;
        document.body.style.background = look === 'dark' ? '#1b1f24' : '#fff';
        room.dataset.motion = 'on';
        room.innerHTML = names.map((agent) => `<div style="width:${width}px">${kit[draw]({ ...marks, agent: `emberdoor-dev:${agent}`, word: 'agent', key: `${agent}-${Math.random()}`, since: new Date().toISOString() })}</div>`).join('');
        if (draw === 'portrait') for (const svg of room.querySelectorAll('.fg-svg')) { svg.style.width = `${width}px`; svg.style.height = 'auto'; }
        const motion = kit.figureMotion(room);
        motion.scan();
        motion.stop();
        for (const one of document.getAnimations()) if (one instanceof CSSTransition) one.finish(); else one.pause();
        const boxes = [...room.children].map((one) => { const { x, y, width, height } = one.getBoundingClientRect(); return [x, y, width, height]; });
        if (boxes.some(([, y, , height]) => y + height > innerHeight)) throw new Error('not every figure is in the picture');
        counter = flashCounter(innerWidth, innerHeight, boxes);
        /* What was made with no end is remembered before the moments are set. */
        window.going = new Set(document.getAnimations().filter((one) => one.effect.getTiming().iterations === Infinity || one.effect.getTiming().iterations > 1));
        window.lead = lead;
      },
      moment(t) { for (const one of document.getAnimations()) if (!(one instanceof CSSTransition)) one.currentTime = window.going.has(one) ? t - window.lead : t; },
      async look(text, t) {
        const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${text}`)).blob());
        const canvas = new OffscreenCanvas(picture.width, picture.height).getContext('2d', { willReadFrequently: true });
        canvas.drawImage(picture, 0, 0);
        counter.look(canvas.getImageData(0, 0, innerWidth, innerHeight).data, t);
      },
      told: () => ({ each: counter.told(), field: counter.field() }),
    });
    const known = new Set();
    const every = Object.keys(kit.TRADES);
    const few = every.filter((name) => { const { look, tool } = kit.TRADES[name]; const isNew = !known.has(`look ${look}`) || !known.has(`tool ${tool}`); known.add(`look ${look}`).add(`tool ${tool}`); return isNew; });
    return { every, few };
  });
  for (const look of looks === 'both' ? ['light', 'dark'] : [looks]) {
    for (const [name, marks, length, isEvery] of scenarios) {
      const all = only === 'all' ? (isEvery ? agents.every : agents.few) : only.split(',');
      const lead = marks.move || marks.fresh ? LEAD[marks.move ?? marks.state] ?? 0 : 0;
      const found = [];
      let [field, worst] = [0, []];
      for (let from = 0; from < all.length; from += atOnce) {
        const names = all.slice(from, from + atOnce);
        await page.evaluate((args) => window.show(...args), [names, marks, look, lead, draw, Number(width)]);
        for (let i = 0; (i * 1000) / FPS <= length; i += 1) {
          const t = (i * 1000) / FPS;
          await page.evaluate((now) => window.moment(now), t);
          const shot = (await page.screenshot({ animations: 'allow', scale: 'css' })).toString('base64');
          await page.evaluate(([text, now]) => window.look(text, now), [shot, t]);
        }
        const told = await page.evaluate(() => window.told());
        if (told.field > field) [field, worst] = [told.field, names];
        found.push(...told.each.map((one, i) => ({ agent: names[i], ...one })));
      }
      const bad = found.filter(({ most, mostRed }) => Math.max(most, mostRed) > MOST_CHANGES).toSorted((a, b) => b.area - a.area);
      failures += field > FIELD.most ? 1 : 0;
      const most = (key) => Math.max(...found.map((one) => one[key]));
      console.log(`${look} | ${width} px | ${name} | ${all.length} figures | most changes in a second ${most('most')}, red ${most('mostRed')} | pixels over three flashes: in ${bad.length} figures, at most ${most('area')} px each, ${field} px in one field of ${FIELD.most} allowed, in the picture of ${worst.join(' ') || 'none'}`);
    }
  }
} finally {
  await app.close();
  server.close();
  await rm(folder, { recursive: true, force: true });
}
console.log(failures ? `FAIL: ${failures} scenarios flash more than three times in a second over too large an area` : 'PASS: no area that counts flashes more than three times in a second');
process.exit(failures ? 1 : 0);
