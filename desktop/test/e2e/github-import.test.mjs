/**
 * Screens E-02 and E-04 in the real app, hidden. The first import goes all the way, from the window to a stand-in `gh` and
 * to the records on the disk; the states that need a platform to misbehave are given invented answers in its place.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { pathsOf } from '../../src/core/tasks/github-paths.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { ON } from '../../src/parts/index.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { deliveryText } from '../named-there.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { answerAsPlatform } from './stand-in-gh.mjs';

const COUNTS = { new: 2, present: 8, drafts: 2, leftOut: 3, outside: 1, unseen: 2, duplicates: 0, received: 18 };
const PART = { ended: 'part', reason: 'too-many-requests', until: '2026-12-25T11:05:00Z', counts: COUNTS, open: 'github:example/orders#70', canResume: true, source: 'project' };

const REPO = 'acme/room-booking';
const PATHS = pathsOf(REPO);
const issue = (number) => ({
  number, title: `Invented task ${number}`, body: 'Words', state: 'open', state_reason: null, updated_at: new Date().toISOString(),
  html_url: `https://github.com/${REPO}/issues/${number}`, assignees: [], labels: [], milestone: null, comments: 0,
});
const GITHUB = {
  [PATHS.repository]: { body: { owner: { login: 'acme', type: 'Organization' } } },
  [PATHS.boards('Organization', 'acme')]: { body: [] },
  [PATHS.count(REPO, null)]: { body: { total_count: 2, incomplete_results: false } },
  [PATHS.issues({ offset: 0, size: 50, since: null }, 'all')]: { body: [issue(1), issue(2)] },
};

describe('importing from GitHub', { skip: !ON.tasks && 'the switch tasks is off' }, () => {
  let s;
  const answer = (command, data) => s.app.evaluate(({ ipcMain }, [name, given]) => {
    ipcMain.removeHandler(name);
    ipcMain.handle(name, () => ({ ok: true, data: given }));
  }, [command, data]);
  /** No problem that a program can find, and nothing wider than the page at the least size and 200%. */
  async function sound(what) {
    await loadAxe(s);
    assert.deepEqual((await runAxe(s)).wrong, [], what);
    await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); w.setContentSize(960, 640); w.webContents.setZoomFactor(2); });
    await s.page.locator('#open-menu').waitFor();
    assert.deepEqual(await s.script("[...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length"), 0, what);
    await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); w.webContents.setZoomFactor(1); w.setContentSize(1280, 800); });
    await s.page.locator('#view-tasks[aria-current=true]').waitFor();
    assert.equal(await s.page.locator('#view-taskImport').count(), 0, 'it has no entry in the menu');
  }
  before(async () => {
    s = await launch({ claude: false });
    await mkdir(path.join(s.project, PRODUCT.folder), { recursive: true });
    await writeFile(path.join(s.project, PRODUCT.folder, DELIVERY_NAME), deliveryText());
    await answerAsPlatform(s, { answers: GITHUB });
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
  });
  after(() => s?.close());

  test('an import goes from the window to the records, with GET only', async () => {
    await goTo(s.page, 'tasks');
    await s.page.locator('#import-tasks').click();
    await s.page.locator('#import-much-all').click();
    await s.page.getByText('about 2').first().waitFor();
    await s.page.locator('#import').click();
    await s.page.getByText('Items received: 2').waitFor();
    const asked = (await readFile(path.join(s.home, 'gh.txt'), 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    for (const args of asked) assert.deepEqual(args.slice(0, 3), ['api', '--method', 'GET']);
    await goTo(s.page, 'tasks');
    await s.page.getByText('Invented task 2').first().waitFor();
    await goTo(s.page, 'taskImport');
    await s.page.locator('#choose-import').click();
    await s.page.locator('#import').waitFor();
  });

  test('the choices are reached and taken with the keyboard, in both themes', async () => {
    await answer('taskImport.ways', { ...ANSWERS['taskImport.ways'], reason: 'no-right' });
    await goTo(s.page, 'taskImport');
    await s.page.locator('#import').click();
    await s.page.locator('#choose-import').click();
    await s.page.locator('#import').waitFor();
    await s.page.locator('#import-much-all').focus();
    await s.page.keyboard.press('Space');
    assert.equal(await s.page.locator('#import-much-all').isChecked(), true);
    for (const theme of ['light', 'dark']) {
      await goTo(s.page, 'settings');
      await s.page.locator(`#theme-${theme}`).click();
      await s.page.locator(`html[data-theme=${theme}]`).waitFor();
      await goTo(s.page, 'taskImport');
      await sound(`E-02 ${theme}`);
    }
  });

  test('what arrived is said with its numbers, and a part can be gone on with', async () => {
    await answer('taskImport.start', PART);
    await s.page.locator('#import').press('Enter');
    await s.page.locator('#resume-import').waitFor();
    assert.match(await s.page.locator('main').innerText(), /Items received: 18[\s\S]*Already here: 8/);
    await sound('E-04');
  });
});
