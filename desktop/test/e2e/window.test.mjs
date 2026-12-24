/** The size, the zoom and full screen of the real window. It is drawn and not shown: see test/quiet. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { launch } from './launch.mjs';

const WINDOWS = process.platform === 'win32';
const KEY = process.platform === 'darwin' ? 'meta' : 'control';
/** Each page, and what a person comes there to do. */
const PRIMARY = { project: '#choose', connect: '[id^=toggle-]', config: '#save', approvals: 'article [role=button], article button', contributors: '#page [role=main] [role=button], #page [role=main] button', about: '#page [role=main] [role=button], #page [role=main] button' };

const inWindow = (s, f, value) => s.app.evaluate(({ BrowserWindow, screen }, [text, v]) => new Function('window', 'screen', 'value', `return (${text})(window, screen, value)`)(BrowserWindow.getAllWindows()[0], screen, v), [String(f), value]);
const zoomShown = (s, zoom) => s.page.locator('#zoom', { hasText: `${zoom}%` }).waitFor();
const ask = (s, request) => s.script(`window.foundry.ask('display.change', ${JSON.stringify(request)})`);
const read = async (s) => { const { zoom, fullScreen } = (await s.script("window.foundry.ask('display.read')")).data; return { zoom, fullScreen }; };
/** Typed the way the system gives a key to the window, so that the main process sees it first. */
const type = (s, keyCode, modifiers = [KEY]) => inWindow(s, (w, _screen, v) => { for (const kind of ['keyDown', 'keyUp']) w.webContents.sendInputEvent({ type: kind, ...v }); }, { keyCode, modifiers });

/** Everything that is wider than its place, or past the edge of the window. */
const CUT = `(() => {
  const page = document.getElementById('page');
  const wrong = page.scrollWidth > page.clientWidth ? ['the page scrolls sideways: ' + page.scrollWidth + ' in ' + page.clientWidth] : [];
  for (const e of document.querySelectorAll('#root *')) {
    if (e.closest('#skip')) continue;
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

describe('the window', { skip: WINDOWS }, () => {
  let s;
  before(async () => {
    s = await launch();
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=foundry][data-state=found]').waitFor();
  });
  after(() => s?.close());

  test('opens at its size, or at the size of a smaller screen, and has a minimum', async () => {
    const { bounds, minimum, area } = await inWindow(s, (w, screen) => ({ bounds: w.getBounds(), minimum: w.getMinimumSize(), area: screen.getPrimaryDisplay().workArea }));
    assert.deepEqual([bounds.width, bounds.height], [Math.min(1280, area.width), Math.min(800, area.height)]);
    assert.deepEqual(minimum, [Math.min(960, area.width), Math.min(640, area.height)]);
    assert.ok(bounds.x >= area.x && bounds.y >= area.y && bounds.x + bounds.width <= area.x + area.width && bounds.y + bounds.height <= area.y + area.height);
  });

  test('the keys, the wheel, a pinch and the page change the zoom by the same steps', async () => {
    const width = () => s.script('innerWidth');
    const usual = await width();
    await type(s, 'Plus');
    await zoomShown(s, 110);
    assert.ok(Math.abs((await width()) - usual / 1.1) <= 2, 'the page has less room');
    await type(s, '-');
    await type(s, '-');
    await zoomShown(s, 90);
    await type(s, '0');
    await zoomShown(s, 100);
    await s.page.locator('#zoom-in').click();
    await zoomShown(s, 110);
    await s.page.locator('#zoom-reset').click();
    await zoomShown(s, 100);
    // Chromium gives a page a pinch as a wheel with Control held.
    await s.page.keyboard.down('Control');
    await s.page.mouse.wheel(0, -100);
    await zoomShown(s, 110);
    for (let i = 0; i < 4; i += 1) await s.page.mouse.wheel(0, 10);
    await zoomShown(s, 100);
    await s.page.keyboard.up('Control');
    assert.equal(await inWindow(s, (w) => w.webContents.getZoomFactor()), 1);
  });

  test('a value outside the list is refused, and nothing changes', async () => {
    for (const wrong of [{ zoom: 137 }, { zoom: '125' }, { zoom: 1000 }, { fullScreen: 'yes' }, { zoom: 125, fullScreen: true }, { bounds: { x: 0 } }, null]) assert.deepEqual(await ask(s, wrong), { ok: false, error: 'unexpected' }, JSON.stringify(wrong));
    assert.deepEqual(await read(s), { zoom: 100, fullScreen: false });
  });

  test('full screen has a visible way out, and Escape is first for what is open', async () => {
    await s.page.locator('#full-screen').click();
    await s.page.locator('#leave-full-screen').waitFor();
    assert.deepEqual(await read(s), { zoom: 100, fullScreen: true });
    await s.script("(() => { const d = document.createElement('div'); d.id = 'planted'; d.setAttribute('role', 'dialog'); document.body.append(d); })()");
    await s.page.keyboard.press('Escape');
    // An answer that comes after the key shows that the key was dealt with.
    assert.equal((await read(s)).fullScreen, true);
    await s.script("document.getElementById('planted').remove()");
    await s.page.keyboard.press('Escape');
    await s.page.locator('#leave-full-screen').waitFor({ state: 'detached' });
    await s.page.locator('#full-screen').click();
    await s.page.locator('#leave-full-screen').click();
    await s.page.locator('#leave-full-screen').waitFor({ state: 'detached' });
    assert.equal((await read(s)).fullScreen, false);
  });

  for (const size of ['960 x 640', '1440 x 900', 'full screen']) {
    for (const zoom of [100, 200]) {
      test(`every page at ${size} and ${zoom}%: nothing sideways, nothing cut, the main action reached with the keyboard`, async (t) => {
        if (size === 'full screen') await ask(s, { fullScreen: true });
        else {
          const wanted = size.split(' x ').map(Number);
          const got = await inWindow(s, (w, _screen, v) => { w.setSize(...v); return w.getSize(); }, wanted);
          if (got.some((side, i) => side < wanted[i])) return t.skip(`this screen is smaller: ${got.join(' x ')}`);
        }
        await ask(s, { zoom });
        await zoomShown(s, zoom);
        for (const [view, action] of Object.entries(PRIMARY)) {
          await s.page.locator(`#view-${view}`).click();
          await s.page.locator(`#view-${view}[aria-current=page]`).waitFor();
          await s.page.locator(action).first().waitFor();
          assert.deepEqual(await s.script(CUT), [], view);
          assert.deepEqual(await reach(s, action), { free: true, whole: true }, `${view}: the main action`);
        }
        await ask(s, { zoom: 100 });
        await ask(s, { fullScreen: false });
        return undefined;
      });
    }
  }
});

describe('the window after the app was closed', { skip: WINDOWS }, () => {
  const place = (s) => inWindow(s, (w) => ({ bounds: w.getNormalBounds(), full: w.isFullScreen(), large: w.isMaximized() }));

  test('comes back with its size, place, zoom and full screen, and a damaged file gives the usual ones', async () => {
    const first = await launch({ claude: false });
    let last = first;
    try {
      const usual = await place(first);
      const { x, y } = usual.bounds;
      const bounds = await inWindow(first, (w, _screen, v) => { w.setBounds(v); return w.getBounds(); }, { x: x + 7, y: y + 5, width: 1010, height: 690 });
      await ask(first, { zoom: 150 });
      await inWindow(first, (w) => w.maximize());
      await ask(first, { fullScreen: true });
      assert.notEqual(await first.stop(), null, 'it closed by itself');

      last = await launch({ claude: false, again: first.home });
      await zoomShown(last, 150);
      await last.page.locator('#leave-full-screen').waitFor();
      assert.deepEqual(await place(last), { bounds, full: true, large: true });
      assert.equal(await inWindow(last, (w) => w.webContents.getZoomFactor()), 1.5);
      await last.stop();

      const file = path.join(first.data, 'window.json');
      assert.equal(JSON.parse(await readFile(file, 'utf8')).value.zoom, 150);
      await writeFile(file, '{"format":1,"value":{"zoom":137,"bounds":{"x":"a","width":-4},"maximized":1,"fullScreen":"yes"}}');
      last = await launch({ claude: false, again: first.home });
      await zoomShown(last, 100);
      assert.deepEqual(await place(last), usual);
    } finally { await last.close(); }
  });
});
