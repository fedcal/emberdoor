/** A task divided by hand on this computer, in the real app. What goes to GitHub is proven against an invented one, in test/unit/task-create-send.test.mjs. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ON } from '../../src/parts/index.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';

describe('a new task and its parts', { skip }, () => {
  let s;
  const main = () => s.page.locator('main').innerText();
  const focused = () => s.script('document.activeElement.id');
  before(async () => {
    s = await launch();
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').press('Enter');
    await goTo(s.page, 'tasks');
    await s.page.locator('#create-task').press('Enter');
    for (const [id, text] of [['title', 'See who comes and who cancels'], ['first', 'The day shows who came'], ['second', 'The day shows who cancelled']]) await s.page.locator(`#new-${id}`).fill(text);
    await s.page.locator('#save-task').press('Enter');
    await s.page.locator('#to-tasks').press('Enter');
    await s.page.locator('#open-first').press('Enter');
    await loadAxe(s);
  });
  after(() => s?.close());

  test('its page leads to the sending and to the division, and without a repository the first says why it cannot', async () => {
    await s.page.locator('#send-task').press('Enter');
    await s.page.locator('#no-platform').waitFor();
    assert.deepEqual((await runAxe(s)).wrong, []);
    await goTo(s.page, 'task');
    await s.page.locator('#split-task').press('Enter');
    await s.page.locator('#part-title-0').waitFor();
    assert.deepEqual((await runAxe(s)).wrong, []);
  });

  test('a part without conditions takes the keyboard there, and the parts are made only when each has its own', async () => {
    await s.page.locator('#keep-parts').press('Enter');
    await s.page.locator('#part-title-0-error').waitFor();
    assert.equal(await focused(), 'part-title-0');
    await s.page.locator('#part-title-0').fill('Who comes');
    await s.page.locator('#part-title-1').fill('Who cancels');
    await s.page.locator('#keep-parts').press('Enter');
    assert.equal(await focused(), 'part-empty-1');
    await s.page.locator('#place-1').selectOption('1');
    await s.page.locator('#keep-parts').press('Enter');
    await s.page.locator('#task-made').waitFor();
    assert.match(await main(), /Who comes[\s\S]*Who cancels/);
    assert.deepEqual((await runAxe(s)).wrong, []);
    await s.page.locator('#to-tasks').press('Enter');
    await s.page.locator('#tasks-all').waitFor();
    assert.match(await main(), /See who comes and who cancels[\s\S]*Tasks: 3/);
  });
});
