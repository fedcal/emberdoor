/** Screens E-40 to E-45 in the real app, hidden: an analysis is written by hand in a real repository, from the first letter to version 2. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { ON } from '../../src/parts/index.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { WIDTHS } from '../../src/ui/layout.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
const TITLE = 'Move a booking';
const FILE = 'docs/tasks/70/analysis.md';

/** What is past the edge of the window, or cut in its place. */
const CUT = `(() => {
  const page = document.getElementById('page');
  const wrong = page.scrollWidth > page.clientWidth ? ['the page scrolls sideways: ' + page.scrollWidth + ' in ' + page.clientWidth] : [];
  for (const e of page.querySelectorAll('*')) {
    if (e.closest('[aria-hidden=true]')) continue;
    const r = e.getBoundingClientRect(), style = getComputedStyle(e);
    if (r.width > 0 && r.height > 0 && (r.left < -1 || r.right > innerWidth + 1)) wrong.push((e.id || e.textContent.slice(0, 30)) + ' is past the edge');
    if (r.width > 0 && style.overflowY === 'hidden' && e.scrollHeight > e.clientHeight + 1) wrong.push((e.id || e.textContent.slice(0, 30)) + ' is cut below');
  }
  return wrong;
})()`;

describe('an analysis written by hand', { skip }, () => {
  let s;
  let git;
  const field = (id) => s.page.locator(`#${id}`);
  const main = () => s.page.locator('main').innerText();
  const focusIs = (id) => s.page.waitForFunction((wanted) => document.activeElement?.id === wanted, id, { timeout: 5000 });
  const saved = () => s.page.getByText('Saved by itself on this computer').waitFor();
  const tab = (name) => field(`write-tabs-${name}`).press('Space');
  const size = async (width, height, zoom) => {
    await s.app.evaluate(({ BrowserWindow }, [w, h, z]) => { const [one] = BrowserWindow.getAllWindows(); one.setMinimumSize(1, 1); one.setContentSize(w, h); one.webContents.setZoomFactor(z); }, [width, height, zoom]);
    await s.page.waitForFunction(([wanted, narrow]) => Math.abs(innerWidth - wanted) <= 20 && Boolean(document.getElementById('open-menu')) === narrow, [width / zoom, width / zoom < WIDTHS.medium], { timeout: 5000 });
  };
  const openTask = async () => {
    await goTo(s.page, 'tasks');
    await s.page.getByRole('link', { name: TITLE }).first().press('Enter');
    await field('write-analysis').waitFor();
  };

  before(async () => {
    const programs = path.dirname(execFileSync('which', ['git'], { encoding: 'utf8' }).trim());
    s = await launch({ surroundings: { PATH: [programs, path.dirname(process.execPath)].join(path.delimiter) } });
    git = (...args) => execFileSync('git', args, { cwd: s.project, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: s.home, GIT_CONFIG_NOSYSTEM: '1' } });
    git('init', '-q');
    git('config', 'user.name', 'Example Person');
    git('config', 'user.email', 'test@example.invalid');
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', 'one');
    const store = createStore({ dataStore: createJsonStore(s.data), project: { folder: () => s.project, need: () => s.project }, digest: createDigest() });
    await store.save([taskFrom({ sourceId: '70', title: TITLE, text: 'By phone today.', conditions: ['It is moved', 'The old time is free'] })]);
    await s.chooseFolder(s.project);
    await field('choose').press('Enter');
    await loadAxe(s);
  });
  after(() => s?.close());

  test('it opens from the task with the keyboard, and what is typed is there after the page was left', async () => {
    await openTask();
    await field('write-analysis').press('Enter');
    await focusIs('title');
    await field('write-part-goal').pressSequentially('People phone to move a booking. ', { delay: 5 });
    await saved();
    assert.equal(await field('write-part-goal').inputValue(), 'People phone to move a booking. ');
    await field('leave-form').press('Enter');
    await s.page.getByText('Parts written').waitFor();
    assert.match(await main(), /1 of 12/);
    await field('write-analysis').press('Enter');
    await field('write-part-goal').waitFor();
    assert.equal(await field('write-part-goal').inputValue(), 'People phone to move a booking.');
  });

  test('the conditions of the platform come in when they are asked for, and a new one takes the next number', async () => {
    await tab('conditions');
    await field('take-conditions').press('Enter');
    await field('write-C2-what').waitFor();
    await field('add-condition').press('Enter');
    await focusIs('write-C3-what');
    await s.page.keyboard.type('Two people cannot take the same time');
    await tab('touches');
    await field('write-touch-code-yes').press('Space');
    await field('write-touch-code-where').fill('C1');
    await field('write-kinds-docker').press('Space');
    await s.page.getByText('Not known: 15 of 16').waitFor();
  });

  for (const theme of ['light', 'dark']) {
    test(`in the ${theme} theme nothing is cut on any tab, at 1280, at 320 pixels and at 200%, and no program finds a barrier`, async (t) => {
      t.after(() => size(1280, 800, 1));
      await field('leave-form').press('Enter');
      await goTo(s.page, 'settings');
      await field(`theme-${theme}`).click();
      await s.page.locator(`html[data-theme=${theme}]`).waitFor();
      await openTask();
      await field('write-analysis').press('Enter');
      for (const name of ['text', 'conditions', 'touches']) {
        await tab(name);
        for (const [width, height, zoom] of [[1280, 800, 1], [320, 640, 1], [960, 640, 2]]) {
          await size(width, height, zoom);
          const what = `${theme}, ${name}, ${width} at ${zoom * 100}%`;
          assert.deepEqual(await s.script(CUT), [], what);
          assert.deepEqual((await runAxe(s)).wrong, [], what);
        }
        await size(1280, 800, 1);
      }
    });
  }

  test('it becomes version 1 on its own branch, says what lacks, and version 2 goes on from it', async () => {
    const head = git('rev-parse', 'HEAD');
    await field('save-form').press('Enter');
    await s.page.locator('#analysis-missing').waitFor();
    assert.match(await main(), /nobody can approve it[\s\S]*The part “Risks” is missing or empty/);
    const text = git('show', `analysis/70:${FILE}`);
    assert.match(text, /People phone to move a booking\.[\s\S]*\| `code` \| `yes` \| C1 \| `docker` \|[\s\S]*\| \*\*C3\.\*\* Two people cannot take the same time \|/);
    assert.deepEqual([git('rev-parse', 'HEAD'), git('status', '--porcelain')], [head, ''], 'the open branch and the folder are as they were');
    await field('complete-conditions').press('Enter');
    await field('drop-C2').press('Enter');
    await field('restore-C2').waitFor();
    await field('open-C1').press('Enter');
    await focusIs('write-C1-what');
    await field('write-C1-code').fill('From the link to the new time');
    await s.page.getByText(/What changes: conditions corrected 1, conditions taken away 1/).waitFor();
    await field('save-form').press('Enter');
    await s.page.getByText('Saved by Example Person').waitFor();
    assert.equal(git('rev-list', '--count', 'analysis/70', '--', FILE).trim(), '2');
    assert.doesNotMatch(git('show', `analysis/70:${FILE}`), /\*\*C2\.\*\*/);
  });
});
