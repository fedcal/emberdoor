import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch, PLANTED } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';
import { SOURCE as CONTRIBUTORS } from '../../scripts/bundle-contributors.mjs';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { SET_UP } from '../../src/core/identity.mjs';
import { commandsOf } from '../../src/core/part.mjs';
import { INNER_VIEWS, MORE_VIEWS, PARTS, VIEWS as MAIN_VIEWS } from '../../src/parts/index.mjs';

const WINDOWS = process.platform === 'win32';
/** Every page the app has, so that a new one is looked at too. */
const VIEWS = [...MAIN_VIEWS, ...MORE_VIEWS, ...INNER_VIEWS];

describe('a project, from opening it to a decision', () => {
  let s;
  before(async () => { s = await launch(); });
  after(() => s?.close());

  test('opens a folder and finds Claude Code and Emberdoor', async (t) => {
    // Many sizes depend on it, and on a computer that nobody sees it is in no other place.
    t.diagnostic(await s.app.evaluate(({ screen }) => { const { bounds, workArea, scaleFactor } = screen.getPrimaryDisplay(); return `the screen: ${JSON.stringify({ bounds, workArea, scaleFactor })}`; }));
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=claude][data-state=found]').waitFor();
    assert.match(await s.page.locator('[data-program=claude]').innerText(), /9\.8\.7/);
    assert.equal(await s.page.locator('[data-program=emberdoor]').getAttribute('data-state'), WINDOWS ? 'unknown' : 'found');
    assert.equal(await s.page.locator('h1').evaluate((e) => e === document.activeElement), true, 'focus went to the title');
  });

  test('runs the real emberdoor doctor and shows its checks', async (t) => {
    await s.page.locator('#run-doctor').click();
    await s.page.locator('#doctor-result').waitFor({ timeout: 70_000 });
    const verdict = await s.page.locator('#doctor-result').getAttribute('data-verdict');
    if (NO_STAND_IN) { assert.equal(verdict, 'not-run'); return t.skip(NO_STAND_IN); }
    assert.equal(verdict, 'not-set-up', 'this empty project was never set up: that is not a failure');
    assert.ok((await s.page.locator('[data-check]').count()) > 3);
    const said = await s.page.locator('#doctor-result').innerText();
    assert.ok(said.includes(`Folder examined: ${s.project}`) && !said.includes('another folder'), said);
    assert.ok(said.includes(SET_UP) && !said.includes('emberdoor init'), said);
    assert.equal(await s.page.locator('#set-up-claude').innerText(), 'Open Claude Code in this folder');
    assert.deepEqual(await readdir(s.project), [], 'the step is the person’s: the app wrote nothing');
    assert.deepEqual([...new Set(await s.questions())].sort(), ['--version', 'plugin list --json'], 'Claude Code was asked nothing else');
  });

  test('the programs it starts are given no token of the app', { skip: NO_STAND_IN }, async () => {
    const given = await s.given();
    assert.match(given, /^PATH=\//m, 'the environment was written down');
    assert.ok(!given.includes(PLANTED));
  });

  test('the Connect view shows a state for each platform, and a guide with every part', async () => {
    await s.page.locator('#view-connect').click();
    assert.equal(await s.page.locator('[data-platform=emberdoor]').getAttribute('data-connection'), WINDOWS ? 'unchecked' : 'not-connected', 'this empty project was never set up');
    assert.equal(await s.page.locator('[data-connection=connected]').count(), 0);
    await s.page.locator('#toggle-emberdoor').press('Enter');
    for (const part of ['steps', 'check', 'disconnect']) await s.page.locator(`#guide-emberdoor [data-part=${part}]`).waitFor();
    const platform = s.page.locator('[data-platform]:not([data-platform=emberdoor])').first();
    assert.equal(await platform.getAttribute('data-connection'), 'unchecked');
    assert.equal(await s.page.locator('#toggle-emberdoor').evaluate((e) => e === document.activeElement), true, 'focus stayed on the button');
    assert.equal(await s.page.locator('main input').count(), 0, 'no field asks for a value');
    const [guide] = await s.opening(() => s.page.locator('[id^=link-emberdoor-]').first().click());
    assert.match(guide, /^https:\/\//);
    await platform.locator('[aria-expanded]').click();
    for (const part of ['steps', 'permissions', 'check', 'disconnect', 'paid', 'missing']) await platform.locator(`[data-part=${part}]`).waitFor();
    assert.ok((await s.page.locator('[data-unavailable]').count()) > 0);
  });

  test('the zoom and full screen can be changed from the foot and from Settings, and the way out is always there', async () => {
    const zoomIs = (id, value) => s.page.locator(id, { hasText: `${value}%` }).waitFor();
    await s.page.locator('#zoom-in').click();
    await zoomIs('#foot', 110);
    await s.page.locator('#view-settings').click();
    await zoomIs('main', 110);
    await s.page.locator('#settings-zoom-reset').click();
    await zoomIs('#foot', 100);
    assert.equal(await s.page.locator('#settings-zoom-reset').getAttribute('aria-disabled'), 'true');
    await s.page.locator('#full-screen').click();
    await s.page.locator('#full-screen', { hasText: 'Leave full screen' }).waitFor();
    await s.page.locator('#view-about').click();
    await s.page.locator('#page').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await s.page.locator('#full-screen').click();
    await s.page.locator('#full-screen', { hasText: /^Full screen$/ }).waitFor();
  });

  test('the app says who made it, that it is independent, and whose software it contains, with no network', async () => {
    assert.deepEqual(await s.opening(() => s.page.locator('#author').click()), ['https://federicocalo.dev/en/']);
    await s.page.locator('#view-about').click();
    assert.deepEqual(await s.opening(() => s.page.locator('#about-problem', { hasText: 'Report a problem' }).click()), ['https://github.com/fedcal/emberdoor/issues/new/choose']);
    assert.deepEqual(await s.opening(() => s.page.locator('#about-privacy', { hasText: 'Read the privacy page' }).click()), ['https://emberdoor.federicocalo.dev/en/project/app-privacy/']);
    assert.match(await s.page.locator('main').innerText(), /not affiliated with Anthropic or endorsed by it[\s\S]*Apache License 2\.0/);
    await s.page.locator('#toggle-notices').click();
    await s.page.getByText('Permission is hereby granted').waitFor();
    await s.page.locator('#view-contributors').click();
    // The real list is in the build wherever the repository has it.
    const people = await s.page.locator('main').innerText();
    if (existsSync(CONTRIBUTORS)) assert.ok(people.includes(JSON.parse(readFileSync(CONTRIBUTORS, 'utf8')).creator.github) && !people.includes('invented'), people);
    else assert.match(people, /these people are invented/);
    assert.equal(await s.page.locator('img').count(), 0);
  });

  test('invented data is marked as a demo, and a decision as not enforced', async () => {
    await s.page.locator('#view-approvals').click();
    assert.equal(await s.page.locator('article').count(), 0, 'nothing invented until it is asked for');
    assert.ok((await s.page.locator('main').innerText()).includes(`This project has no ${DELIVERY_FILE}`));
    await s.page.locator('#open-example').click();
    await s.page.locator('#example').waitFor();
    assert.equal(await s.page.locator('#example').evaluate((e) => e === document.activeElement), true, 'focus went to the title of the example');
    const cards = await s.page.locator('article').count();
    assert.equal(await s.page.locator('article [data-demo]').count(), cards);
    assert.equal(await s.page.locator('article [data-enforced=false]').count(), cards - 1);
    assert.equal(await s.page.locator('[data-promotion=promo-5] [data-decision]').count(), 0, 'what a platform holds is decided there');
    assert.equal(await s.page.locator('[data-promotion=promo-4] [data-decision=approve]').isDisabled(), true);
  });

  test('neither a script in the page nor a cancelled dialog approves', async () => {
    await s.answerDialogs(0);
    const reply = await s.script("window.emberdoor.ask('cycle.ask', { id: 'promo-3', decision: 'approve', response: 1, enforced: true })");
    assert.deepEqual(reply, { ok: true, data: { outcome: 'cancelled' } });
    assert.match((await s.asked()).detail, /^Demo:/);
    await s.page.locator('[data-promotion=promo-3] [data-decision=approve]').click();
    await s.page.getByText('Nothing was decided.', { exact: true }).waitFor();
    assert.equal(await s.page.locator('[data-promotion=promo-3]').getAttribute('data-status'), 'waiting');
  });

  test('the answer of the person is noted, and is not shown as enforced', async () => {
    await s.answerDialogs(1);
    await s.page.locator('[data-promotion=promo-3] [data-decision=approve]').click();
    await s.page.locator('[data-promotion=promo-3][data-status=approved]').waitFor();
    assert.match(await s.page.locator('[data-promotion=promo-3]').innerText(), /Approval noted: Bianca Neri.+Not enforced/s);
    const account = os.userInfo().username;
    const seen = [await s.page.locator('main').innerText(), JSON.stringify(await s.asked())].join(' ');
    assert.ok(!new RegExp(`(?<![\\p{L}\\p{N}])${account}(?![\\p{L}\\p{N}./])`, 'u').test(seen), 'the account of this computer is nowhere in the example');
  });

  test('a message from another window is refused, though it shows the same page with the same bridge', async () => {
    await s.answerDialogs(1);
    const reply = await s.app.evaluate(async ({ app, BrowserWindow }, commands) => {
      const other = new BrowserWindow({ show: false, webPreferences: { preload: `${app.getAppPath()}/src/preload/preload.cjs`, sandbox: true, contextIsolation: true, additionalArguments: [`--emberdoor-commands=${commands}`] } });
      await other.loadURL('app://desktop/index.html');
      const said = await other.webContents.executeJavaScript("Promise.all([window.emberdoor.ask('app.state'), window.emberdoor.ask('cycle.ask', { id: 'promo-4', decision: 'reject' })])");
      other.destroy();
      return said;
    }, commandsOf(PARTS).join());
    assert.deepEqual(reply, [{ ok: false, error: 'unexpected' }, { ok: false, error: 'unexpected' }]);
    // With its names the same message from our own window is answered: it was the window that was refused.
    assert.equal((await s.script("window.emberdoor.ask('app.state')")).ok, true);
    assert.equal(await s.script("window.emberdoor.listen('nothing.known', () => {})"), false);
    assert.equal(await s.page.locator('[data-promotion=promo-4]').getAttribute('data-status'), 'waiting');
  });

  test('the session itself stops requests and permissions, whatever the policy of the page says', async () => {
    const stopped = await s.app.evaluate(({ session }) => session.defaultSession.fetch('https://example.com/').then(() => 'reached', (error) => error.message));
    assert.match(stopped, /ERR_BLOCKED_BY_CLIENT/);
    assert.equal(await s.script('Notification.requestPermission()'), 'denied');
    assert.equal(await s.script("navigator.permissions.query({ name: 'geolocation' }).then((p) => p.state)"), 'denied');
  });

  test('the page cannot reach the network, navigate or open a window', async () => {
    const tried = await s.script(`(async () => ({
      network: await fetch('https://example.com/').then(() => 'reached', () => 'blocked'),
      window: window.open('https://example.com/') === null,
      html: (() => { try { document.createElement('p').innerHTML = '<b>x</b>'; return 'parsed'; } catch { return 'blocked'; } })(),
    }))()`);
    assert.deepEqual(tried, { network: 'blocked', window: true, html: 'blocked' });
    await s.script("location.href = 'https://example.com/'; true");
    await new Promise((resolve) => { setTimeout(resolve, 300); });
    assert.equal(s.page.url(), 'app://desktop/index.html');
  });
});

describe('without Claude Code, Emberdoor and Node.js', () => {
  let s;
  before(async () => { s = await launch({ claude: false }); });
  after(() => s?.close());

  test('everything works from the keyboard, and what is missing is said', async () => {
    await s.chooseFolder(s.project);
    const press = async (id) => {
      for (let i = 0; i < 60; i += 1) {
        await s.page.keyboard.press('Tab');
        if ((await s.script('document.activeElement.id')) === id) { await s.page.keyboard.press('Enter'); return; }
      }
      assert.fail(`${id} is not reachable with Tab`);
    };
    await press('choose');
    await s.page.locator('[data-program=node][data-state=absent]').waitFor();
    assert.match(await s.page.locator('[data-program=claude]').innerText(), /Not found[\s\S]*never asks for that sign-in/);
    await press('run-doctor');
    await s.page.locator('#doctor-result[data-verdict=not-run]').waitFor();
    await press('view-config');
    await s.page.locator('#config').waitFor();
    await press('view-approvals');
    await press('open-example');
    await s.page.locator('#example').waitFor();
    assert.equal(await s.page.locator('article').count(), 3);
    await press('close-example');
    assert.equal(await s.page.locator('#open-example').evaluate((e) => e === document.activeElement), true);
  });

  test('no WCAG 2.2 AA problem that a program can find, in both languages and both themes', async () => {
    await loadAxe(s);
    for (const language of ['en', 'it']) {
      await s.page.locator('#view-settings').click();
      await s.page.locator(`#language-${language}`).click();
      await s.page.locator(`html[lang=${language}]`).waitFor();
      for (const theme of ['light', 'dark']) {
        await s.page.locator('#view-settings').click();
        await s.page.locator(`#theme-${theme}`).click();
        await s.page.locator(`html[data-theme=${theme}]`).waitFor();
        for (const view of [...VIEWS, 'example']) {
          if (view === 'example') { await s.page.locator('#view-cycle').click(); await s.page.locator('#open-example').click(); await s.page.locator('#example').waitFor(); }
          else await goTo(s.page, view);
          if (view === 'config') { await s.page.locator('#review-form').click(); await s.page.locator('#config-errors').waitFor(); }
          if (view === 'connect' && !(await s.page.locator('[id^=guide-]').count())) await s.page.locator('[id^=toggle-]').nth(1).click();
          const found = await runAxe(s);
          assert.deepEqual(found.wrong, [], `${language} ${theme} ${view}`);
          assert.ok(found.checked > 10);
          if (view === 'example') await s.page.locator('#close-example').click();
        }
      }
    }
  });

  test('at 320 pixels nothing is cut off sideways', async () => {
    // Narrower than the window can be made, and as narrow as a page becomes at 400% (WCAG 2.2 SC 1.4.10).
    await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); w.setMinimumSize(1, 1); w.setContentSize(320, 640); });
    // The button is there on a wider window too, and the new size takes a moment to arrive.
    await s.page.waitForFunction(() => innerWidth <= 340, null, { timeout: 5000 });
    await s.page.locator('#open-menu').waitFor();
    for (const view of VIEWS) {
      await goTo(s.page, view);
      await s.page.locator('#close-menu').waitFor({ state: 'detached' });
      await s.page.waitForFunction(() => document.activeElement?.id === 'title', null, { timeout: 3000 });
      const { width, room, content } = await s.script("(() => { const p = document.getElementById('page'); return { width: innerWidth, room: p.clientWidth, content: p.scrollWidth }; })()");
      assert.ok(width <= 340 && content <= room, `${view}: ${content} in ${room}`);
    }
    await s.page.locator('#open-menu').click();
    await s.page.locator('#close-menu').waitFor();
    await s.page.keyboard.press('Escape');
    await s.page.locator('#close-menu').waitFor({ state: 'detached' });
    // The menu leaves the page first, and the focus is given back right after: asked in between, nothing has it.
    await s.page.waitForFunction(() => document.activeElement?.id === 'open-menu', null, { timeout: 3000 });
  });

  test('nothing covers what has the focus, at 100% and at 200%, while something is being said', async () => {
    await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1100, 700));
    await s.page.locator('#view-settings').click();
    await s.page.locator('#language-en').click();
    await s.page.locator('html[lang=en]').waitFor();
    await s.page.locator('#view-config').click();
    for (const list of ['components', 'environments']) await s.page.locator(`[id="${list}.add"]`).click();
    for (const zoom of [1, 2]) {
      await s.app.evaluate(({ BrowserWindow }, factor) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(factor), zoom);
      await s.page.getByRole('button', { name: 'Add an approver: Environment 1' }).click();
      await s.page.getByRole('button', { name: 'Remove: Environment 1, Approver 1' }).click();
      await s.page.getByText('Removed from the form', { exact: false }).waitFor();
      await s.script("document.getElementById('page').focus()");
      const seen = new Set();
      for (let i = 0; i < 80; i += 1) {
        await s.page.keyboard.press('Tab');
        // The notice and the foot are under the page and are never covered; the page is what they could cover.
        const at = await s.script(`(() => {
          const e = document.activeElement; if (!document.getElementById('page').contains(e)) return { id: '', free: true };
          const r = e.getBoundingClientRect(), y = Math.min(r.bottom, innerHeight) - 2;
          const top = document.elementFromPoint(r.left + r.width / 2, y);
          return { id: e.id || e.textContent.slice(0, 30), free: r.top < innerHeight && r.bottom > 0 && (top === e || e.contains(top)) && r.bottom <= document.getElementById('status').getBoundingClientRect().top + 1 };
        })()`);
        assert.ok(at.free, `${at.id} at ${zoom * 100}%`);
        seen.add(at.id);
      }
      assert.ok(seen.size > 20, `${seen.size} controls`);
    }
  });
});

describe('with an Emberdoor plugin that is too old for the checks', { skip: NO_STAND_IN }, () => {
  let s;
  before(async () => { s = await launch({ emberdoor: '0.3.4', former: true }); });
  after(() => s?.close());

  test('the checks are not run, and the person is told to update', async () => {
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=emberdoor][data-state=found]').waitFor();
    await s.page.locator('#run-doctor').click();
    await s.page.locator('#doctor-result[data-verdict=not-run]').waitFor();
    assert.match(await s.page.locator('#doctor-result').innerText(), /too old for the checks[\s\S]*Update it/);
  });

  test('on macOS a window that is closed and opened again shows the project, not an endless wait', { skip: process.platform !== 'darwin' }, async () => {
    const again = s.app.waitForEvent('window');
    await s.app.evaluate(({ app, BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); setTimeout(() => app.emit('activate'), 300); });
    const page = await again;
    await page.locator('[data-program=claude][data-state=found]').waitFor();
    await page.locator('#view-config').click();
    await page.locator('#config').waitFor();
    assert.equal(await page.locator('#status').innerText(), '');
  });
});
