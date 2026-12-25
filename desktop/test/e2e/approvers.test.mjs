/**
 * Screens E-46, E-47 and E-30 in the real app, hidden: from the ticks to the file on the disk, with a stand-in `gh` and the
 * dialog of the system answered in place of a person.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { pathsIn } from '../../src/core/tasks/github-write-paths.mjs';
import { ON } from '../../src/parts/index.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { deliveryText } from '../named-there.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { answerAsPlatform } from './stand-in-gh.mjs';

const PATHS = pathsIn('acme/room-booking');
const GITHUB = {
  [PATHS.me]: { body: { id: 2, login: 'luca-conti' } },
  [PATHS.writers(1)]: { body: [{ id: 1, login: 'marta-riva', permissions: { push: true } }, { id: 2, login: 'luca-conti', permissions: { push: true } }] },
  [PATHS.person('1')]: { body: { id: 1, name: 'Marta Riva' } },
  [PATHS.person('2')]: { body: { id: 2, name: null } },
};

const EMPTY = `${JSON.stringify({ schema: 'task-rules.v1', members: [], approvers: { analysis: [] } }, null, 2)}\n`;

describe('who approves, and what happens by itself', { skip: !ON.tasks && 'the switch tasks is off' }, () => {
  let s;
  const file = () => readFile(path.join(s.project, PRODUCT.folder, 'tasks.json'), 'utf8').catch(() => null);
  async function sound(what) {
    await loadAxe(s);
    assert.deepEqual((await runAxe(s)).wrong, [], what);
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

  // The app asks only a remote of https or ssh, which this test has not: a first file is made in the unit tests.
  test('without a main branch no new file is prepared, and the page says why', async () => {
    await goTo(s.page, 'taskApprovers');
    await s.page.locator('#person-1-ok').click();
    await s.page.getByText('The main branch could not be read, so nothing is prepared').waitFor();
    assert.equal(await s.page.locator('#see-approvers').isDisabled(), true);
    await sound('E-46 held');
    assert.equal(await file(), null);
  });

  test('the file of the group goes from the ticks to the disk, after a no and then a yes', async () => {
    await writeFile(path.join(s.project, PRODUCT.folder, 'tasks.json'), EMPTY);
    await s.page.locator('#read-approvers').click();
    await s.page.locator('#approvers-group').getByText('Ticked as the file in your folder says.').waitFor();
    // The tick of before is kept over the reading.
    await s.page.locator('#person-2-in').click();
    await sound('E-46');
    await s.page.locator('#see-approvers').click();
    await s.page.locator('#save-approvers').waitFor();
    await sound('E-47');
    await s.answerDialogs(0);
    await s.page.locator('#save-approvers').click();
    await s.page.getByText('Nothing was written.').first().waitFor();
    assert.equal(await file(), EMPTY);
    await s.answerDialogs(1);
    await s.page.locator('#save-approvers').click();
    await s.page.locator('#look-approvers').waitFor();
    assert.match((await s.asked()).detail, /tasks\.json[\s\S]*marta-riva, luca-conti[\s\S]*Approve the analyses: marta-riva/);
    assert.deepEqual(JSON.parse(await file()), {
      schema: 'task-rules.v1', members: [{ provider: 'github', accountId: '1' }, { provider: 'github', accountId: '2' }],
      approvers: { analysis: [{ provider: 'github', accountId: '1' }] },
    });
  });

  test('from there to what happens by itself: without a main branch nothing is said to be known', async () => {
    await s.page.locator('#approvers-rules').click();
    await s.page.locator('#rules-unread-title').waitFor();
    assert.equal(await s.page.locator('#preview-rules').count(), 0);
    await sound('E-30 unread');
  });

  // The project of this test has no remote, so what its main branch says is given by hand. The difference is the real one.
  test('a choice of the group is shown as a difference from the file that was just written', async () => {
    const before = await file();
    await s.app.evaluate(({ ipcMain }, data) => {
      ipcMain.removeHandler('taskRules.read');
      ipcMain.handle('taskRules.read', () => ({ ok: true, data }));
    }, ANSWERS['taskRules.read']);
    await s.page.locator('#read-rules').click();
    await s.page.locator('#group-done-alone-and-tell').check();
    await sound('E-30');
    await s.page.locator('#preview-rules').click();
    await s.page.locator('#save-rules').waitFor();
    await sound('E-30 difference');
    await s.page.locator('#leave-rules').click();
    await s.page.locator('#preview-rules').waitFor();
    assert.equal(await file(), before);
  });

  test('"Save in the file" asks in the dialog of the system: a no writes nothing, a yes writes the choice', async () => {
    const before = await file();
    const save = async (answer) => {
      await s.page.locator('#preview-rules').click();
      await s.answerDialogs(answer);
      await s.page.locator('#save-rules').click();
      await s.page.locator('#save-rules').waitFor({ state: 'detached' });
    };
    await save(0);
    await s.page.getByText('Nothing was written.').first().waitFor();
    assert.equal(await file(), before);
    await save(1);
    await s.page.locator('#rules-written').waitFor();
    assert.match((await s.asked()).detail, /tasks\.json[\s\S]*Lines added: \d+/);
    assert.deepEqual(JSON.parse(await file()), { ...JSON.parse(before), automatic: { done: 'alone-and-tell' } });
  });
});
