/**
 * The figures of the agents in the real engine, brand/source/figures/motion.mjs: only news starts a movement. A page
 * that is drawn again, a stop that is released or a window that comes back show the same moment, and never an old gesture.
 * What goes round is of who is heard, and goes on from there.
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
      moving: () => animations().filter((one) => one instanceof CSSAnimation && one.playState === 'running').length,
      running: (figure) => figure.getAnimations({ subtree: true }).filter((one) => one instanceof CSSAnimation && one.playState === 'running').length,
      times: () => Object.fromEntries(animations().filter((one) => !(one instanceof CSSTransition)).map((one) => [one.animationName ?? 'sheet', one.playState === 'finished' ? 'finished' : Math.round(one.currentTime)])),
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
  assert.ok(times['sit-g'] < 200, `it had begun ${times['sit-g']} ms before`);
});

test('the same news drawn again goes on from where it was, and an old one does not move', async () => {
  const found = await page.evaluate(async () => {
    const sits = kit.desk({ ...worker, state: 'working', live: true, move: 'sit', since: ago(0) });
    draw(sits);
    await wait(600);
    draw(sits);
    const again = times()['sit-g'];
    await wait(1400);
    draw(sits);
    const [ended, works] = [times()['sit-g'], moving()];
    draw(kit.desk({ ...worker, key: 'b', state: 'resting', fresh: true, since: ago(10_000) }), kit.desk({ ...worker, key: 'c', state: 'working', live: true, since: ago(90_000) }), kit.desk({ ...worker, key: 'd', state: 'delivered', move: 'leave', gone: true, since: ago(5_000) }));
    return { again, ended, works, old: moving() };
  });
  assert.ok(found.again >= 550 && found.again < 1500, `${found.again} ms`);
  assert.ok(found.ended === undefined || found.ended === 'finished', `${found.ended}`);
  assert.ok(found.works > 3);
  assert.equal(found.old, 0);
});

test('at work a figure has the play of its trade, and a gesture when a hand has just gone down', async () => {
  const names = await page.evaluate(() => {
    draw(kit.desk({ ...worker, state: 'working', live: true, fresh: true, from: 'asking', since: ago(0) }));
    return Object.keys(times());
  });
  assert.ok(names.some((name) => /^p-\d+-\w+-\w+\d+$/.test(name)), `${names}`);
  assert.ok(names.includes('down-r'), `${names}`);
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
    await wait(6000);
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

  test(`${how}: released, who is heard goes on and nothing done once is done again`, async () => {
    const each = () => page.evaluate(() => [...room.querySelectorAll('.fg')].map(running));
    await page.evaluate(() => {
      draw(kit.desk({ ...worker, state: 'delivered', fresh: true, since: ago(20_000) }), kit.desk({ ...worker, key: 'b', state: 'working', live: true, move: 'sit', since: ago(0) }), kit.desk({ ...worker, key: 'c', state: 'working', live: true, since: ago(70_000) }), kit.sheet({ from: 'a', to: 'b', since: ago(20_000) }));
    });
    const [old, heard, silent] = await each();
    assert.deepEqual([old, silent], [0, 0]);
    assert.ok(heard > 3);
    // The one who has just arrived is sitting down: that is there to be stopped.
    assert.ok(await page.evaluate(() => times()['sit-g'] >= 0));
    await set(true);
    assert.equal(await page.evaluate(async () => { await frames(2); return moving(); }), 0);
    await set(false);
    const after = await page.evaluate(async () => { await frames(3); return times(); });
    const [oldAfter, heardAfter, silentAfter] = await each();
    assert.deepEqual([oldAfter, silentAfter], [0, 0]);
    assert.ok(heardAfter > 3);
    assert.equal(after.sheet, undefined);
    assert.ok(after['sit-g'] === undefined || after['sit-g'] === 'finished', `${after['sit-g']}`);
  });

  test(`${how}: a sheet in the air stops too, and does not start again`, async () => {
    const air = () => page.evaluate(() => { const one = room.querySelector('.fg-sheet'); return [one.getAnimations().length, getComputedStyle(one).opacity]; });
    await page.evaluate(async () => {
      draw(kit.desk({ ...worker, state: 'delivered', fresh: true, since: ago(0) }), kit.desk({ ...worker, key: 'b', state: 'waiting' }), kit.sheet({ from: 'a', to: 'b', since: ago(0) }));
      room.querySelector('.fg-sheet').getAnimations()[0].currentTime = 2250;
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
  // Who was drawn while nothing moved and is still heard goes on as soon as movement is allowed.
  assert.deepEqual([on.old > 0, on.moving > 5, on.sheet], [true, true, 1]);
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
  assert.ok(found.late[0] <= 5250, `${found.late[0]} ms`);
});

test('more news makes a worker go on without a jump, for a minute from that news', async () => {
  const found = await page.evaluate(() => {
    const at = (ms) => kit.desk({ ...worker, state: 'working', live: true, since: ago(ms) });
    draw(at(50_000));
    const breath = () => animations().find((one) => one.animationName === 'f-air');
    const left = () => breath().effect.getComputedTiming().endTime - breath().currentTime;
    const [first, from] = [left(), breath().currentTime];
    draw(at(0));
    return { first, redrawn: left(), place: breath().currentTime - from };
  });
  assert.ok(found.first < 16_000, `${found.first}`);
  assert.ok(found.redrawn >= 59_000 && found.redrawn <= 66_000, `${found.redrawn}`);
  assert.ok(found.place >= 0 && found.place < 1000, `${found.place}`);
});

test('who was silent for more than a minute starts to move again with the next news', async () => {
  const [before, after] = await page.evaluate(() => {
    const at = (ms) => kit.desk({ ...worker, state: 'working', live: true, since: ago(ms) });
    draw(at(80_000));
    const still = moving();
    draw(at(0));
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

test('only a figure that moves has a layer of its own', async () => {
  const layers = () => page.evaluate(() => [...room.querySelectorAll('.fg-svg')].map((one) => getComputedStyle(one).willChange));
  await page.evaluate(() => {
    draw(kit.desk({ ...worker, state: 'working', live: true, since: ago(0) }), kit.desk({ ...worker, key: 'b', state: 'resting', since: ago(20_000) }), kit.desk({ ...worker, key: 'c', state: 'working', live: true, since: ago(90_000) }));
  });
  assert.deepEqual(await layers(), ['transform', 'auto', 'auto']);
  await page.evaluate(async () => { document.documentElement.dataset.motion = 'none'; await frames(3); });
  assert.deepEqual(await layers(), ['auto', 'auto', 'auto']);
  await page.evaluate(async () => { delete document.documentElement.dataset.motion; await frames(3); });
  assert.deepEqual(await layers(), ['transform', 'auto', 'auto']);
  const away = await page.evaluate(async () => {
    room.querySelector('.fg').style.cssText = 'display:inline-block;margin-top:5000px';
    await wait(300);
    return getComputedStyle(room.querySelector('.fg-svg')).willChange;
  });
  assert.equal(away, 'auto');
  // What is done once ends, and its layer with it.
  await page.evaluate(() => { draw(kit.desk({ ...worker, key: 'e', state: 'resting', move: 'sit', since: ago(0) })); });
  assert.deepEqual(await layers(), ['transform']);
  await page.evaluate(async () => { for (const one of animations()) one.finish(); await frames(3); });
  assert.deepEqual(await layers(), ['auto']);
});
