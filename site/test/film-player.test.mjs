// The film player of the built home page, in a hidden and muted browser: nothing is heard and no window opens.
// Needs a build made with the films in public/film/ (scripts/fetch-film.mjs, or local copies under the same
// names) and a Chromium browser already installed. Without a film in the build there is nothing to test.
// Run: node --test site/test/film-player.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../../plugins/emberdoor-dev/skills/check-rendered-page/scripts/browser.mjs';
import { openSite } from '../scripts/lib/film-browser.mjs';
import film from '../src/data/film.json' with { type: 'json' };

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const browser = findBrowser();
const home = path.join(dist, 'en', 'index.html');
const built = fs.existsSync(home) && fs.readFileSync(home, 'utf8').includes('film__player');
// A release is named: the build must hold the player, and in CI a browser must be there.
const skip = !(film.release && process.env.CI) && (browser.error ?? (!built && 'the build has no film'));

const VIDEO = "document.querySelector('.film video')";
const muted = (v) => `${VIDEO}.muted === ${v}`;
const near = (a, b, by = 2) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);

describe('the film player', { skip, timeout: 120_000 }, () => {
  let site;
  const v = (what) => site.run(`${VIDEO}.${what}`);
  const label = (name) => site.run(`document.querySelector('[data-do="${name}"]').textContent`);
  const choose = (name, value) => site.run(`(() => { const e = document.querySelector('[data-${name}]'); e.value = '${value}'; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const shown = () => site.run(`[...${VIDEO}.textTracks].filter((t) => t.mode !== 'disabled').map((t) => t.language)`);
  const focus = (selector) => site.run(`document.querySelector('${selector}').focus()`);
  const fresh = async (page = '/en/') => {
    site.gone.clear();
    await site.size(1440);
    await site.go(page);
    await site.run('localStorage.clear()');
    site.asked.length = 0;
    await site.go(page);
  };
  const start = async () => {
    await site.click('.film__start');
    await site.until(`!${VIDEO}.paused && ${VIDEO}.currentTime > 0.2`);
  };

  before(async () => {
    assert.ok(!browser.error, browser.error);
    assert.ok(built, 'site/dist has no player');
    site = await openSite(dist, browser);
  });
  after(() => site?.close());

  test('before a person presses play, only the poster is asked for, and nothing moves', async () => {
    await fresh();
    await new Promise((done) => setTimeout(done, 800));
    assert.deepEqual(site.asked, ['/film/emberdoor-v1-en-poster.jpg']);
    assert.deepEqual([await v('paused'), await v('controls'), await v('preload')], [true, false, 'none']);
  });

  test('play starts the film and the focus stays in the player', async () => {
    await fresh();
    await start();
    assert.equal(await label('toggle'), 'Pause');
    assert.equal(await site.run('document.activeElement.dataset.do'), 'toggle');
    assert.equal(await site.run("document.querySelector('.film__start').checkVisibility()"), false);
    assert.deepEqual(await shown(), []);
  });

  test('the music has its own button, and the choice is kept', async () => {
    await fresh();
    await start();
    await site.click('[data-do="music"]');
    // The words follow the change in the browser's next event.
    await site.until(`document.querySelector('[data-do="music"]').textContent === 'Turn music on'`);
    assert.equal(await v('muted'), true);
    await site.go('/en/');
    assert.deepEqual([await v('muted'), await label('music')], [true, 'Turn music on']);
  });

  test('subtitles: off, Italian, English; a kept choice asks for nothing before play', async () => {
    await fresh();
    await start();
    await choose('subtitles', 'it');
    assert.deepEqual(await shown(), ['it']);
    await choose('subtitles', 'en');
    await site.until(`[...${VIDEO}.textTracks].some((t) => t.mode === 'hidden' && t.cues && t.cues.length > 10)`);
    assert.deepEqual(await shown(), ['en']);
    // Under the picture, never over it: all the film's words are in the picture.
    await site.run(`${VIDEO}.currentTime = 20`);
    await site.until("document.querySelector('.film__caption').textContent.includes('Rules applied, not suggested')");
    assert.equal(await site.run("document.querySelector('.film__caption').lang"), 'en');
    assert.ok(await site.run("document.querySelector('.film__caption').getBoundingClientRect().top >= document.querySelector('.film__picture').getBoundingClientRect().bottom"));
    await choose('subtitles', 'off');
    assert.equal(await site.run("document.querySelector('.film__caption').checkVisibility()"), false);
    await choose('subtitles', 'en');
    await choose('speed', '1.5');
    site.asked.length = 0;
    await site.go('/en/');
    await new Promise((done) => setTimeout(done, 500));
    assert.equal(site.asked.filter((u) => !u.endsWith('.jpg')).length, 0, site.asked.join());
    await start();
    assert.deepEqual([await shown(), await v('playbackRate')], [['en'], 1.5]);
  });

  test('another language keeps the position, the playing, and the choices', async () => {
    await fresh();
    await start();
    await choose('subtitles', 'en');
    await choose('speed', '1.25');
    await site.run(`${VIDEO}.currentTime = 100`);
    await site.until(`${VIDEO}.currentTime >= 100`);
    await choose('language', 'it');
    await site.until(`${VIDEO}.currentSrc.endsWith('-it.mp4') && ${VIDEO}.currentTime > 99 && !${VIDEO}.paused`);
    near(await v('currentTime'), 100.5);
    assert.deepEqual([await shown(), await v('playbackRate')], [['en'], 1.25]);
    assert.match(await site.run("document.querySelector('[data-download]').href"), /-it\.mp4$/);
  });

  test('a chapter is a button: it moves the film and is marked as the current one', async () => {
    await fresh();
    await site.click('.film__chapters summary');
    await site.click('[data-at="133.733"]');
    await site.until(`${VIDEO}.currentTime > 133`);
    assert.equal(await v('paused'), true);
    assert.equal(await site.run("document.querySelector('[data-chapter]').textContent"), 'The app');
    assert.equal(await site.run("document.querySelector('[aria-current]').dataset.at"), '133.733');
    assert.match(await site.run("document.querySelector('.film__time').getAttribute('aria-valuetext')"), /2 minutes 13 seconds of 4 minutes 32 seconds, The app/);
  });

  test('the keyboard, while the focus is in the player', async () => {
    await fresh();
    await start();
    await focus('[data-do="toggle"]');
    await site.press('k');
    await site.until(`${VIDEO}.paused`);
    await site.run(`${VIDEO}.currentTime = 60`);
    const at = async (key, want) => {
      await site.press(key);
      await site.until(`Math.abs(${VIDEO}.currentTime - ${want}) < 1.5 && !${VIDEO}.seeking`);
    };
    await at('ArrowRight', 65);
    await at('ArrowLeft', 60);
    await at('l', 70);
    await at('j', 60);
    await at('5', 136);
    await at('Home', 0);
    await at('9', 244.8);
    await site.press('m');
    await site.until(muted(true));
    await site.press('c');
    assert.deepEqual(await shown(), ['it']);
    await site.press('ArrowDown');
    await site.until(`Math.abs(${VIDEO}.volume - 0.9) < 0.01`);
    // Space on a button presses that button, once.
    await site.press(' ');
    await site.until(`!${VIDEO}.paused`);
    // On the timeline the arrows move 5 seconds.
    await site.press('k');
    await site.run(`${VIDEO}.currentTime = 60`);
    await focus('.film__time');
    await at('ArrowUp', 65);
  });

  test('outside the player the same letters do nothing', async () => {
    await fresh();
    await site.run('document.activeElement.blur()');
    for (const key of ['k', 'm', 'c']) await site.press(key);
    assert.deepEqual([await v('paused'), await v('muted'), await shown()], [true, false, []]);
  });

  test('a space stands between a size and its unit', async () => {
    await fresh();
    assert.match(await site.run("document.querySelector('.film__downloads').innerText"), /\(\d+ MB\)/);
  });

  test('with the text spaced out nothing of the player is cut (WCAG 2.2 SC 1.4.12)', async () => {
    for (const width of [320, 1440]) {
      await fresh('/it/');
      await site.size(width);
      await site.run("document.head.insertAdjacentHTML('beforeend', '<style>* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important }</style>')");
      const cut = await site.run("[...document.querySelectorAll('.film__picture, .film__bar, .film__bar button, .film__start')].filter((e) => e.checkVisibility() && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)).map((e) => e.className || e.textContent)");
      assert.deepEqual(cut, [], `${width} px`);
    }
  });

  test('with storage refused the player still works', async () => {
    const { identifier } = await site.send('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } })" });
    try {
      await site.go('/en/');
      await start();
      await site.click('[data-do="music"]');
      await site.until(muted(true));
    } finally {
      await site.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
  });

  test('without script: the browser controls, the poster and both subtitle tracks', async () => {
    await site.send('Emulation.setScriptExecutionDisabled', { value: true });
    try {
      await fresh('/it/');
      assert.deepEqual([await v('controls'), await v('preload')], [true, 'none']);
      assert.equal(await site.run(`${VIDEO}.querySelectorAll('track').length`), 2);
      assert.equal(await site.run("['.film__bar', '.film__start'].some((s) => document.querySelector(s).checkVisibility())"), false);
    } finally {
      await site.send('Emulation.setScriptExecutionDisabled', { value: false });
    }
  });

  test('a film that cannot be fetched says so and offers the download', async () => {
    await fresh();
    site.gone.add('/film/emberdoor-v1-en.mp4');
    await site.click('.film__start');
    await site.until("document.querySelector('[data-error]').checkVisibility()");
    assert.match(await site.run("document.querySelector('[data-error]').textContent"), /could not be played.*Download/s);
  });

  for (const lang of ['en', 'it']) {
    test(`${lang}, 320 and 360 px: targets of 44 px and no sideways scroll (WCAG 2.2 SC 1.4.10, 2.5.8)`, async () => {
      for (const width of [320, 360]) {
        await fresh(`/${lang}/`);
        await site.size(width);
        await site.run("document.querySelectorAll('.film details').forEach((d) => { d.open = true; })");
        const small = await site.run(`[...document.querySelectorAll('.film :is(button, select, summary, input, .film__downloads a)')]
          .filter((e) => e.checkVisibility()).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 30), Math.round(r.width), Math.round(r.height)]; })
          .filter(([, w, h]) => w < 44 || h < 44)`);
        assert.deepEqual(small, []);
        // The whole page at 320 px; above it, the picture of the departments already reaches 2 px past 360.
        if (width === 320) assert.equal(await site.run('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0);
        const out = await site.run(`(() => { const s = document.querySelector('.film').getBoundingClientRect(); return [...document.querySelectorAll('.film *')].filter((e) => e.checkVisibility() && !e.closest('.film__names, .film__rail, .sr-only') && e.getBoundingClientRect().right > s.right + 1).map((e) => e.className || e.tagName); })()`);
        assert.deepEqual(out, [], `${width} px`);
      }
    });
  }
});
