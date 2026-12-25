/**
 * The figures of the agents in the real engine, brand/source/figures/motion.mjs: only news starts a movement. A page
 * that is drawn again, a stop that is released or a window that comes back show the same moment, and never an old gesture.
 */
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';
import { QUIET, quietEngine } from '../quiet/engine.mjs';
import { endApp, wordsFor } from './start.mjs';

const BRAND = fileURLToPath(new URL('../../../brand/source/', import.meta.url));
const PROGRAM = fileURLToPath(new URL('figures-app.cjs', import.meta.url));
const MODULE = /^\/(palette|figures\/[a-z]+)\.mjs$/;
let app; let page; let server; let folder;

before(async () => {
  server = http.createServer(({ url }, response) => {
    if (MODULE.test(url)) response.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(path.join(BRAND, url)));
    else response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><main id="room" style="position:relative"></main>');
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  folder = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-figures-'));
  app = await _electron.launch({ executablePath: await quietEngine(), args: wordsFor({ code: PROGRAM, quiet: QUIET }), env: { ...process.env, FIGURES_DATA: folder } });
  page = await app.firstWindow();
});
after(async () => {
  const child = app?.process();
  await app?.close().catch(() => endApp(child));
  server?.close();
  if (folder) await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** A new page for each test. `draw` writes the room as a page that draws everything again; `moving` counts what runs. */
beforeEach(async () => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async () => {
    const kit = await import('/figures/index.mjs');
    const style = document.createElement('style');
    style.textContent = kit.figureStyle();
    document.head.append(style);
    const room = document.querySelector('#room');
    const motion = kit.figureMotion(room);
    const worker = { agent: 'emberdoor-research:technical-writer', word: 'agent', key: 'a' };
    const ago = (ms) => new Date(Date.now() - ms).toISOString();
    const animations = () => room.getAnimations({ subtree: true });
    Object.assign(window, {
      kit, room, motion, worker, ago, animations,
      draw: (...pieces) => { room.innerHTML = pieces.join(''); motion.scan(); },
      moving: () => animations().filter((one) => one.playState === 'running').length,
      times: () => Object.fromEntries(animations().map((one) => [one.animationName ?? 'sheet', one.playState === 'finished' ? 'finished' : Math.round(one.currentTime)])),
      frames: (count) => new Promise((resolve) => { const step = (left) => (left ? requestAnimationFrame(() => step(left - 1)) : resolve()); step(count); }),
      wait: (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }),
    });
  });
});

test('news starts its movement, from the beginning, also when the time of the news has only seconds', async () => {
  const [moving, times] = await page.evaluate(() => {
    draw(kit.desk({ ...worker, state: 'working', live: true, move: 'sit', since: ago(900) }));
    return [moving(), times()];
  });
  assert.ok(moving > 5, `${moving}`);
  assert.ok(times['f-sit'] < 200, `it had begun ${times['f-sit']} ms before`);
});

test('the same news drawn again goes on from where it was, and an old one does not move', async () => {
  const found = await page.evaluate(async () => {
    const sits = kit.desk({ ...worker, state: 'working', live: true, move: 'sit', since: ago(0) });
    draw(sits);
    await wait(600);
    draw(sits);
    const again = times()['f-sit'];
    await wait(1400);
    draw(sits);
    const [ended, works] = [times()['f-sit'], moving()];
    draw(kit.desk({ ...worker, key: 'b', state: 'resting', fresh: true, since: ago(10_000) }), kit.desk({ ...worker, key: 'c', state: 'working', live: true, since: ago(90_000) }), kit.desk({ ...worker, key: 'd', state: 'delivered', move: 'leave', gone: true, since: ago(5_000) }));
    return { again, ended, works, old: moving() };
  });
  assert.ok(found.again >= 550 && found.again < 1500, `${found.again} ms`);
  assert.equal(found.ended, 'finished');
  assert.ok(found.works > 3);
  assert.equal(found.old, 0);
});

test('a page that draws again and does not tell anybody replays nothing either', async () => {
  assert.equal(await page.evaluate(async () => {
    const sip = kit.desk({ ...worker, state: 'resting', fresh: true, since: ago(10_000) });
    draw(sip);
    room.innerHTML = sip;
    await frames(4);
    return moving();
  }), 0);
});

test('a page that is opened again does not repeat what was seen', async () => {
  assert.deepEqual(await page.evaluate(async () => {
    const puts = kit.desk({ ...worker, state: 'delivered', fresh: true, since: ago(0) });
    draw(puts);
    await wait(1700);
    motion.stop();
    room.innerHTML = '';
    const other = kit.figureMotion(room);
    room.innerHTML = puts;
    other.scan();
    const found = [moving(), other.count()];
    other.stop();
    return found;
  }), [0, 1]);
});

for (const how of ['the stop button', 'the setting of the computer']) {
  const set = (still) => (how === 'the stop button' ? page.evaluate((on) => { if (on) document.documentElement.dataset.motion = 'none'; else delete document.documentElement.dataset.motion; }, still) : page.emulateMedia({ reducedMotion: still ? 'reduce' : 'no-preference' }));

  test(`${how}: released, nobody moves until there is news`, async () => {
    await page.evaluate(() => {
      window.sheetNow = kit.sheet({ from: 'a', to: 'b', since: ago(20_000) });
      draw(kit.desk({ ...worker, state: 'delivered', fresh: true, since: ago(20_000) }), kit.desk({ ...worker, key: 'b', state: 'working', live: true, move: 'sit', since: ago(20_000) }), kit.desk({ ...worker, key: 'c', state: 'working', live: true, since: ago(70_000) }), sheetNow);
    });
    const [old, heard] = await page.evaluate(() => [...room.querySelectorAll('.fg')].map((figure) => figure.getAnimations({ subtree: true }).filter((one) => one.playState === 'running').length));
    assert.equal(old, 0);
    assert.ok(heard > 3);
    await set(true);
    assert.equal(await page.evaluate(async () => { await frames(2); return animations().length; }), 0);
    await set(false);
    const after = await page.evaluate(async () => { await frames(3); return { each: [...room.querySelectorAll('.fg')].map((figure) => figure.getAnimations({ subtree: true }).filter((one) => one.playState === 'running').length), times: times() }; });
    assert.deepEqual(after.each, [0, 0, 0]);
    assert.equal(after.times.sheet, undefined);
    const news = await page.evaluate(() => { motion.news(room.querySelectorAll('.fg')[1]); return { moving: moving(), sat: times()['f-sit'] }; });
    assert.ok(news.moving > 3);
    assert.equal(news.sat, 'finished');
  });

  test(`${how}: a sheet in the air stops too, and does not start again`, async () => {
    const air = () => page.evaluate(() => { const one = room.querySelector('.fg-sheet'); return [one.getAnimations().length, getComputedStyle(one).opacity]; });
    await page.evaluate(async () => {
      draw(kit.desk({ ...worker, state: 'delivered', fresh: true, since: ago(0) }), kit.desk({ ...worker, key: 'b', state: 'waiting' }), kit.sheet({ from: 'a', to: 'b', since: ago(0) }));
      room.querySelector('.fg-sheet').getAnimations()[0].currentTime = 1500;
      await frames(2);
    });
    assert.deepEqual(await air(), [1, '1']);
    await set(true);
    await page.evaluate(() => frames(2));
    assert.deepEqual(await air(), [0, '0']);
    await set(false);
    await page.evaluate(async () => { await frames(2); motion.scan(); });
    assert.deepEqual(await air(), [0, '0']);
  });
}

test('a person can turn the movement on where the computer asks for less, and a stop still counts more', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const choose = (motion) => page.evaluate(async (chosen) => {
    document.documentElement.dataset.motion = chosen;
    await frames(2);
    const old = moving();
    draw(kit.desk({ ...worker, state: 'delivered', fresh: true, since: ago(0) }), kit.desk({ ...worker, key: 'b', state: 'working', live: true, since: ago(0) }), kit.sheet({ from: 'a', to: 'b', since: ago(0) }));
    return { old, moving: moving(), sheet: room.querySelector('.fg-sheet').getAnimations().length };
  }, motion);
  assert.deepEqual(await choose(''), { old: 0, moving: 0, sheet: 0 });
  const on = await choose('on');
  assert.deepEqual([on.old, on.moving > 5, on.sheet], [0, true, 1]);
  assert.deepEqual(await choose('none'), { old: 0, moving: 0, sheet: 0 });
});

test('a sheet flies once for its news, and never waits for longer than a few seconds', async () => {
  const found = await page.evaluate(() => {
    const desks = [kit.desk({ ...worker, state: 'delivered' }), kit.desk({ ...worker, key: 'b', state: 'waiting' })];
    const flights = () => [...room.querySelectorAll('.fg-sheet')].flatMap((one) => one.getAnimations()).map((one) => one.effect.getComputedTiming().endTime);
    draw(...desks, kit.sheet({ from: 'a', to: 'b', since: ago(30_000) }));
    const old = flights();
    draw(...desks, kit.sheet({ from: 'b', to: 'a', since: ago(0) }).replace('data-wait="0"', 'data-wait="99999"'));
    const late = flights();
    draw(...desks, kit.sheet({ from: 'nobody', to: 'a', since: ago(0) }));
    return { old, late, nobody: flights() };
  });
  assert.deepEqual([found.old, found.nobody], [[], []]);
  assert.equal(found.late.length, 1);
  assert.ok(found.late[0] <= 5000, `${found.late[0]} ms`);
});

test('more news makes a worker go on without a jump, and a drawing with that news does the same', async () => {
  const found = await page.evaluate(async () => {
    const at = (ms) => kit.desk({ ...worker, state: 'working', live: true, since: ago(ms) });
    draw(at(50_000));
    const figure = room.querySelector('.fg');
    const breath = () => animations().find((one) => one.animationName === 'f-breath');
    const left = () => breath().effect.getComputedTiming().endTime - breath().currentTime;
    const [first, from] = [left(), breath().currentTime];
    motion.news(figure);
    const [second, jump] = [left(), breath().currentTime - from];
    draw(at(0));
    return { first, second, jump, redrawn: left(), place: breath().currentTime - from };
  });
  assert.ok(found.first < 11_000, `${found.first}`);
  for (const left of [found.second, found.redrawn]) assert.ok(left >= 59_000 && left <= 66_000, `${left}`);
  for (const jump of [found.jump, found.place]) assert.ok(jump >= 0 && jump < 1000, `${jump}`);
});

test('who was silent for more than a minute starts to move again with the next news', async () => {
  const [before, after] = await page.evaluate(() => {
    draw(kit.desk({ ...worker, state: 'working', live: true, since: ago(80_000) }));
    const still = moving();
    motion.news(room.querySelector('.fg'));
    return [still, moving()];
  });
  assert.equal(before, 0);
  assert.ok(after > 3);
});

test('a figure that nobody sees waits, and what is no longer there is let go', async () => {
  const found = await page.evaluate(async () => {
    draw(kit.desk({ ...worker, state: 'working', live: true, since: ago(0) }));
    const box = room.querySelector('.fg');
    await frames(3);
    const seen = moving();
    box.style.display = 'inline-block'; box.style.marginTop = '5000px';
    await wait(300);
    const away = moving();
    box.style.marginTop = '0';
    await wait(300);
    const back = moving();
    draw();
    return { seen, away, back, left: motion.count() };
  });
  assert.ok(found.seen > 3 && found.back > 3, JSON.stringify(found));
  assert.deepEqual([found.away, found.left], [0, 0]);
});
