/**
 * A window that is never shown, with a room of figures whose flashes are counted (flash-count.mjs). The clock is not
 * used: each movement is taken to the moment of each picture, and it is drawn without the graphics card, whose pictures
 * of a still page differ. Used by check-flashes.mjs, the whole sweep by hand, and test/e2e/flashes.test.mjs, the worst
 * known cases.
 */
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';
import { LARGE_ZOOM } from '../src/core/zoom.mjs';
import { QUIET, quietEngine } from '../test/quiet/engine.mjs';
import { endApp, wordsFor } from '../test/e2e/start.mjs';
import { FIELD } from './flash-count.mjs';

const BRAND = fileURLToPath(new URL('../../brand/source/', import.meta.url));
const COUNTER = fileURLToPath(new URL('flash-count.mjs', import.meta.url));
const PROGRAM = fileURLToPath(new URL('../test/e2e/figures-app.cjs', import.meta.url));
const FPS = 30;
/** By the width of a figure: what draws it, and its width at 100% zoom. */
export const DRAWN = Object.freeze({ 200: ['desk', 200], 400: ['desk', 200], 330: ['portrait', 330], 412: ['portrait', 330], 495: ['portrait', 330], 577: ['portrait', 330], 660: ['portrait', 330] });
/** The picture, and the space around a figure in it, which holds what a movement draws outside of its own box. */
const PICTURE = { width: 860, height: 760 };
const GAP = 32;
/** What goes round begins when what is done once is over, as in motion.mjs. */
const LEAD = { sit: 1950, working: 900, asking: 1100, waiting: 1400, delivered: 3300, resting: 4700, stopped: 2000 };
/** [name, marks, milliseconds, every agent]. The walks last long enough for those of a large window too. */
export const SCENARIOS = Object.freeze([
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
  ['leaves', { state: 'resting', move: 'leave', gone: true }, 4000],
]);

/** What the page does: it draws the figures, takes them to a moment, and counts a picture of them. */
async function prepare() {
  const kit = await import('/figures/index.mjs');
  const { flashCounter } = await import('/flash-count.mjs');
  const style = document.head.appendChild(document.createElement('style'));
  const room = document.querySelector('#room');
  let counter;
  Object.assign(window, {
    show({ names, marks, look, lead, draw, px, field, around, large }) {
      style.textContent = kit.figureStyle();
      document.body.dataset.look = look;
      document.body.style.background = look === 'dark' ? '#1b1f24' : '#fff';
      room.dataset.motion = 'on';
      if (large) room.dataset.large = 'yes';
      else delete room.dataset.large;
      room.innerHTML = names.map((agent) => `<div style="width:${px + 28}px">${kit[draw]({ ...marks, agent: `emberdoor-dev:${agent}`, word: 'agent', key: `${agent}-${Math.random()}`, since: new Date().toISOString() })}</div>`).join('');
      for (const svg of room.querySelectorAll('.fg-svg')) { svg.style.width = `${px}px`; svg.style.height = 'auto'; }
      const motion = kit.figureMotion(room);
      motion.scan();
      motion.stop();
      for (const one of document.getAnimations()) if (one instanceof CSSTransition) one.finish(); else one.pause();
      const boxes = [...room.children].map((one) => { const { x, y, width, height } = one.getBoundingClientRect(); return [x - around / 2, y - around, width + around, height + around * 2]; });
      if ([...room.children].some((one) => one.getBoundingClientRect().bottom > innerHeight)) throw new Error('not every figure is in the picture');
      counter = flashCounter(innerWidth, innerHeight, boxes, field);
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
    told: () => counter.told(),
  });
  const known = new Set();
  const every = Object.keys(kit.TRADES);
  const few = every.filter((name) => { const { look, tool } = kit.TRADES[name]; const isNew = !known.has(`look ${look}`) || !known.has(`tool ${tool}`); known.add(`look ${look}`).add(`tool ${tool}`); return isNew; });
  return { every, few };
}

function serve() {
  const server = http.createServer(({ url }, response) => {
    const file = url === '/flash-count.mjs' ? COUNTER : /^\/(palette|figures\/[a-z]+)\.mjs$/.test(url) ? path.join(BRAND, url) : null;
    if (file) response.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(file));
    else response.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><body style="margin:0"><div id="room" style="display:flex;flex-wrap:wrap;align-content:flex-start;gap:${GAP}px ${GAP / 2}px;padding:${GAP / 2}px"></div>`);
  });
  return new Promise((resolve) => { server.listen(0, '127.0.0.1', () => resolve(server)); });
}

/**
 * The room, open. `measure` takes one movement of some agents, in one look, at one width, and says for each of them the
 * most pixels of one field of view that flashed too often; `most` is how many may. With a `scale` under 1 figures and
 * field are drawn that much smaller, many in a picture: the same geometry in coarser pixels.
 */
export async function flashRoom() {
  const server = await serve();
  const folder = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-flashes-'));
  let app;
  const close = async () => {
    const child = app?.process();
    await app?.close().catch(() => endApp(child));
    server.close();
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  };
  try {
    app = await _electron.launch({ executablePath: await quietEngine(), args: [...wordsFor({ code: PROGRAM, quiet: QUIET }), '--disable-gpu', '--num-raster-threads=1', '--disable-partial-raster'], env: { ...process.env, FIGURES_DATA: folder } });
    const page = await app.firstWindow();
    await page.setViewportSize(PICTURE);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const agents = await page.evaluate(prepare);
    const measure = async ({ look, scenario, names, width, scale = 1 }) => {
      const [, marks, length] = SCENARIOS.find(([name]) => name === scenario);
      const [draw, usual] = DRAWN[width];
      const px = Math.round(width * scale);
      const field = { width: Math.round(FIELD.width * scale), height: Math.round(FIELD.height * scale) };
      /* The portrait has 14 px on each side of its drawing. */
      const atOnce = Math.floor(PICTURE.width / (px + 28 + GAP / 2)) * Math.floor(PICTURE.height / (px + GAP));
      const lead = marks.move || marks.fresh ? LEAD[marks.move ?? marks.state] ?? 0 : 0;
      /* As the app marks a window that is zoomed this far (src/ui/room.jsx). */
      const large = (width / usual) * 100 >= LARGE_ZOOM;
      const found = [];
      for (let from = 0; from < names.length; from += atOnce) {
        const some = names.slice(from, from + atOnce);
        await page.evaluate((args) => window.show(args), { names: some, marks, look, lead, draw, px, field, large, around: GAP / 2 });
        for (let i = 0; (i * 1000) / FPS <= length; i += 1) {
          const t = (i * 1000) / FPS;
          await page.evaluate((now) => window.moment(now), t);
          const shot = (await page.screenshot({ animations: 'allow', scale: 'css' })).toString('base64');
          await page.evaluate(([text, now]) => window.look(text, now), [shot, t]);
        }
        const told = await page.evaluate(() => window.told());
        found.push(...told.map((one, i) => ({ agent: some[i], ...one })));
      }
      return { found, most: Math.floor(field.width * field.height * 0.25) };
    };
    return { ...agents, measure, close };
  } catch (error) {
    await close();
    throw error;
  }
}
