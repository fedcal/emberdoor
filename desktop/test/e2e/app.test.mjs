import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { launch } from './launch.mjs';

const WINDOWS = process.platform === 'win32';
const AXE = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const VIEWS = ['project', 'connect', 'config', 'approvals'];

const readAll = async (directory) => (await Promise.all((await readdir(directory)).map((f) => readFile(path.join(directory, f), 'utf8')))).join('\n');

describe('a project, from opening it to a decision', () => {
  let s;
  before(async () => { s = await launch(); });
  after(() => s?.close());

  test('opens a folder and finds Claude Code and Emberdoor', async () => {
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=claude][data-state=found]').waitFor();
    assert.match(await s.page.locator('[data-program=claude]').innerText(), /9\.8\.7/);
    assert.equal(await s.page.locator('[data-program=emberdoor]').getAttribute('data-state'), WINDOWS ? 'unknown' : 'found');
    assert.equal(await s.page.locator('h1').evaluate((e) => e === document.activeElement), true, 'focus went to the title');
  });

  test('runs the real emberdoor doctor and shows its checks', async () => {
    await s.page.locator('#run-doctor').click();
    await s.page.locator('#doctor-result').waitFor({ timeout: 70_000 });
    const verdict = await s.page.locator('#doctor-result').getAttribute('data-verdict');
    if (WINDOWS) { assert.equal(verdict, 'not-run'); return; }
    assert.ok(['passed', 'failed', 'not-measured'].includes(verdict), verdict);
    assert.ok((await s.page.locator('[data-check]').count()) > 3);
    assert.deepEqual([...new Set(await s.questions())].sort(), ['--version', 'plugin list --json'], 'Claude Code was asked nothing else');
  });

  test('the Connect view shows a state for each platform, and a guide with every part', async () => {
    await s.page.locator('#view-connect').click();
    assert.equal(await s.page.locator('[data-platform=emberdoor]').getAttribute('data-connection'), WINDOWS ? 'unchecked' : 'not-connected', 'the doctor failed in this empty project');
    assert.equal(await s.page.locator('[data-connection=connected]').count(), 0);
    await s.page.locator('#toggle-emberdoor').press('Enter');
    for (const part of ['steps', 'check', 'disconnect']) await s.page.locator(`#guide-emberdoor [data-part=${part}]`).waitFor();
    const platform = s.page.locator('[data-platform]:not([data-platform=emberdoor])').first();
    assert.equal(await platform.getAttribute('data-connection'), 'unchecked');
    assert.equal(await s.page.locator('#toggle-emberdoor').evaluate((e) => e === document.activeElement), true, 'focus stayed on the button');
    assert.equal(await s.page.locator('main input').count(), 0, 'no field asks for a value');
    await s.app.evaluate(({ shell }) => { shell.openExternal = async (url) => { globalThis.opened = url; }; });
    await s.page.locator('[id^=link-emberdoor-]').first().click();
    assert.match(await s.app.evaluate(() => globalThis.opened), /^https:\/\//);
    await platform.locator('[aria-expanded]').click();
    for (const part of ['steps', 'permissions', 'check', 'disconnect', 'paid', 'missing']) await platform.locator(`[data-part=${part}]`).waitFor();
    assert.ok((await s.page.locator('[data-unavailable]').count()) > 0);
  });

  test('a password in a credential field is refused and is written nowhere', async () => {
    const secret = ['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('_');
    await s.page.locator('#view-config').click();
    await s.page.locator('[id="tenant.name"]').fill('Payments');
    await s.page.locator('[id="tenant.id"]').fill('payments');
    await s.page.locator('[id="tools.repository.credential"]').fill(secret);
    await s.page.locator('[id="environments.production.url"]').fill('http://example.com');
    await s.page.locator('#save').click();
    await s.page.locator('#config-errors').waitFor();
    assert.equal(await s.page.locator('#config-errors').evaluate((e) => e === document.activeElement), true, 'focus went to the errors');
    assert.equal(await s.page.locator('[id="tools.repository.credential"]').getAttribute('aria-invalid'), 'true');
    assert.doesNotMatch(await s.page.locator('#config-errors').innerText(), /ghp_/);
    assert.doesNotMatch(await readAll(path.join(s.data, 'projects')).catch(() => ''), /ghp_/);
  });

  test('a corrected configuration is saved and loaded again', async () => {
    await s.page.locator('[id="tools.repository.credential"]').fill('env:GITHUB_TOKEN');
    await s.page.locator('[id="environments.production.url"]').fill('https://pay.example.com');
    await s.page.locator('#approvers').click();
    await s.page.locator('[id="approvers.0.name"]').fill('Bianca Neri');
    await s.page.locator('[id="approvers.0.contact"]').fill('bianca@example.com');
    await s.page.locator('#save').click();
    await s.page.getByText('Saved.', { exact: true }).waitFor();
    const loaded = await s.script("window.emberdoor.ask('config.load')");
    assert.equal(loaded.data.state, 'saved');
    assert.equal(loaded.data.config.environments.production.url, 'https://pay.example.com');
    assert.deepEqual(await readdir(s.project), [], 'nothing was written in the project');
  });

  test('the configuration says what needs a paid plan, and names no price', async () => {
    const text = await s.page.locator('section[aria-labelledby=limits]').innerText();
    assert.match(text, /Required reviewers on a private repository need GitHub Enterprise/);
    assert.doesNotMatch(text, /[$€£]\s?\d/);
  });

  test('invented data is marked as a demo, and a decision as not enforced', async () => {
    await s.page.locator('#view-approvals').click();
    const cards = await s.page.locator('article').count();
    assert.equal(await s.page.locator('article .demo').count(), cards);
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
    assert.match(await s.page.locator('[data-promotion=promo-3]').innerText(), /Approval noted: .+Not enforced/s);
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
    assert.equal(await s.page.locator('article').count(), 3);
  });

  test('no WCAG 2.2 AA problem that a program can find, in both languages and both themes', async () => {
    await s.script(`${AXE}; true`);
    for (const language of ['en', 'it']) {
      await s.page.locator('#language').selectOption(language);
      await s.page.locator(`html[lang=${language}]`).waitFor();
      for (const theme of ['light', 'dark']) {
        await s.page.locator('#theme').selectOption(theme);
        await s.page.locator(`html[data-theme=${theme}]`).waitFor();
        for (const view of VIEWS) {
          await s.page.locator(`#view-${view}`).click();
          if (view === 'config') { await s.page.locator('#save').click(); await s.page.locator('#config-errors').waitFor(); }
          if (view === 'connect' && !(await s.page.locator('.guide').count())) await s.page.locator('[id^=toggle-]').nth(1).click();
          const found = await s.script(`axe.run(document, { runOnly: ${JSON.stringify(TAGS)} }).then((r) => ({ checked: r.passes.length, wrong: r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target).join(' ')) }))`);
          assert.deepEqual(found.wrong, [], `${language} ${theme} ${view}`);
          assert.ok(found.checked > 10);
        }
      }
    }
  });

  test('at 320 pixels nothing is cut off sideways', async () => {
    await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(320, 640));
    for (const view of VIEWS) {
      await s.page.locator(`#view-${view}`).click();
      const { width, content } = await s.script('({ width: innerWidth, content: document.documentElement.scrollWidth })');
      assert.ok(width <= 340 && content <= width, `${view}: ${content} in ${width}`);
    }
  });
});
