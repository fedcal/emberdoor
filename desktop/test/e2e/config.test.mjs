/** The form on the delivery file of a project, from an empty one to a file on the disk. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const FIXTURE = fileURLToPath(new URL('../delivery.fixture.json', import.meta.url));
const field = (s, name) => s.page.locator(`[id="${name}"]`);
const fill = async (s, values) => { for (const [name, value] of Object.entries(values)) await field(s, name).fill(value); };
const focused = (s, id) => s.page.waitForFunction((wanted) => document.activeElement?.id === wanted, id, { timeout: 5000 });
const status = (s, hasText) => s.page.locator('#status', { hasText }).waitFor();
const review = async (s) => { await s.page.locator('#review-form').click(); await focused(s, 'config-review'); };

/** These tests write a delivery file. It is only ever that of the temporary project of the test: anywhere else they stop. */
async function fileOf(s) {
  const [temporary, home, project] = await Promise.all([os.tmpdir(), s.home, s.project].map((folder) => realpath(folder)));
  const inside = (folder, parent) => { const way = path.relative(parent, folder); return way !== '' && !way.startsWith('..') && !path.isAbsolute(way); };
  assert.ok(inside(home, temporary) && inside(project, home), `${project} is not the temporary project of this test`);
  const file = path.join(project, DELIVERY_FILE);
  const folder = await realpath(path.dirname(file)).catch(() => path.dirname(file));
  assert.ok(inside(folder, project), `${folder} is outside the temporary project of this test`);
  return file;
}

async function open(s) {
  await s.chooseFolder(s.project);
  await s.page.locator('#choose').click();
  await s.page.locator('#view-config').click();
}

describe('a project without the file', () => {
  let s;
  before(async () => { s = await launch(); await fileOf(s); await open(s); });
  after(() => s?.close());

  test('a platform is asked first, and its other fields come after it', async () => {
    await s.page.getByText('This project does not have the file yet').waitFor();
    assert.equal(await field(s, 'tracker.site').count(), 0);
    await field(s, 'tracker.provider').selectOption('jira');
    await field(s, 'tracker.site').waitFor();
    await field(s, 'tracker.provider').selectOption('github');
    assert.equal(await field(s, 'tracker.site').count(), 0, 'GitHub has no address of its own to write');
    await s.page.locator('[id="forge.provider"] input').nth(1).check();
    await field(s, 'forge.repository').waitFor();
    assert.match(await s.page.locator('section[aria-labelledby=plans]').innerText(), /GitHub[\s\S]*free plan does not have/);
    assert.doesNotMatch(await s.page.locator('main').innerText(), /[$€£]\s?\d/, 'no price');
  });

  test('a password is refused and is written nowhere, and every error has a link to its field', async () => {
    const secret = ['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('_');
    await fill(s, { tenant: 'Not Good', 'forge.credentials.token': secret });
    await field(s, 'environments.add').click();
    await focused(s, 'environments.0.id');
    await s.page.locator('#review-form').click();
    await focused(s, 'config-errors');
    const summary = s.page.locator('#config-errors');
    const said = await summary.innerText();
    assert.match(said, /Components: Add at least one/);
    assert.match(said, /Environment 1: Identifier/);
    assert.doesNotMatch(said, /ghp_/);
    assert.equal(await field(s, 'forge.credentials.token').getAttribute('aria-invalid'), 'true');
    for (const [text, place] of [['Components: Add at least one', 'components.add'], ['Environment 1: Identifier', 'environments.0.id']]) {
      await summary.getByRole('link', { name: text }).click();
      await focused(s, place);
    }
    await summary.getByRole('link', { name: 'What it is for' }).click();
    await s.page.waitForFunction(() => document.activeElement?.closest('[id="environments.0.role"]'), null, { timeout: 5000 });
    assert.deepEqual(await readdir(s.project), []);
    await fill(s, { tenant: 'payments' });
    await s.page.waitForFunction(() => document.getElementById('tenant').getAttribute('aria-invalid') !== 'true', null, { timeout: 5000 });
    assert.doesNotMatch(await summary.innerText(), /Project: Identifier/, 'a corrected value is not called wrong any more');
    await s.page.locator('#view-connect').click();
    assert.doesNotMatch(await s.page.locator('main').innerText(), /ghp_/);
    assert.equal(await s.page.locator('[data-connection=connected]').count(), 0, 'what is written is not connected');
    await s.page.locator('#view-config').click();
  });

  test('nothing is written before the difference is seen and the system has asked, and Cancel leaves all as it is', async () => {
    await fill(s, {
      'forge.repository': 'acme/payments', 'forge.defaultBranch': 'main', 'forge.credentials.token': 'GITHUB_READ_TOKEN',
      'tracker.project': 'acme/payments', 'tracker.credentials.token': 'GITHUB_READ_TOKEN', 'environments.0.id': 'live',
    });
    await s.page.locator('[id="environments.0.role"] input').nth(2).check();
    await field(s, 'components.add').click();
    await focused(s, 'components.0.id');
    await fill(s, { 'components.0.id': 'app', 'components.0.path': '.', 'components.0.stack': 'node' });
    await review(s);
    assert.match(await s.page.locator('main').innerText(), /The whole file is new\.[\s\S]*acme\/payments/);
    assert.equal(await s.page.locator('main input').count(), 0, 'one thing to decide');
    await s.answerDialogs(0);
    await s.page.locator('#write-form').click();
    await status(s, 'Nothing was written.');
    await s.page.locator('#write-form').waitFor();
    assert.deepEqual(await readdir(s.project), []);
    await s.page.locator('#close-review').click();
    assert.equal(await field(s, 'forge.repository').inputValue(), 'acme/payments', 'what was typed is still there');
  });

  async function writeIt() {
    await review(s);
    await s.answerDialogs(1);
    await s.page.locator('#write-form').click();
    await status(s, 'The file is written.');
    const written = JSON.parse(await readFile(await fileOf(s), 'utf8'));
    assert.deepEqual([written.tenant, written.forge.repository, written.environments[0].role], ['payments', 'acme/payments', 'production']);
    assert.match((await s.asked()).detail, /delivery\.json/);
  }
  const nothingToChange = async () => { await s.page.locator('#review-form').click(); await status(s, 'There is nothing to change'); };

  test('while the checks run it is written all the same, and the command line looks at it afterwards', { skip: NO_STAND_IN }, async (t) => {
    const goOn = await s.holdChecks();
    t.after(goOn);
    await s.page.locator('#view-project').click();
    await s.page.locator('#run-doctor').click();
    await s.page.locator('#view-config').click();
    await writeIt();
    await goOn();
    // Nobody set this project up, and the checks say that in words of their own (core/doctor-output.mjs).
    await status(s, /^The file is written\..*not set up for Emberdoor yet/);
    assert.equal((await s.page.locator('#status').innerText()).split('\n').filter(Boolean).length, 2, 'the result of the checks stands under it, not in its place');
    const said = s.page.locator('main [data-check]');
    await said.waitFor({ timeout: 70_000 });
    assert.equal(await said.getAttribute('data-check'), 'not-checked', 'the plugin of these tests has no such check');
    assert.match(await said.innerText(), /Not checked: /);
    await nothingToChange();
  });

  // There the app finds a Claude Code that it cannot ask, so the test above cannot be made and this one can.
  if (NO_STAND_IN) test('on Windows it is written though no check can run, and the page says why', async () => {
    await writeIt();
    const said = s.page.locator('main [data-check=not-checked]');
    await said.waitFor();
    assert.match(await said.innerText(), /The checks did not run: this app cannot ask this kind of Claude Code installation yet/);
    await nothingToChange();
  });

  test('the app keeps a list of what it did, without what was typed, and the person deletes it', async () => {
    await s.page.locator('#view-about').click();
    await s.page.locator('[data-log=refused]').first().waitFor();
    const text = await s.page.locator('main').innerText();
    assert.match(text, /Write the delivery file of the project: done/);
    assert.doesNotMatch(text, /payments|GITHUB_READ|ghp_|[\\/](?:Users|home)/i);
    await s.page.locator('#clear-log').click();
    await s.page.locator('[data-log]').first().waitFor({ state: 'detached' });
    assert.equal(await s.page.locator('#log').evaluate((e) => e === document.activeElement), true, 'focus went to the title of the list');
  });
});

describe('a project with the file', () => {
  let s;
  let file;
  const put = async (text) => writeFile(await fileOf(s), text);
  const again = async () => { await s.page.locator('#load-form').click(); await focused(s, 'title'); };
  before(async () => {
    s = await launch({ claude: false });
    file = await fileOf(s);
    await mkdir(path.dirname(file));
    await put(await readFile(FIXTURE));
    await open(s);
  });
  after(() => s?.close());

  test('the items of a list are moved and removed with the reader beside them', async () => {
    const ids = () => s.page.locator('[id^="environments."][id$=".id"]').evaluateAll((all) => all.map((e) => e.value));
    const first = await ids();
    await field(s, 'environments.1.earlier').click();
    await focused(s, 'environments.0.id');
    assert.deepEqual(await ids(), [first[1], first[0], first[2]]);
    await field(s, 'environments.0.remove').click();
    await focused(s, 'environments.0.id');
    assert.deepEqual(await ids(), [first[0], first[2]]);
  });

  test('from Connections a missing field is one step away, also while a difference is shown', async () => {
    await field(s, 'tracker.provider').selectOption('jira');
    await fill(s, { 'tracker.site': 'https://acme.example' });
    await s.page.locator('#view-connect').click();
    assert.match(await s.page.locator('[data-setup=jira]').innerText(), /not written in the file yet[\s\S]*acme\.example[\s\S]*Still to write/i);
    await s.page.locator('#complete-jira').click();
    await focused(s, 'tracker.project');
    await fill(s, { 'tracker.site': '' });
    await field(s, 'tracker.provider').selectOption('');
    await review(s);
    await s.page.locator('#view-connect').click();
    await s.page.locator('#complete-github').click();
    await s.page.locator('#review-form').waitFor();
  });

  test('an environment has its own approvers, and there can be more than one channel', async () => {
    await field(s, 'environments.1.approvers.add').click();
    await focused(s, 'environments.1.approvers.0.provider');
    await s.page.locator('#review-form').click();
    await focused(s, 'config-errors');
    await s.page.locator('#config-errors').getByRole('link', { name: 'Environment 2, Approver 1: Id of the account' }).click();
    await focused(s, 'environments.1.approvers.0.accountId');
    await field(s, 'environments.1.approvers.0.provider').selectOption('github');
    await fill(s, { 'environments.1.approvers.0.accountId': '4242' });
    for (const [number, provider] of [[0, 0], [1, 1]]) {
      await field(s, 'chat.add').click();
      await s.page.locator(`[id="chat.${number}.provider"] input`).nth(provider).check();
      await fill(s, { [`chat.${number}.channel`]: `#team-${number}` });
    }
    await s.page.getByRole('button', { name: 'Remove: Channel 1' }).click();
    assert.equal(await field(s, 'chat.0.channel').inputValue(), '#team-1');
  });

  test('two items with the same identifier are said, not passed over in silence', async () => {
    const [first, second] = [field(s, 'environments.0.id'), field(s, 'environments.1.id')];
    const own = await second.inputValue();
    await second.fill(await first.inputValue());
    await s.page.locator('#review-form').click();
    await focused(s, 'config-errors');
    assert.equal(await second.getAttribute('aria-invalid'), 'true');
    await second.fill(own);
  });

  test('a file that another program changed is never written over', async () => {
    await review(s);
    const other = (await readFile(FIXTURE, 'utf8')).replace('"tenant": "room-booking"', '"tenant": "rooms-of-another"');
    await put(other);
    await s.answerDialogs(1);
    await s.page.locator('#write-form').click();
    await focused(s, 'config-errors');
    assert.equal(await readFile(file, 'utf8'), other);
    assert.equal(await s.page.locator('#review-form').getAttribute('aria-disabled'), 'true');
    await s.page.locator('#config-errors #load-form').click();
    await focused(s, 'title');
    assert.equal(await field(s, 'tenant').inputValue(), 'rooms-of-another');
  });

  test('comments go only when the person says so, and a file that is not JSON is left alone', async () => {
    const plain = await readFile(FIXTURE, 'utf8');
    const inside = plain.indexOf('{') + 1;
    await put(`${plain.slice(0, inside)}\n  // ours${plain.slice(inside)}`);
    await again();
    await s.page.getByText('Comments in the file: 1').waitFor();
    await s.page.locator('[id="drop-comments"] input').first().check();
    await review(s);
    assert.match(await s.page.locator('[data-lost=comment]').innerText(), /ours/);
    await s.page.locator('#close-review').click();
    await put('{ "tenant": ');
    await again();
    await s.page.locator('main', { hasText: 'this is not JSON' }).waitFor();
    assert.equal(await s.page.locator('main input').count(), 0);
    assert.equal(await readFile(file, 'utf8'), '{ "tenant": ');
    await put(await readFile(FIXTURE));
    await s.page.locator('#load-form').click();
    await field(s, 'tenant').waitFor();
  });

  test('the words of a choice stay inside its frame, in both languages, also in a narrow window', async () => {
    const size = (width, height) => s.app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [width, height]);
    for (const language of ['it', 'en']) {
      await s.page.locator('#view-settings').click();
      await s.page.locator(`#language-${language}`).click();
      await s.page.locator(`html[lang=${language}]`).waitFor();
      await s.page.locator('#view-config').click();
      await field(s, 'tenant').waitFor();
      for (const width of [1280, 1100, 960]) {
        await size(width, 800);
        await s.page.waitForFunction((w) => Math.abs(innerWidth - w) < 2, width);
        const out = await s.page.evaluate(() => [...document.querySelectorAll('main [role=radiogroup]')].flatMap((group) => {
          const edge = group.getBoundingClientRect().right;
          return [...group.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > edge + 0.5).map((e) => `${group.id}: ${e.textContent || e.id}`);
        }));
        assert.deepEqual(out, [], `${language} ${width}`);
      }
    }
    await size(1280, 800);
  });

  test('no WCAG 2.2 AA problem that a program can find, and nothing wider than the page', async () => {
    await loadAxe(s);
    const look = async (what) => {
      assert.deepEqual((await runAxe(s)).wrong, [], what);
      const wide = await s.script("(() => { const p = document.getElementById('page'); return p.scrollWidth - p.clientWidth; })()");
      assert.ok(wide <= 0, `${what}: ${wide} too wide`);
    };
    const window = (width, height, zoom) => s.app.evaluate(({ BrowserWindow }, [w, h, z]) => { const [one] = BrowserWindow.getAllWindows(); one.setContentSize(w, h); one.webContents.setZoomFactor(z); }, [width, height, zoom]);
    const account = 'environments.0.approvers.0.accountId';
    await field(s, 'environments.0.approvers.add').click();
    await field(s, 'environments.0.approvers.0.provider').selectOption('github');
    for (const [width, height, zoom] of [[1280, 800, 1], [960, 640, 1], [960, 640, 2]]) for (const theme of ['light', 'dark']) {
      const what = `${theme} ${width}x${height} at ${zoom * 100}%`;
      await window(width, height, 1);
      await s.page.locator('#view-settings').click();
      await s.page.locator(`#theme-${theme}`).click();
      await s.page.locator('#view-config').click();
      await window(width, height, zoom);
      await fill(s, { tenant: 'Not Good', 'environments.0.url': 'nowhere', [account]: '' });
      await s.page.locator('#review-form').click();
      await focused(s, 'config-errors');
      await look(`errors, ${what}`);
      await fill(s, { tenant: 'rooms', 'environments.0.url': `https://rooms.example.com/${'a-long-address-'.repeat(8)}`, [account]: '4242' });
      await review(s);
      await look(`difference, ${what}`);
      await s.page.locator('#close-review').click();
    }
  });
});
