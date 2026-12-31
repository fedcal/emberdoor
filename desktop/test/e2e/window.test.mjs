/** The size, the zoom and full screen of the real window. It is drawn and not shown: see test/quiet. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { INNER_VIEWS, MORE_VIEWS, VIEWS } from '../../src/parts/index.mjs';
import { WIDTHS } from '../../src/ui/layout.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const KEY = process.platform === 'darwin' ? 'meta' : 'control';
const ANY_ACTION = '#page [role=main] [role=button], #page [role=main] button';
/** What a person comes to a page to do, where it is not the first button there. A new page needs nothing here. */
const PRIMARY = { project: '#run-doctor', connect: '[id^=toggle-]', config: '#review-form', approvals: '#open-example', cycle: '#go-next' };

const inWindow = (s, f, value) => s.app.evaluate(({ BrowserWindow, screen }, [text, v]) => new Function('window', 'screen', 'value', `return (${text})(window, screen, value)`)(BrowserWindow.getAllWindows()[0], screen, v), [String(f), value]);
const ask = (s, request) => s.script(`window.emberdoor.ask('display.change', ${JSON.stringify(request)})`);
const read = async (s) => { const { zoom, fullScreen } = (await s.script("window.emberdoor.ask('display.read')")).data; return { zoom, fullScreen }; };
const until = async (what, wanted) => {
  let last;
  for (let i = 0; i < 100; i += 1) {
    last = await what();
    if (last === wanted) return;
    await new Promise((resolve) => { setTimeout(resolve, 50); });
  }
  assert.equal(last, wanted);
};
const zoomIs = (s, zoom) => until(async () => (await read(s)).zoom, zoom);
/**
 * The page is drawn for its new size a moment after the window has it: until then the menu of before is still there. Its
 * width is rounded as React Native does it: innerWidth cuts 639.5 to 639, and the page is drawn for 640.
 */
const isDrawn = (s, zoom) => until(async () => {
  const [width] = await inWindow(s, (w) => w.getContentSize());
  return s.script(`Math.abs(innerWidth * ${zoom / 100} - ${width}) < 20 && (Math.round(visualViewport.width * visualViewport.scale) < ${WIDTHS.medium}) === Boolean(document.getElementById('open-menu'))`);
}, true);
const fullScreenIs = (s, on) => until(async () => (await read(s)).fullScreen, on);
/** Typed the way the system gives a key to the window, so that the main process sees it first. */
const type = (s, keyCode, modifiers = [KEY]) => inWindow(s, (w, _screen, v) => { for (const kind of ['keyDown', 'keyUp']) w.webContents.sendInputEvent({ type: kind, ...v }); }, { keyCode, modifiers });

/** Everything that is wider than its place, or past the edge of the window. */
const CUT = `(() => {
  const page = document.getElementById('page');
  const wrong = page.scrollWidth > page.clientWidth ? ['the page scrolls sideways: ' + page.scrollWidth + ' in ' + page.clientWidth] : [];
  for (const e of document.querySelectorAll('#root *')) {
    // The light behind the page goes past the edges on purpose, and holds no words.
    if (e.closest('#skip, [aria-hidden=true]')) continue;
    const r = e.getBoundingClientRect(), style = getComputedStyle(e);
    if (r.width === 0 || r.height === 0) continue;
    const name = (e.id || e.textContent.slice(0, 30)) + ' ';
    if (r.left < -1 || r.right > innerWidth + 1) wrong.push(name + 'is past the edge');
    if (style.overflowX !== 'visible' && e !== page && e.localName !== 'select' && e.scrollWidth > e.clientWidth + 1) wrong.push(name + 'is cut');
  }
  return wrong;
})()`;

/** Whether what has the focus is what we look for, and can be seen whole or fills the page. */
const HAS_FOCUS = (selector) => `(() => {
  const e = document.activeElement;
  if (!e.matches(${JSON.stringify(selector)})) return null;
  const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { free: top === e || e.contains(top), whole: r.top >= -1 && r.bottom <= innerHeight + 1 };
})()`;

async function reach(s, selector) {
  await s.script("document.getElementById('page').focus()");
  for (let i = 0; i < 120; i += 1) {
    await s.page.keyboard.press('Tab');
    const found = await s.script(HAS_FOCUS(selector));
    if (found) return found;
  }
  return null;
}

describe('the window', () => {
  let s;
  before(async () => {
    s = await launch();
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator(`[data-program=${NO_STAND_IN ? 'claude' : 'emberdoor'}][data-state=found]`).waitFor();
  });
  after(() => s?.close());

  test('opens at its size, or at the size of a smaller screen, and has a minimum', async () => {
    const { bounds, minimum, area } = await inWindow(s, (w, screen) => ({ bounds: w.getBounds(), minimum: w.getMinimumSize(), area: screen.getPrimaryDisplay().workArea }));
    assert.deepEqual([bounds.width, bounds.height], [Math.min(1280, area.width), Math.min(800, area.height)]);
    assert.deepEqual(minimum, [Math.min(960, area.width), Math.min(640, area.height)]);
    assert.ok(bounds.x >= area.x && bounds.y >= area.y && bounds.x + bounds.width <= area.x + area.width && bounds.y + bounds.height <= area.y + area.height);
  });

  test('the keys, the wheel and a pinch change the zoom by the same steps', async (t) => {
    // A key left down by a test that failed would change what Tab does in the next ones, and so would its zoom.
    t.after(async () => { await s.page.keyboard.up('Control'); await ask(s, { zoom: 100 }); });
    const width = () => s.script('innerWidth');
    const usual = await width();
    await type(s, 'Plus');
    await zoomIs(s, 110);
    assert.ok(Math.abs((await width()) - usual / 1.1) <= 2, 'the page has less room');
    await type(s, '-');
    await type(s, '-');
    await zoomIs(s, 90);
    await type(s, '0');
    await zoomIs(s, 100);
    // Chromium gives a page a pinch as a wheel with Control held.
    await s.page.keyboard.down('Control');
    await s.page.mouse.wheel(0, -100);
    await zoomIs(s, 110);
    // Four small movements are one pinch only when they follow each other closely: sent together, so that a slow computer does not part them.
    await s.script("window.wheelsHeard = []; window.addEventListener('wheel', (e) => { window.wheelsHeard.push([e.deltaY, Math.round(e.timeStamp), e.ctrlKey]); }, { capture: true, passive: true })");
    await Promise.all([1, 2, 3, 4].map(() => s.page.mouse.wheel(0, 10)));
    try { await zoomIs(s, 100); } catch (error) { throw new Error(`${error.message}\nthe page heard (movement, time, Control): ${JSON.stringify(await s.script('window.wheelsHeard'))}`); }
    await s.page.keyboard.up('Control');
    assert.equal(await inWindow(s, (w) => w.webContents.getZoomFactor()), 1);
  });

  test('a value outside the list is refused, and nothing changes', async () => {
    for (const wrong of [{ zoom: 137 }, { zoom: '125' }, { zoom: 1000 }, { fullScreen: 'yes' }, { zoom: 125, fullScreen: true }, { bounds: { x: 0 } }, null]) assert.deepEqual(await ask(s, wrong), { ok: false, error: 'unexpected' }, JSON.stringify(wrong));
    assert.deepEqual(await read(s), { zoom: 100, fullScreen: false });
  });

  test('the page hears of full screen from the system, and Escape is first for what is open', async () => {
    // Nobody asked from the page: only the news can have told it, and without it Escape would do nothing.
    await inWindow(s, (w) => { w.setFullScreen(true); });
    await fullScreenIs(s, true);
    await s.script("(() => { const d = document.createElement('div'); d.id = 'planted'; d.setAttribute('role', 'dialog'); document.body.append(d); })()");
    await s.page.keyboard.press('Escape');
    // An answer that comes after the key shows that the key was dealt with.
    assert.equal((await read(s)).fullScreen, true);
    await s.script("document.getElementById('planted').remove()");
    await s.page.keyboard.press('Escape');
    await fullScreenIs(s, false);
  });

  for (const language of ['en', 'it']) for (const size of ['960 x 640', '1280 x 800', '1440 x 900', 'full screen']) {
    for (const zoom of [80, 100, 200]) {
      test(`every page in ${language} at ${size} and ${zoom}%: nothing sideways, nothing cut, the main action reached with the keyboard`, async (t) => {
        if (size === 'full screen') await ask(s, { fullScreen: true });
        else {
          const wanted = size.split(' x ').map(Number);
          const got = await inWindow(s, (w, _screen, v) => { w.setSize(...v); return w.getSize(); }, wanted);
          if (got.some((side, i) => side < wanted[i])) return t.skip(`this screen is smaller: ${got.join(' x ')}`);
        }
        await ask(s, { zoom });
        await zoomIs(s, zoom);
        await isDrawn(s, zoom);
        await goTo(s.page, 'settings');
        await s.page.locator(`#language-${language}`).click();
        for (const view of [...VIEWS, ...MORE_VIEWS, ...INNER_VIEWS]) {
          const action = PRIMARY[view] ?? ANY_ACTION;
          await goTo(s.page, view);
          await s.page.locator(action).first().waitFor();
          assert.deepEqual(await s.script(CUT), [], view);
          assert.match(await s.page.locator('#foot').innerText(), new RegExp(path.basename(s.project)), `${view}: the footer names the project`);
          assert.deepEqual(await reach(s, action), { free: true, whole: true }, `${view}: the main action`);
        }
        await ask(s, { zoom: 100 });
        await ask(s, { fullScreen: false });
        return undefined;
      });
    }
  }
});

describe('closing with changes that are not saved', () => {
  test('asks first; staying keeps what was written and the window goes on working, leaving closes the app', async () => {
    const s = await launch({ claude: false });
    try {
      await s.chooseFolder(s.project);
      await s.page.locator('#choose').click();
      await s.page.locator('#view-config').click();
      const name = s.page.locator('#tenant');
      const windows = () => s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
      await name.click();
      await s.page.keyboard.type('Payments');
      await s.answerClosing(0);
      await ask(s, { fullScreen: true });
      for (const close of ['window', 'app']) {
        await s.app.evaluate(({ app, BrowserWindow }, what) => { globalThis.asked = null; if (what === 'app') app.quit(); else BrowserWindow.getAllWindows()[0].close(); }, close);
        await until(async () => (await s.asked())?.message, 'Close without saving?');
        assert.deepEqual([await windows(), await name.inputValue()], [1, 'Payments'], close);
      }
      const { defaultId, cancelId, buttons } = await s.asked();
      assert.deepEqual([defaultId, cancelId, buttons], [0, 0, ['Go back', 'Close without saving']]);
      await ask(s, { fullScreen: false });
      await fullScreenIs(s, false);
      await ask(s, { zoom: 125 });
      await zoomIs(s, 125);
      await s.answerClosing(1);
      await s.app.evaluate(({ app }) => { setTimeout(() => app.quit(), 50); });
      assert.equal(await s.left(), 0);
    } finally { await s.close(); }
  });

  test('a written configuration closes with no question', async () => {
    const s = await launch({ claude: false });
    try {
      await s.chooseFolder(s.project);
      await s.page.locator('#choose').click();
      await s.page.locator('#view-config').click();
      await s.page.locator('#tenant').fill('payments');
      for (const [list, item] of [['components', { id: 'app', path: '.', stack: 'node' }], ['environments', { id: 'live' }]]) {
        await s.page.locator(`[id="${list}.add"]`).click();
        for (const [name, text] of Object.entries(item)) await s.page.locator(`[id="${list}.0.${name}"]`).fill(text);
      }
      await s.page.locator('[id="environments.0.role"] input').first().check();
      await s.page.locator('#review-form').click();
      await s.answerDialogs(1);
      await s.page.locator('#write-form').click();
      await s.page.locator('#status', { hasText: 'The file is written.' }).waitFor();
      await s.app.evaluate(({ app }) => { setTimeout(() => app.quit(), 50); });
      assert.equal(await s.left(), 0, 'an unanswered question would have kept it open');
    } finally { await s.close(); }
  });
});

describe('the footer', () => {
  test('names the project that is open, also after another one is opened, and says "example" on every screen of the example', async () => {
    const s = await launch({ claude: false });
    try {
      const foot = () => s.page.locator('#foot').innerText();
      const other = path.join(s.home, 'invoices');
      await mkdir(other);
      for (const folder of [s.project, other]) {
        await s.chooseFolder(folder);
        await goTo(s.page, 'project');
        await s.page.locator('#choose').click();
        await until(async () => (await foot()).includes(path.basename(folder)), true);
      }
      await goTo(s.page, 'approvals');
      await s.page.locator('#open-example').click();
      for (const view of [...VIEWS, ...MORE_VIEWS]) {
        await goTo(s.page, view);
        assert.match(await foot(), /Example open/, view);
      }
    } finally { await s.close(); }
  });
});

describe('a display that is small, or gone', () => {
  /** Only what the system says of its screens is replaced, in the main process; the window reacts as to the real news. */
  const screens = (s, areas, news) => s.app.evaluate(({ screen }, [list, name]) => {
    const all = list.map((workArea) => ({ workArea }));
    screen.getPrimaryDisplay = () => all[0];
    screen.getAllDisplays = () => all;
    screen.emit(name);
  }, [areas, news]);
  const bounds = (s) => inWindow(s, (w) => w.getBounds());
  const inside = (box, area) => box.x >= area.x && box.y >= area.y && box.x + box.width <= area.x + area.width && box.y + box.height <= area.y + area.height;

  test('on a display smaller than the minimum the window is inside it, the page scrolls and the main action is reached', async () => {
    const s = await launch({ claude: false });
    try {
      const small = { x: 0, y: 30, width: 700, height: 500 };
      await screens(s, [small], 'display-metrics-changed');
      await until(async () => inside(await bounds(s), small), true);
      assert.equal(await s.script("(() => { const p = document.getElementById('page'); p.scrollTop = p.scrollHeight; return p.scrollHeight > p.clientHeight && p.scrollTop > 0; })()"), true);
      assert.deepEqual(await s.script(CUT), []);
      assert.deepEqual(await reach(s, '#choose'), { free: true, whole: true });
    } finally { await s.close(); }
  });

  test('when the display it is on is removed, the window comes back to the one that is left', async () => {
    const s = await launch({ claude: false });
    try {
      const [one, two] = [{ x: 0, y: 30, width: 1400, height: 850 }, { x: 4000, y: 30, width: 1400, height: 850 }];
      await screens(s, [one, two], 'display-metrics-changed');
      await inWindow(s, (w, _screen, v) => { w.setBounds(v); }, { x: 4100, y: 100, width: 1100, height: 700 });
      await screens(s, [one], 'display-removed');
      await until(async () => inside(await bounds(s), one), true);
    } finally { await s.close(); }
  });

  test('a place saved on a display that is not there any more opens on the one there is', async () => {
    const first = await launch({ claude: false });
    let last = first;
    try {
      await first.stop();
      await writeFile(path.join(first.data, 'window.json'), JSON.stringify({ format: 1, value: { zoom: 125, bounds: { x: 60000, y: 60000, width: 1100, height: 700 }, maximized: false, fullScreen: false } }));
      last = await launch({ claude: false, again: first.home });
      await zoomIs(last, 125);
      const area = await inWindow(last, (_w, screen) => screen.getPrimaryDisplay().workArea);
      assert.equal(inside(await bounds(last), area), true, JSON.stringify(await bounds(last)));
    } finally { await last.close(); }
  });
});

describe('the window after the app was closed', () => {
  const place = (s) => inWindow(s, (w) => ({ bounds: w.getNormalBounds(), full: w.isFullScreen(), large: w.isMaximized() }));

  test('comes back with its size, place, zoom and full screen, and a damaged file gives the usual ones', async () => {
    const first = await launch({ claude: false });
    let last = first;
    try {
      const usual = await place(first);
      // Inside what this screen has free, or the app rightly makes it smaller when it opens again.
      const area = await inWindow(first, (_w, screen) => screen.getPrimaryDisplay().workArea);
      const wanted = { x: area.x + 7, y: area.y + 5, width: Math.min(1010, area.width - 7), height: Math.min(690, area.height - 5) };
      const bounds = await inWindow(first, (w, _screen, v) => { w.setBounds(v); return w.getBounds(); }, wanted);
      assert.notDeepEqual(bounds, usual.bounds);
      await ask(first, { zoom: 150 });
      await inWindow(first, (w) => w.maximize());
      await ask(first, { fullScreen: true });
      assert.notEqual(await first.stop(), null, 'it closed by itself');

      last = await launch({ claude: false, again: first.home });
      await zoomIs(last, 150);
      await fullScreenIs(last, true);
      assert.deepEqual(await place(last), { bounds, full: true, large: true });
      assert.equal(await inWindow(last, (w) => w.webContents.getZoomFactor()), 1.5);
      await last.stop();

      const file = path.join(first.data, 'window.json');
      assert.equal(JSON.parse(await readFile(file, 'utf8')).value.zoom, 150);
      await writeFile(file, '{"format":1,"value":{"zoom":137,"bounds":{"x":"a","width":-4},"maximized":1,"fullScreen":"yes"}}');
      last = await launch({ claude: false, again: first.home });
      await zoomIs(last, 100);
      assert.deepEqual(await place(last), usual);
    } finally { await last.close(); }
  });
});
