import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch, PLANTED } from './launch.mjs';
import { commandsOf } from '../../src/core/part.mjs';
import { MORE_VIEWS, PARTS, VIEWS as MAIN_VIEWS } from '../../src/parts/index.mjs';

const WINDOWS = process.platform === 'win32';
/** Every page the app has, so that a new one is looked at too. */
const VIEWS = [...MAIN_VIEWS, ...MORE_VIEWS];

const readAll = async (directory) => (await Promise.all((await readdir(directory)).map((f) => readFile(path.join(directory, f), 'utf8')))).join('\n');

describe('a project, from opening it to a decision', () => {
  let s;
  before(async () => { s = await launch(); });
  after(() => s?.close());

  test('opens a folder and finds Claude Code and Foundry', async () => {
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=claude][data-state=found]').waitFor();
    assert.match(await s.page.locator('[data-program=claude]').innerText(), /9\.8\.7/);
    assert.equal(await s.page.locator('[data-program=foundry]').getAttribute('data-state'), WINDOWS ? 'unknown' : 'found');
    assert.equal(await s.page.locator('h1').evaluate((e) => e === document.activeElement), true, 'focus went to the title');
  });

  test('runs the real foundry doctor and shows its checks', async () => {
    await s.page.locator('#run-doctor').click();
    await s.page.locator('#doctor-result').waitFor({ timeout: 70_000 });
    const verdict = await s.page.locator('#doctor-result').getAttribute('data-verdict');
    if (WINDOWS) { assert.equal(verdict, 'not-run'); return; }
    assert.ok(['passed', 'failed', 'not-measured'].includes(verdict), verdict);
    assert.ok((await s.page.locator('[data-check]').count()) > 3);
    const said = await s.page.locator('#doctor-result').innerText();
    assert.ok(said.includes(`Folder examined: ${s.project}`) && !said.includes('another folder'), said);
    assert.deepEqual([...new Set(await s.questions())].sort(), ['--version', 'plugin list --json'], 'Claude Code was asked nothing else');
  });

  test('the programs it starts are given no token of the app', { skip: WINDOWS }, async () => {
    const given = await s.given();
    assert.match(given, /^PATH=\//m, 'the environment was written down');
    assert.ok(!given.includes(PLANTED));
  });

  test('the Connect view shows a state for each platform, and a guide with every part', async () => {
    await s.page.locator('#view-connect').click();
    assert.equal(await s.page.locator('[data-platform=foundry]').getAttribute('data-connection'), WINDOWS ? 'unchecked' : 'not-connected', 'the doctor failed in this empty project');
    assert.equal(await s.page.locator('[data-connection=connected]').count(), 0);
    await s.page.locator('#toggle-foundry').press('Enter');
    for (const part of ['steps', 'check', 'disconnect']) await s.page.locator(`#guide-foundry [data-part=${part}]`).waitFor();
    const platform = s.page.locator('[data-platform]:not([data-platform=foundry])').first();
    assert.equal(await platform.getAttribute('data-connection'), 'unchecked');
    assert.equal(await s.page.locator('#toggle-foundry').evaluate((e) => e === document.activeElement), true, 'focus stayed on the button');
    assert.equal(await s.page.locator('main input').count(), 0, 'no field asks for a value');
    await s.page.locator('[id^=link-foundry-]').first().click();
    assert.match((await s.opened()).at(-1), /^https:\/\//);
    await platform.locator('[aria-expanded]').click();
    for (const part of ['steps', 'permissions', 'check', 'disconnect', 'paid', 'missing']) await platform.locator(`[data-part=${part}]`).waitFor();
    assert.ok((await s.page.locator('[data-unavailable]').count()) > 0);
  });

  test('a password in a credential field is refused and is written nowhere', async () => {
    const credential = '[id="tools.repository.credential.name"]';
    const secret = ['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('_');
    await s.page.locator('#view-config').click();
    await s.page.locator('[id="tenant.name"]').fill('Payments');
    await s.page.locator('[id="tenant.id"]').fill('payments');
    await s.page.locator('[id="tools.repository.credential.store"]').selectOption('keychain');
    await s.page.locator(credential).fill(secret);
    await s.page.locator('[id="tools.slack.channel"]').fill('https://hooks.slack.com/services/T0/B0/x');
    await s.page.locator('[id="environments.2.url"]').fill('http://example.com');
    await s.page.locator('#save').click();
    await s.page.locator('#config-errors').waitFor();
    assert.equal(await s.page.locator('#config-errors').evaluate((e) => e === document.activeElement), true, 'focus went to the errors');
    assert.equal(await s.page.locator(credential).getAttribute('aria-invalid'), 'true');
    assert.doesNotMatch(await s.page.locator('#config-errors').innerText(), /ghp_/);
    assert.match(await s.page.locator('#config-errors').innerText(), /Slack channel: This is a web address/);
    assert.doesNotMatch(await readAll(path.join(s.data, 'projects')).catch(() => ''), /ghp_/);
  });

  test('a corrected configuration is saved and loaded again', async () => {
    await s.page.locator('[id="tools.repository.credential.store"]').selectOption('env');
    await s.page.locator('[id="tools.repository.credential.name"]').fill('GITHUB_TOKEN');
    await s.page.locator('[id="tools.slack.channel"]').fill('#payments');
    await s.page.locator('[id="environments.2.url"]').fill('https://pay.example.com');
    await s.page.locator('#approvers').click();
    await s.page.locator('[id="approvers.0.name"]').fill('Bianca Neri');
    await s.page.locator('[id="approvers.0.contact"]').fill('bianca@example.com');
    await s.page.locator('#save').click();
    await s.page.getByText('Saved.', { exact: true }).waitFor();
    await s.page.locator('#view-approvals').click();
    assert.equal(await s.page.locator('#status').innerText(), '', 'nothing of it stays on another page');
    const loaded = await s.script("window.foundry.ask('config.load')");
    assert.equal(loaded.data.state, 'saved');
    assert.equal(loaded.data.config.environments[2].url, 'https://pay.example.com');
    assert.deepEqual(await readdir(s.project), [], 'nothing was written in the project');
  });

  test('Connections repeats no refused value, and what is written is not called connected', async () => {
    await s.page.locator('#view-connect').click();
    assert.doesNotMatch(await s.page.locator('main').innerText(), /ghp_/);
    assert.equal(await s.page.locator('[data-connection=connected]').count(), 0, 'written is not connected');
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

  test('a save while the checks run is saved, and the button of the checks shows that they go on', async () => {
    await s.page.locator('#view-project').click();
    await s.page.locator('#run-doctor').click();
    await s.page.locator('#run-doctor[aria-busy=true]').waitFor();
    await s.page.locator('#view-config').click();
    await s.page.getByLabel('Name', { exact: true }).first().fill('Payments by card');
    await s.page.locator('#save').click();
    await s.page.locator('#status', { hasText: 'Saved' }).waitFor();
    assert.equal((await s.script("window.foundry.ask('config.load')")).data.config.tenant.name, 'Payments by card');
    await s.page.locator('#view-project').click();
    await s.page.locator('#run-doctor:not([aria-busy])').waitFor();
    assert.equal(await s.page.locator('#doctor-result').getAttribute('data-verdict') !== null, true);
  });

  test('the configuration says what needs a paid plan, and names no price', async () => {
    await s.page.locator('#view-config').click();
    const text = await s.page.locator('section[aria-labelledby=limits]').innerText();
    assert.match(text, /Required reviewers on a private repository need GitHub Enterprise/);
    assert.doesNotMatch(text, /[$€£]\s?\d/);
  });

  test('the app says who made it, that it is independent, and whose software it contains, with no network', async () => {
    await s.page.locator('#author').click();
    assert.equal((await s.opened()).at(-1), 'https://federicocalo.dev/');
    await s.page.locator('#view-about').click();
    assert.match(await s.page.locator('main').innerText(), /not affiliated with Anthropic or endorsed by it[\s\S]*Apache License 2\.0/);
    await s.page.locator('#toggle-notices').click();
    await s.page.getByText('Permission is hereby granted').waitFor();
    await s.page.locator('#view-contributors').click();
    assert.match(await s.page.locator('main').innerText(), /these people are invented/);
    assert.equal(await s.page.locator('img').count(), 0);
  });

  test('the app keeps a list of what it did, without what was typed, and the person deletes it', async () => {
    await s.page.locator('#view-about').click();
    await s.page.locator('[data-log=refused]').first().waitFor();
    const text = await s.page.locator('main').innerText();
    assert.match(text, /Save the configuration: done/);
    assert.doesNotMatch(text, /Payments|payments|GITHUB|ghp|hooks\.slack|\/Users|\/home/);
    await s.page.locator('#clear-log').click();
    await s.page.locator('[data-log]').first().waitFor({ state: 'detached' });
    assert.equal(await s.page.locator('#log').evaluate((e) => e === document.activeElement), true, 'focus went to the title of the list');
  });

  test('invented data is marked as a demo, and a decision as not enforced', async () => {
    await s.page.locator('#view-approvals').click();
    assert.equal(await s.page.locator('article').count(), 0, 'nothing invented until it is asked for');
    assert.match(await s.page.locator('main').innerText(), /This project has no \.foundry\/delivery\.json/);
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
    const reply = await s.script("window.foundry.ask('cycle.ask', { id: 'promo-3', decision: 'approve', response: 1, enforced: true })");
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
    assert.match(await s.page.locator('[data-promotion=promo-3]').innerText(), /Approval noted: .+Not enforced/s);
  });

  test('a message from another window is refused, though it shows the same page with the same bridge', async () => {
    await s.answerDialogs(1);
    const reply = await s.app.evaluate(async ({ app, BrowserWindow }, commands) => {
      const other = new BrowserWindow({ show: false, webPreferences: { preload: `${app.getAppPath()}/src/preload/preload.cjs`, sandbox: true, contextIsolation: true, additionalArguments: [`--foundry-commands=${commands}`] } });
      await other.loadURL('app://desktop/index.html');
      const said = await other.webContents.executeJavaScript("Promise.all([window.foundry.ask('app.state'), window.foundry.ask('cycle.ask', { id: 'promo-4', decision: 'reject' })])");
      other.destroy();
      return said;
    }, commandsOf(PARTS).join());
    assert.deepEqual(reply, [{ ok: false, error: 'unexpected' }, { ok: false, error: 'unexpected' }]);
    // With its names the same message from our own window is answered: it was the window that was refused.
    assert.equal((await s.script("window.foundry.ask('app.state')")).ok, true);
    assert.equal(await s.script("window.foundry.listen('nothing.known', () => {})"), false);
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

describe('without Claude Code, Foundry and Node.js', () => {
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
          else await s.page.locator(`#view-${view}`).click();
          if (view === 'config') { await s.page.locator('#save').click(); await s.page.locator('#config-errors').waitFor(); }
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
    assert.equal(await s.script('document.activeElement.id'), 'open-menu', 'closed without a choice, it gives the focus back');
  });

  test('nothing covers what has the focus, at 100% and at 200%, while something is being said', async () => {
    await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1100, 700));
    await s.page.locator('#view-settings').click();
    await s.page.locator('#language-en').click();
    await s.page.locator('html[lang=en]').waitFor();
    await s.page.locator('#view-config').click();
    for (const zoom of [1, 2]) {
      await s.app.evaluate(({ BrowserWindow }, factor) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(factor), zoom);
      await s.page.locator('#approvers').click();
      await s.page.getByRole('button', { name: 'Remove approver 1' }).click();
      await s.page.getByText('Approver removed', { exact: false }).waitFor();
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

describe('with a Foundry plugin that is too old for the checks', { skip: WINDOWS }, () => {
  let s;
  before(async () => { s = await launch({ foundry: '0.3.4' }); });
  after(() => s?.close());

  test('the checks are not run, and the person is told to update', async () => {
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=foundry][data-state=found]').waitFor();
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
