/** Reading from the platform in the real app: only from the button, only questions, and with a stand-in for `gh`. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { deliveryText } from '../named-there.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';
import { answerAsPlatform, refuseEverybody, takeAway } from './stand-in-gh.mjs';

const PAGES = ['project', 'cycle', 'approvals'];

describe('reading a project from its platform', { skip: NO_STAND_IN }, () => {
  let s;
  const asked = async () => (await readFile(path.join(s.home, 'gh.txt'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const writeDelivery = (text) => writeFile(path.join(s.project, PRODUCT.folder, DELIVERY_NAME), text);
  const said = (words) => s.page.locator('#status', { hasText: words }).waitFor();
  const text = async (view) => { await goTo(s.page, view); return s.page.locator('main').innerText(); };
  before(async () => {
    s = await launch({ claude: false });
    await mkdir(path.join(s.project, PRODUCT.folder), { recursive: true });
    await writeDelivery(deliveryText());
    await answerAsPlatform(s, { wait: 60 });
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=node]').waitFor();
  });
  after(() => s?.close());

  test('opening the pages asks nothing; the button asks, says that it is working, and only questions leave', async () => {
    for (const view of PAGES) assert.match(await text(view), /Read from GitHub[\s\S]*only when you press the button/, view);
    assert.deepEqual(await asked(), []);
    await goTo(s.page, 'cycle');
    await s.page.locator('#ask-remote').press('Enter');
    await s.page.getByText('It can take a minute and a half').first().waitFor();
    await said('Read from the platform');
    assert.equal(await s.page.evaluate(() => document.activeElement.id), 'ask-remote', 'the focus stayed on the button');
    const all = await asked();
    assert.ok(all.length > 5);
    for (const args of all) assert.deepEqual([args.slice(0, 3), args.some((one) => /^(-f|-F|--field|--raw-field|--input|-X)/.test(one))], [['api', '--method', 'GET'], false]);
  });

  test('each page shows what was read, with when, and what waits for this person comes first', async () => {
    assert.match(await text('cycle'), /The last attempt failed[\s\S]*v1\.5\.0 waits for you[\s\S]*Latest release[\s\S]*v1\.4\.0[\s\S]*not measured[\s\S]*acme\/room-booking on GitHub, read on/);
    const home = await text('project');
    assert.ok(home.indexOf('What waits for you') < home.indexOf('Check this project'));
    assert.equal(await s.page.locator('#view-approvals').innerText().then((words) => /1/.test(words)), true, 'the navigation has the number');
    await s.page.locator('#see-decisions').click();
    await s.page.locator('[data-turn=mine]').waitFor();
    await s.page.locator('[data-turn=mine] [role=button], [data-turn=mine] button').first().click();
    await said('Opened');
    assert.equal((await s.opened()).at(-1), 'https://github.com/acme/room-booking/actions/runs/701', 'the decision is taken there');
    await goTo(s.page, 'cycle');
    await s.page.locator('#open-release').click();
    await s.app.evaluate(async () => { while (globalThis.opened.length < 2) await new Promise((go) => { setTimeout(go, 20); }); });
    assert.equal((await s.opened()).at(-1), 'https://github.com/acme/room-booking/releases/tag/v1.4.0');
  });

  test('no WCAG 2.2 AA problem that a program can find, and nothing wider than the page, also at the least size and 200%', async () => {
    await loadAxe(s);
    for (const theme of ['light', 'dark']) {
      await goTo(s.page, 'settings');
      await s.page.locator(`#theme-${theme}`).click();
      await s.page.locator(`html[data-theme=${theme}]`).waitFor();
      for (const view of PAGES) { await goTo(s.page, view); assert.deepEqual((await runAxe(s)).wrong, [], `${theme} ${view}`); }
    }
    await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); w.setContentSize(960, 640); w.webContents.setZoomFactor(2); });
    await s.page.locator('#open-menu').waitFor();
    for (const view of PAGES) {
      await goTo(s.page, view);
      await s.page.locator('#close-menu').waitFor({ state: 'detached' });
      assert.deepEqual(await s.script("(() => { const p = document.getElementById('page'); return [p.scrollWidth > p.clientWidth, [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length]; })()"), [false, 0], view);
    }
    await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); w.webContents.setZoomFactor(1); w.setContentSize(1280, 800); });
    await s.page.locator('#view-cycle').waitFor();
  });

  test('when another program changes the file, what was read goes from every page until it is read again', async () => {
    const number = () => s.page.locator('#view-approvals').innerText().then((words) => /1/.test(words));
    await writeDelivery(deliveryText({ names: { produzione: 'production-eu' } }));
    for (const view of PAGES) {
      await goTo(s.page, view);
      await s.page.locator('#remote-changed').waitFor();
      assert.doesNotMatch(await text(view), /v1\.[45]\.0|What waits for you|Nothing waits/, view);
    }
    assert.equal(await number(), false, 'the number is gone too');
    await writeDelivery(deliveryText({ names: { produzione: 'Production' } }));
    await s.page.locator('#ask-remote').click();
    await s.page.locator('[data-turn=mine]').waitFor();
    assert.equal(await s.page.locator('#remote-changed').count(), 0, 'the page has the file that was just read');
    assert.equal(await number(), true);
  });

  test('a reading that does not come takes the old facts away, says why, and leads to where it is put right', async () => {
    for (const [change, state, words] of [[refuseEverybody, 'signed-out', 'no account to use'], [takeAway, 'no-program', 'not on this computer']]) {
      await change(s);
      await goTo(s.page, 'cycle');
      await s.page.locator('#ask-remote').click();
      await s.page.locator(`[data-remote=${state}]`).waitFor();
      await said(words);
      for (const view of PAGES) assert.doesNotMatch(await text(view), /v1\.[45]\.0|Nothing waits/, `${state} ${view}`);
    }
    await s.page.locator('#fix-remote').click();
    await s.page.locator('[data-platform=github]').waitFor();
  });
});
