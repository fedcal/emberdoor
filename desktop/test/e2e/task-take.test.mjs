/**
 * Screen E-09 in the real app, hidden: a task is taken from its page, through the path for writing, to a stand-in `gh`.
 * The sentences of a half-done and of an unknown take are given to the page in place of the answer of the computer.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rename, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { ON } from '../../src/parts/index.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { deliveryText } from '../named-there.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { answerAsPlatform } from './stand-in-gh.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
const REPO = 'acme/room-booking';
const TITLE = 'Export the bookings of a month';
const ME = { id: 583231, login: 'octocat' };
const issue = (assignees) => ({
  number: 1, node_id: 'I_1', repository_url: `https://api.github.com/repos/${REPO}`, title: TITLE, body: 'Words', state: 'open', state_reason: null, updated_at: '2026-12-25T08:00:00Z',
  html_url: `https://github.com/${REPO}/issues/1`, assignees, labels: [], milestone: null, comments: 0,
});
/** A write is sent only when the clock of the platform, which its answers carry, is close to this one. */
const at = (body) => ({ body, headers: { Date: new Date().toUTCString() } });
const GITHUB = {
  user: at(ME),
  [`user/${ME.id}`]: at(ME),
  [`repos/${REPO}/assignees/${ME.login}`]: at({}),
  [`repos/${REPO}`]: at({ full_name: REPO, permissions: { push: true, triage: true }, owner: { login: 'acme', type: 'Organization' } }),
  [`repos/${REPO}/issues/1`]: at(issue([])),
  [`PATCH repos/${REPO}/issues/1`]: at(issue([ME])),
};

/** An open issue is "To do" only where the project says so, on its main branch: without it the step is not known and nothing is offered. */
async function withStates(project) {
  const git = (...args) => execFileSync('git', ['-C', project, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
  await mkdir(path.join(project, PRODUCT.folder), { recursive: true });
  await writeFile(path.join(project, PRODUCT.folder, DELIVERY_NAME), deliveryText());
  await writeFile(path.join(project, PRODUCT.folder, 'tracker.json'), JSON.stringify({ stepStates: { 'to-do': 'open' } }));
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'states');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
}

/** The stand-in does not remember: from the call that changes the issue on, another one answers, for which it is mine. */
async function changesForGood(s) {
  const bin = (name) => path.join(s.home, 'bin', name);
  const changed = path.join(s.home, 'changed');
  await answerAsPlatform(s, { answers: { ...GITHUB, [`repos/${REPO}/issues/1`]: at(issue([ME])) } });
  await rename(bin('gh'), bin('gh-after'));
  await answerAsPlatform(s, { answers: GITHUB });
  await rename(bin('gh'), bin('gh-before'));
  await writeFile(bin('gh'), `#!/bin/sh\ncase "$*" in *PATCH*) : > "${changed}";; esac\nif [ -e "${changed}" ]; then exec "${bin('gh-after')}" "$@"; fi\nexec "${bin('gh-before')}" "$@"\n`, { mode: 0o755 });
}

describe('taking a task', { skip }, () => {
  let s;
  const sent = async () => (await readFile(path.join(s.home, 'gh-sent.txt'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const openTask = async () => {
    await goTo(s.page, 'tasks');
    await s.page.getByRole('link', { name: TITLE }).first().press('Enter');
    await s.page.locator('#take').waitFor();
  };

  before(async () => {
    s = await launch({ claude: false });
    await withStates(s.project);
    // The app has a PATH of its own here, and reads the states with git.
    await mkdir(path.join(s.home, 'bin'), { recursive: true });
    await symlink(path.join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), 'git'), path.join(s.home, 'bin', 'git'));
    const store = createStore({ dataStore: createJsonStore(s.data), project: { folder: () => s.project, need: () => s.project }, digest: createDigest() });
    await store.save([taskFrom({ sourceId: '1', place: REPO, title: TITLE, state: 'open' })]);
    await answerAsPlatform(s, { answers: GITHUB });
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await loadAxe(s);
  });
  after(() => s?.close());

  test('what changes is shown first, and nothing is sent by showing it', async () => {
    await openTask();
    assert.match(await s.page.locator('#page').innerText(), /Who has it[\s\S]*octocat/);
    assert.deepEqual(await sent(), []);
    assert.deepEqual((await runAxe(s)).wrong, []);
    await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); w.setContentSize(960, 640); w.webContents.setZoomFactor(2); });
    await s.page.locator('#open-menu').waitFor();
    assert.equal(await s.script("[...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length"), 0);
    await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); w.webContents.setZoomFactor(1); w.setContentSize(1280, 800); });
    await s.page.locator('#view-tasks').waitFor();
  });

  test('a no to the question of the system sends nothing', async () => {
    await s.answerDialogs(0);
    await s.page.locator('#take').press('Enter');
    await s.page.getByText('Nothing was written.').first().waitFor();
    assert.deepEqual(await sent(), []);
  });

  test('a half-done and an unknown take are said, each in its words', async () => {
    const answer = (data) => s.app.evaluate(({ ipcMain }, given) => {
      const usual = ipcMain._invokeHandlers.get('taskTake.take');
      ipcMain.removeHandler('taskTake.take');
      ipcMain.handle('taskTake.take', () => { ipcMain.removeHandler('taskTake.take'); ipcMain.handle('taskTake.take', usual); return { ok: true, data: given }; });
    }, data);
    await answer({ outcome: 'cancelled', done: ['assignee'], left: ['state'] });
    await s.page.locator('#take').press('Enter');
    await s.page.getByText('Half done. Written: Who has it. Not written: State.').waitFor();
    await answer({ outcome: 'unknown', done: ['assignee'], left: ['state'], writeId: 'w' });
    await s.page.locator('#take').press('Enter');
    await s.page.getByText('Half done. Written: Who has it. Not known whether written: State.').waitFor();
    await s.page.locator('#look-take').waitFor();
    // The task is read again after an answer: the next test begins when that is over.
    await s.page.locator('#take').waitFor();
    assert.deepEqual((await runAxe(s)).wrong, []);
  });

  test('a yes sends the person, once, and the page says the task is mine', async () => {
    await changesForGood(s);
    await openTask();
    await s.answerDialogs(1);
    await s.page.locator('#take').press('Enter');
    await s.page.getByText('It is yours already').waitFor();
    assert.deepEqual((await sent()).map(({ asked, input }) => [asked, JSON.parse(input)]), [[`PATCH repos/${REPO}/issues/1`, { assignees: [ME.login] }]]);
  });
});
