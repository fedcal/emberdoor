/** A project of somebody else, in the real app: its file has credentials in it, or more than a page can draw. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { ASK_MS, UNANSWERED } from '../../src/main/page-watch.mjs';
import { followEnding } from './ending.mjs';
import { goTo, launch } from './launch.mjs';

const WORD = 'hunter2-Hunter2';
const FILE = {
  schema: 'tenant.v1', tenant: 'payments', dbPassword: WORD,
  forge: { provider: 'github', repository: 'example/payments', credentials: { token: WORD } },
  components: [{ id: 'api', path: 'api', stack: 'node' }],
  environments: [{ schema: 'environment.v1', id: 'live', role: 'production', order: 1, url: `https://me:${WORD}@pay.example.com/?k=${WORD}` }],
};

/** Each test ends after this: one that waits for ever would hold the computer. */
const LIMIT = { timeout: 90_000 };

describe('a project that comes from somebody else', () => {
  let s;
  const write = (file) => writeFile(path.join(s.project, DELIVERY_FILE), typeof file === 'string' ? file : JSON.stringify(file, null, 2));
  /** All that the page holds, what is typed in its fields included. */
  const held = () => s.page.evaluate(() => document.documentElement.outerHTML + [...document.querySelectorAll('input, textarea')].map(({ value }) => value).join('\n'));

  before(async () => {
    s = await launch();
    await mkdir(path.dirname(path.join(s.project, DELIVERY_FILE)), { recursive: true });
    await write(FILE);
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
  });
  after(() => s?.close());

  test('its credentials are on no page, and the pages say what they left out', LIMIT, async () => {
    await goTo(s.page, 'cycle');
    await s.page.getByText('https://pay.example.com', { exact: true }).waitFor();
    await s.page.getByText('The address in the file holds more').waitFor();
    assert.ok(!(await held()).includes(WORD));
    await goTo(s.page, 'config');
    await s.page.getByText('What the file has here may be a password').first().waitFor();
    assert.ok(!(await held()).includes(WORD));
  });

  test('87,000 parts are counted and not drawn, and every other page goes on working', LIMIT, async () => {
    await write(JSON.stringify({ ...FILE, components: Array(87_000).fill({}) }));
    // A file is read when its project opens, and when the person says so.
    await s.page.locator('#load-form').first().click();
    await s.page.getByText(/the file has 87000 entries under .*may have 50\./).waitFor();
    await goTo(s.page, 'settings');
    await s.page.locator('h1').waitFor();
  });

  test('70 environments: each step under the one before, and every place inside its card', LIMIT, async () => {
    await write({ ...FILE, environments: Array.from({ length: 70 }, (_, i) => ({ schema: 'environment.v1', id: `e${i + 1}`, role: 'other', order: i + 1 })) });
    await goTo(s.page, 'project');
    await s.page.locator('[data-step]').nth(49).waitFor();
    const over = await s.page.evaluate(() => [...document.querySelectorAll('[data-step]')].map((step) => step.getBoundingClientRect())
      .filter((box, i, all) => i > 0 && box.top < all[i - 1].bottom && box.left < all[i - 1].right).length);
    assert.equal(over, 0, 'steps drawn over the one before');
    await goTo(s.page, 'cycle');
    await s.page.getByText('The file names 70 environments').first().waitFor();
    const wide = await s.page.evaluate(() => { const page = document.getElementById('page'); return page.scrollWidth - page.clientWidth; });
    assert.equal(wide, 0, 'the page is wider than its window');
  });

  // The first is a crash. In the second the page goes on for ever, so nothing in the system ends it: the app has to see it.
  for (const [what, within, end] of [
    ['ends', 10_000, (contents) => contents.forcefullyCrashRenderer()],
    ['is frozen', (UNANSWERED + 2) * ASK_MS, (contents) => { contents.executeJavaScript('for (;;);').catch(() => {}); }],
  ]) test(`a page that ${what} is opened again and says so`, LIMIT, async (t) => {
    const ending = await followEnding(s.app, within);
    const opened = s.app.evaluate(({ BrowserWindow }, act) => {
      const { webContents } = BrowserWindow.getAllWindows()[0];
      const again = new Promise((resolve) => { webContents.once('did-finish-load', resolve); });
      new Function('contents', `(${act})(contents)`)(webContents);
      return again;
    }, String(end));
    t.diagnostic(await ending());
    await opened;
    // The test tool gives up on a page that has crashed, so this asks the window itself.
    const said = await s.script(`new Promise((resolve) => {
      const until = Date.now() + 60_000;
      const look = () => { const text = document.body.innerText; if (text.includes('stopped working') || Date.now() > until) resolve(text); else setTimeout(look, 50); };
      look();
    })`);
    assert.match(said, /opened it again/);
    assert.match(said, /payments/, 'with the project that was open');
  });
});
