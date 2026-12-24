/** A project of somebody else, in the real app: its file has credentials in it, or more than a page can draw. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { goTo, launch } from './launch.mjs';

const WORD = 'hunter2-Hunter2';
const FILE = {
  schema: 'tenant.v1', tenant: 'payments', dbPassword: WORD,
  forge: { provider: 'github', repository: 'example/payments', credentials: { token: WORD } },
  components: [{ id: 'api', path: 'api', stack: 'node' }],
  environments: [{ schema: 'environment.v1', id: 'live', role: 'production', order: 1, url: `https://me:${WORD}@pay.example.com/?k=${WORD}` }],
};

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

  test('its credentials are on no page, and the pages say what they left out', async () => {
    await goTo(s.page, 'cycle');
    await s.page.getByText('https://pay.example.com', { exact: true }).waitFor();
    await s.page.getByText('The address in the file holds more').waitFor();
    assert.ok(!(await held()).includes(WORD));
    await goTo(s.page, 'config');
    await s.page.getByText('What the file has here may be a password').first().waitFor();
    assert.ok(!(await held()).includes(WORD));
  });

  test('87,000 parts are counted and not drawn, and every other page goes on working', async () => {
    await write(JSON.stringify({ ...FILE, components: Array(87_000).fill({}) }));
    await goTo(s.page, 'project');
    await goTo(s.page, 'config');
    await s.page.getByText(/the file has 87000 entries under .*may have 50\./).waitFor();
    await goTo(s.page, 'settings');
    await s.page.locator('h1').waitFor();
  });

  test('a page that ends is opened again and says so', async () => {
    await s.app.evaluate(({ BrowserWindow }) => {
      const { webContents } = BrowserWindow.getAllWindows()[0];
      const again = new Promise((resolve) => { webContents.once('did-finish-load', resolve); });
      webContents.forcefullyCrashRenderer();
      return again;
    });
    // The test tool gives up on a page that has crashed, so this asks the window itself.
    const said = await s.script(`new Promise((resolve) => {
      const look = () => { const text = document.body.innerText; if (text.includes('stopped working')) resolve(text); else setTimeout(look, 50); };
      look();
    })`);
    assert.match(said, /opened it again/);
    assert.match(said, /payments/, 'with the project that was open');
  });
});
