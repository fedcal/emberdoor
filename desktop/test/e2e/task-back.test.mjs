/**
 * Screen E-29 in the real app, hidden: a task on a board is paused and goes on, through the path for writing, to a stand-in `gh`
 * whose board remembers the state. The first comment is refused, so the press ends half done.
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
import { printed } from '../github.mjs';
import { deliveryText } from '../named-there.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { answerAsPlatform } from './stand-in-gh.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
const REPO = 'acme/room-booking';
const [GOING, DONE] = ['Export the bookings of a month', 'Print the bookings of a day'];
const REASON = 'We wait for the customer';
const ME = { id: 583231, login: 'octocat' };
const STATES = { 'to-do': 'Todo', 'in-development': 'In Progress', done: 'Done', stopped: 'Blocked', cancelled: 'Dropped' };
/** A write is sent only when the clock of the platform, which its answers carry, is close to this one. */
const at = (body, code = 200) => ({ code, body, headers: { Date: new Date().toUTCString() } });
const issue = { number: 1, node_id: 'I_1', repository_url: `https://api.github.com/repos/${REPO}`, title: GOING, body: 'Words', state: 'open', state_reason: null, updated_at: '2026-12-25T08:00:00Z', html_url: `https://github.com/${REPO}/issues/1`, assignees: [ME], labels: [], comments: 0 };
const comment = () => ({ id: 5, body: REASON, user: ME, created_at: new Date().toISOString() });
const answers = () => ({
  user: at(ME),
  [`repos/${REPO}`]: at({ full_name: REPO, permissions: { push: true, triage: true }, owner: { login: 'acme', type: 'Organization' } }),
  [`repos/${REPO}/issues/1`]: at(issue),
  [`POST repos/${REPO}/issues/1/comments`]: [at({ message: 'Forbidden' }, 403), at(comment(), 201)],
  [`repos/${REPO}/issues/comments/5`]: at(comment()),
});

async function withStates(project) {
  const git = (...args) => execFileSync('git', ['-C', project, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
  await mkdir(path.join(project, PRODUCT.folder), { recursive: true });
  await writeFile(path.join(project, PRODUCT.folder, DELIVERY_NAME), deliveryText());
  await writeFile(path.join(project, PRODUCT.folder, 'tracker.json'), JSON.stringify({ stepStates: STATES }));
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'states');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
}

/** The board, written out whole as a program: it keeps the state of the one card in a file, and gives anything else to the stand-in. */
function board({ rest, kept, sent, names, read, moved }) {
  const { appendFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs');
  const { spawnSync } = require('node:child_process');
  const args = process.argv.slice(2);
  if (args.at(-1) !== 'graphql') { process.exitCode = spawnSync(rest, args, { stdio: 'inherit' }).status; return; }
  const { query, variables } = JSON.parse(readFileSync(0, 'utf8'));
  if (query.startsWith('mutation')) {
    appendFileSync(sent, `${JSON.stringify({ asked: 'status', input: variables.option })}\n`);
    writeFileSync(kept, variables.option);
    process.stdout.write(moved);
  } else process.stdout.write(read[existsSync(kept) ? readFileSync(kept, 'utf8') : names.indexOf('In Progress')]);
}
async function withBoard(s) {
  await answerAsPlatform(s, { answers: answers() });
  const bin = (name) => path.join(s.home, 'bin', name);
  await rename(bin('gh'), bin('gh-rest'));
  const names = Object.values(STATES);
  const project = { id: 'PVT_1', title: 'Bookings', closed: false, viewerCanUpdate: true, field: { id: 'F_1', options: names.map((name, i) => ({ id: String(i), name })) } };
  const headers = { Date: new Date().toUTCString() };
  const itemIn = (name) => printed(200, { data: { node: { id: 'PVTI_1', updatedAt: '2026-12-25T08:00:00Z', project, content: { number: 1, repository: { nameWithOwner: REPO } }, fieldValueByName: { name } } } }, headers).stdout;
  const given = { rest: bin('gh-rest'), kept: path.join(s.home, 'board'), sent: path.join(s.home, 'gh-sent.txt'), names, read: names.map(itemIn), moved: printed(200, { data: { updateProjectV2ItemFieldValue: { projectV2Item: { id: 'PVTI_1' } } } }, headers).stdout };
  await writeFile(bin('gh'), `#!${process.execPath}\n${board}\nboard(${JSON.stringify(given)});\n`, { mode: 0o755 });
}

describe('stopping a task and going on', { skip }, () => {
  let s;
  const optionOf = (name) => String(Object.values(STATES).indexOf(name));
  const sent = async () => (await readFile(path.join(s.home, 'gh-sent.txt'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)).map(({ asked, input }) => [asked.split('/').at(-1), input.startsWith('{') ? JSON.parse(input).body : input]);
  const panel = () => s.page.locator('main').innerText();
  const openTask = async (title) => {
    await goTo(s.page, 'tasks');
    await s.page.getByRole('link', { name: title }).first().press('Enter');
    await s.page.locator('#panel-taskBack').waitFor();
  };
  const picture = (name) => (process.env.PICTURES ? s.page.screenshot({ path: path.join(process.env.PICTURES, `back-${name}.png`), fullPage: true }) : undefined);

  before(async () => {
    s = await launch({ claude: false });
    await withStates(s.project);
    await mkdir(path.join(s.home, 'bin'), { recursive: true });
    await symlink(path.join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), 'git'), path.join(s.home, 'bin', 'git'));
    const store = createStore({ dataStore: createJsonStore(s.data), project: { folder: () => s.project, need: () => s.project }, digest: createDigest() });
    const card = (task, projectItem) => ({ ...task, source: { ...task.source, projectItem } });
    await store.save([
      card(taskFrom({ sourceId: '1', place: REPO, title: GOING, state: 'In Progress', assignees: ['583231'] }), 'PVTI_1'),
      card(taskFrom({ sourceId: '2', place: REPO, title: DONE, state: 'Done', assignees: ['583231'] }), 'PVTI_2'),
    ]);
    await withBoard(s);
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await loadAxe(s);
  });
  after(() => s?.close());

  test('what each way does is read before anything is pressed, also in a narrow window', async () => {
    await openTask(GOING);
    await s.page.locator('#back-ways').press('Enter');
    await s.page.locator('#back-pause').waitFor();
    assert.match(await panel(), /The delivery state is not up to date/);
    assert.match(await panel(), /The state goes from In Progress to Blocked, and your reason is added as a comment/);
    // Nobody gives the delivery record yet, so the app does not know whether it is merged: it is not cancelled, and nothing is said of the customers (requirement 248).
    assert.match(await panel(), /Cancel the task.*: The delivery record could not be read, so the app does not know whether the code is merged/);
    assert.deepEqual([await s.page.locator('#back-cancel, #back-way-cancel').count(), /Customers see nothing|has not left its branch/.test(await panel())], [0, false]);
    await picture('ways');
    assert.deepEqual([(await runAxe(s)).wrong, await sent()], [[], []]);
    await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); w.setContentSize(960, 640); w.webContents.setZoomFactor(3); });
    await s.page.locator('#open-menu').waitFor();
    assert.equal(await s.script("[...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length"), 0);
    await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); w.webContents.setZoomFactor(1); w.setContentSize(1280, 800); });
    await s.page.locator('#open-menu').waitFor({ state: 'detached' });
  });

  test('without a reason the field gets the focus, and nothing is prepared', async () => {
    await s.page.locator('#back-pause').press('Enter');
    await s.page.getByText('Write why first.').waitFor();
    assert.equal(await s.script('document.activeElement.id'), 'back-reason');
  });

  test('a pause is shown, asked for each thing, and ends half done when the comment is refused', async () => {
    await s.page.locator('#back-reason').fill(REASON);
    await s.page.locator('#back-pause').press('Enter');
    await s.page.locator('#back-yes').waitFor();
    assert.deepEqual([await sent(), (await runAxe(s)).wrong], [[], []]);
    const shown = await s.page.locator('[aria-labelledby="back-review-title"]').innerText();
    // The names of the writes come from the program that writes: one without its words would be shown as the name of a word.
    assert.deepEqual([/taskBack\./.test(shown), /^State\b/m.test(shown), /Comment/.test(shown)], [false, true, true]);
    await picture('review');
    await s.answerDialogs(1);
    await s.page.locator('#back-yes').press('Enter');
    await s.page.locator('#back-half').waitFor();
    await picture('half');
    assert.deepEqual([await sent(), (await runAxe(s)).wrong], [[['status', optionOf('Blocked')], ['comments', REASON]], []]);
  });

  test('only the reason is written again, and then the page says that the task is stopped', async () => {
    await s.page.locator('#back-rest').press('Enter');
    await s.page.locator('#back-yes').press('Enter');
    await s.page.locator('#back-resume').waitFor();
    await picture('stopped');
    assert.deepEqual([(await sent()).slice(2), (await runAxe(s)).wrong], [[['comments', REASON]], []]);
  });

  test('the main button of the page leads here, and the task goes on where it was', async () => {
    await s.page.locator('#next').press('Enter');
    assert.equal(await s.script("document.activeElement.closest('[role=region]')?.getAttribute('aria-labelledby') ?? document.activeElement.id"), 'panel-taskBack');
    await s.page.locator('#back-resume').press('Enter');
    await s.page.locator('#back-yes').press('Enter');
    await s.page.locator('#back-ways').waitFor();
    assert.deepEqual((await sent()).slice(3), [['status', optionOf('In Progress')]]);
  });

  test('a task that is done is opened again as a new one, which is only begun', async () => {
    await openTask(DONE);
    await s.page.locator('#back-ways').press('Enter');
    await s.page.locator('#back-reason').fill('It fails in March');
    await s.page.locator('#back-write').press('Enter');
    await s.page.getByText('It comes after #2.').first().waitFor();
    await picture('new');
    assert.equal((await sent()).length, 4);
  });
});
