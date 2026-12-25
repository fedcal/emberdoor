/** The tasks that are only on this computer, in the real app: made, kept, seen again after a new start, and one whose file is damaged. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { ON } from '../../src/parts/index.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const TITLE = 'Ask the shops for their hours in August';
const CONDITION = 'Every shop has answered';
const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';

describe('the tasks of this computer', { skip }, () => {
  let s;
  const main = () => s.page.locator('main').innerText();
  const openProject = async () => { await s.chooseFolder(s.project); await s.page.locator('#choose').press('Enter'); await goTo(s.page, 'tasks'); };
  const create = async (title, why = '') => {
    await s.page.locator('#create-task').press('Enter');
    await s.page.locator('#new-title').fill(title);
    await s.page.locator('#new-text').fill(why);
    await s.page.locator('#new-first').fill(CONDITION);
    await s.page.locator('#save-task').press('Enter');
    await s.page.locator('#task-made').waitFor();
    const [key] = /LOCAL-t[2-9a-z]{5}/.exec(await main());
    return key;
  };
  /** The files of the tasks, as `{ file, text }`. */
  const records = async () => {
    const [folder] = (await readdir(s.data)).filter((name) => /^tasks-[0-9a-f]{32}$/.test(name));
    const files = (await readdir(path.join(s.data, folder))).filter((name) => name.endsWith('.json')).map((name) => path.join(s.data, folder, name));
    return Promise.all(files.map(async (file) => ({ file, text: await readFile(file, 'utf8') })));
  };
  const focused = () => s.script('document.activeElement.id');
  before(async () => { s = await launch(); await openProject(); });
  after(() => s?.close());

  test('a project without tasks says so and offers to write the first one', async () => {
    await s.page.locator('#create-task').waitFor();
    assert.match(await main(), /No tasks yet/);
    await loadAxe(s);
    assert.deepEqual((await runAxe(s)).wrong, []);
  });

  test('the form says that nobody else sees it, takes the keyboard to what is missing, and keeps what was typed', async () => {
    await s.page.locator('#create-task').press('Enter');
    await s.page.locator('#new-title').waitFor();
    assert.equal(await focused(), 'title');
    assert.match(await main(), /no repository on GitHub[\s\S]*The group does not see it\.[\s\S]*If you lose this computer, you lose the task\./);
    await s.page.locator('#new-first').fill(CONDITION);
    await s.page.locator('#save-task').press('Enter');
    await s.page.locator('#new-title-error').waitFor();
    assert.equal(await focused(), 'new-title');
    assert.equal(await s.page.locator('#new-title').getAttribute('aria-describedby'), 'new-title-hint new-title-error');
    assert.deepEqual((await runAxe(s)).wrong, []);
    await goTo(s.page, 'project');
    await goTo(s.page, 'tasks');
    await s.page.locator('#create-task').press('Enter');
    assert.equal(await s.page.locator('#new-first').inputValue(), CONDITION);
    await s.page.locator('#leave-form').press('Enter');
    await s.page.locator('#create-task').waitFor();
  });

  test('why it is needed takes three lines, and Enter starts another one', async () => {
    await s.page.locator('#create-task').press('Enter');
    const why = s.page.locator('#new-text');
    const [high, low] = await Promise.all(['#new-text', '#new-title'].map(async (id) => (await s.page.locator(id).boundingBox()).height));
    assert.ok(high >= 3 * 24 && high > low, `${high} and ${low}`);
    await why.focus();
    for (const key of ['O', 'n', 'e', 'Enter', 'T', 'w', 'o']) await s.page.keyboard.press(key);
    assert.equal(await why.inputValue(), 'One\nTwo');
    assert.equal(await s.page.locator('#task-made').count(), 0, 'and creates nothing');
    assert.deepEqual((await runAxe(s)).wrong, []);
  });

  test('the window does not close over what was typed without asking, also from the list; another project asks first', async () => {
    await s.page.locator('#leave-form').press('Enter');
    await s.answerClosing(0);
    await s.app.evaluate(({ BrowserWindow }) => { globalThis.asked = null; BrowserWindow.getAllWindows()[0].close(); });
    for (let i = 0; i < 100 && !(await s.asked()); i += 1) await new Promise((go) => { setTimeout(go, 50); });
    const { message, detail } = await s.asked();
    assert.equal(message, 'Close without saving?');
    assert.doesNotMatch(detail, /configuration/i);
    assert.equal(await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);
    await s.page.locator('#change-project').press('Enter');
    await s.page.locator('#status', { hasText: /changes you did not save/ }).waitFor();
    await s.page.locator('#create-task').press('Enter');
    assert.equal(await s.page.locator('#new-text').inputValue(), 'One\nTwo');
    for (const id of ['new-text', 'new-first']) await s.page.locator(`#${id}`).fill('');
    await s.page.locator('#leave-form').press('Enter');
  });

  test('it is written in the data of the app and not in the project, and is on the list with its mark', async () => {
    const key = await create(TITLE, 'They change.\nAsk in July.');
    assert.deepEqual((await runAxe(s)).wrong, []);
    await s.page.locator('#to-tasks').press('Enter');
    await s.page.locator('#open-first').waitFor();
    assert.match(await main(), new RegExp(`It is your turn[\\s\\S]*${key} · ${TITLE}[\\s\\S]*Only on this computer[\\s\\S]*The group does not see it`));
    assert.deepEqual((await runAxe(s)).wrong, []);
    await s.page.locator('#tasks-look-columns').press('Space');
    await s.page.locator('[data-column=to-do] [data-mark=local]').waitFor();
    assert.deepEqual((await runAxe(s)).wrong, []);
    await s.page.locator('#tasks-look-list').press('Space');
    const [record] = await records();
    const { title, text } = JSON.parse(record.text).value.fields;
    assert.deepEqual([title.read, text.read], [TITLE, 'They change.\nAsk in July.']);
    const written = await readdir(s.project, { recursive: true });
    assert.deepEqual(written, [], 'nothing of it is in the project');
    const log = await s.script("window.emberdoor.ask('log.read')");
    assert.doesNotMatch(JSON.stringify(log), new RegExp(`${TITLE}|${CONDITION}|${key}`), 'and nothing in the log');
  });

  test('its page opens from the list, and the page of no task leads back', async () => {
    await s.page.locator('#open-first').press('Enter');
    await s.page.locator('h1', { hasText: TITLE }).waitFor();
    assert.match(await main(), /only on this computer/);
    await goTo(s.page, 'tasks');
  });

  test('after a new start the tasks are there, and one whose file is damaged is named while the others stay', async () => {
    const second = await create('Print the list of the day');
    await s.stop();
    const damaged = (await records()).find(({ text }) => text.includes(second));
    await writeFile(damaged.file, damaged.text.slice(0, 40));
    const { home } = s;
    s = await launch({ again: home });
    await openProject();
    await s.page.locator('#tasks-broken').waitFor();
    const said = await main();
    assert.match(said, new RegExp(`Not readable: ${second}\\.`));
    assert.match(said, new RegExp(`Tasks: 1\\.[\\s\\S]*${TITLE}`));
    await goTo(s.page, 'task');
    await s.page.locator('#leave-task').press('Enter');
    await s.page.locator('#tasks-all').waitFor();
  });

  test('showing more takes the keyboard to the first new one, also when nothing more is left to show', async () => {
    const { home, data, project } = s;
    await s.stop();
    const store = createStore({ dataStore: createJsonStore(data), project: { folder: () => project, need: () => project }, digest: createDigest() });
    await store.save(Array.from({ length: 60 }, (_, i) => taskFrom({ sourceId: String(i + 1), title: `Invented ${i + 1}` })));
    s = await launch({ again: home });
    await openProject();
    const more = s.page.getByRole('button', { name: 'Show more: All' });
    await more.press('Enter');
    await s.page.locator('#tasks-row-50:focus').waitFor();
    assert.equal(await more.count(), 0);
    await s.page.locator('#tasks-look-columns').press('Space');
    const column = s.page.locator('[data-column=not-recognised]');
    await column.getByRole('button').press('Enter');
    await s.page.locator('#column-not-recognised-10:focus').waitFor();
  });
});
