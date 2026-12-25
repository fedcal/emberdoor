/**
 * Screens E-16 and E-17 in the real app, hidden: a yes to an analysis, a yes that no longer counts, and one that is taken back while
 * the platform does not answer. The tests are one story, in order. git is the real one with a folder in place of the platform
 * (stand-in-git.mjs), and `gh` is a stand-in: nothing reaches the network. The dialogs of the system are answered in place of a person.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { pathsOf } from '../../src/core/tasks/github-paths.mjs';
import { taskOfIssue } from '../../src/core/tasks/github-task.mjs';
import { pathsIn } from '../../src/core/tasks/github-write-paths.mjs';
import { ON } from '../../src/parts/index.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { deliveryText } from '../named-there.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { LUCA, MARTA, withTable } from '../tasks/approvals.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { CUT, setSize, setTheme, stopsOf } from './drawn.mjs';
import { goTo, launch } from './launch.mjs';
import { answerAsPlatform } from './stand-in-gh.mjs';
import { addressOf, folderAsPlatform, setPlatform } from './stand-in-git.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
const PLACE = 'example/orders';
const TITLE = 'Export the bookings of a month';
const BRANCH = 'analysis/70';
const FOLDER = 'docs/tasks/70';
const REASON = 'The estimate leaves out the old bookings';
const ISSUE = { number: 70, repository_url: `https://api.github.com/repos/${PLACE}`, title: TITLE, body: 'The shops write them down by hand.', state: 'open', state_reason: null, updated_at: '2026-12-24T09:00:00Z', html_url: `https://github.com/${PLACE}/issues/70`, assignees: [{ id: 9919, login: 'marta' }], labels: [], milestone: null, comments: 0 };
const RULES = JSON.stringify({ schema: 'task-rules.v1', members: [LUCA], approvers: { analysis: [MARTA] } });
/** The app looks at the branches again after two seconds (FRESH_MS in computer/tasks/analysis-branch.mjs). */
const LOOKED_MS = 2_100;
const analysis = (outcome) => whole({ outcome, changes: withTable({}) });

/** What the platform says of the account, of the task and of the branch, which is where the folder has it at that moment. */
function answersOf(bare) {
  const there = pathsIn(PLACE);
  const branch = { fill: path.join(bare, 'refs/heads', BRANCH), body: { ref: `refs/heads/${BRANCH}`, object: { sha: '@fill' } } };
  return { [there.me]: { body: { id: 9919, login: 'marta' } }, [there.repository]: { body: { full_name: PLACE, default_branch: 'main', permissions: { push: true } } }, [pathsOf(PLACE).issue(70)]: { body: ISSUE }, [there.branch(BRANCH)]: branch };
}
const silent = (answers) => Object.fromEntries(Object.keys(answers).map((asked) => [asked, { ends: 1 }]));

/** The project of Marta, who may approve, with an analysis that Luca wrote and sent. */
async function projectOf() {
  const project = await repository();
  const { git, remote, folder, commit } = project;
  const delivery = deliveryText({ forge: { repository: PLACE } });
  await commit('main', { [`${PRODUCT.folder}/tasks.json`]: RULES, [DELIVERY_FILE]: delivery });
  await mkdir(path.join(folder, PRODUCT.folder), { recursive: true });
  await writeFile(path.join(folder, DELIVERY_FILE), delivery);
  git('push', '-q', 'origin', 'main');
  git('remote', 'set-url', 'origin', addressOf(PLACE));
  const send = (branch) => { git('push', '-q', remote, branch); git('update-ref', `refs/remotes/origin/${branch}`, `refs/heads/${branch}`); };
  send('main');
  return {
    ...project,
    /** A version that Luca writes and sends. */
    async write(text) { await commit(BRANCH, { [`${FOLDER}/analysis.md`]: text }, 'The analysis of 70'); send(BRANCH); await sleep(LOOKED_MS); },
    /** The answers that the platform has, in their order. */
    answers: () => git('--git-dir', remote, 'ls-tree', '--name-only', BRANCH, `${FOLDER}/approvals/`).split('\n').filter(Boolean).map((name) => JSON.parse(git('--git-dir', remote, 'show', `${BRANCH}:${name}`))),
    here: () => git('ls-tree', '--name-only', BRANCH, `${FOLDER}/approvals/`).split('\n').filter(Boolean).length,
  };
}

describe('the answer to an analysis', { skip }, () => {
  let s, project;
  const at = (id) => s.page.locator(`#${id}`);
  const textOf = (id) => at(id).innerText();
  const press = (id) => at(id).press('Enter');
  const panel = () => s.page.locator('[aria-labelledby="panel-analysisApproval"]').innerText();
  const status = (words) => s.page.locator('#status').getByText(words).waitFor();
  const stepNow = () => s.page.locator('main [data-step]').first().getAttribute('data-step');
  /** The task from the list, with this piece of the panel drawn. */
  const open = async (id) => {
    await goTo(s.page, 'tasks');
    await s.page.getByRole('link', { name: TITLE }).first().press('Enter');
    await at(id).waitFor();
  };
  /** Answers the next dialogs in their order, with 1 for yes, and every other one with no. */
  const answer = (...given) => s.app.evaluate(({ dialog }, left) => {
    globalThis.said = [];
    dialog.showMessageBox = async (_window, { message, detail, buttons }) => { globalThis.said.push([message, detail, buttons.at(-1)].join('\n')); return { response: left.shift() ?? 0 }; };
  }, given);
  const said = () => s.app.evaluate(() => globalThis.said);
  async function seen(id) {
    try { await at(id).waitFor({ timeout: 12000 }); } catch (error) {
      console.log('CAUGHT', id, await s.page.evaluate(() => JSON.stringify({ step: document.querySelector('main [data-step]')?.dataset.step, status: document.querySelector('#status')?.innerText, ids: [...document.querySelectorAll('[id^=approval-]')].map((e) => e.id), panel: document.querySelector('[aria-labelledby="panel-analysisApproval"]')?.innerText.slice(0, 900), focus: document.activeElement?.id })));
      console.log('said', JSON.stringify((await said()).map((o) => o.slice(0, 80))), 'there', project.answers().map((o) => o.answer), 'here', project.here());
      console.log((await readFile(path.join(s.home, 'git.txt'), 'utf8')).split('\n').slice(-8).join(' | '));
      console.log((await readFile(path.join(s.home, 'gh.txt'), 'utf8')).split('\n').slice(-12).map((l) => l.split(',').at(-1)).join(' | '));
      throw error;
    }
  }
  async function connect(answers) {
    await setPlatform(s, answers);
    await answerAsPlatform(s, { answers: answers ? answersOf(project.remote) : silent(answersOf(project.remote)) });
  }
  async function start(options) {
    s = await launch({ claude: false, ...options });
    await folderAsPlatform(s, { place: PLACE, bare: project.remote });
    await s.chooseFolder(project.folder);
  }
  /** In both themes, wide and narrow: nothing is cut and no program finds a barrier. */
  async function drawn(state, id) {
    await loadAxe(s);
    for (const theme of ['light', 'dark']) {
      await setTheme(s, theme);
      await open(id);
      for (const [width, height] of [[1280, 800], [320, 640]]) {
        await setSize(s, width, height);
        await at(id).waitFor();
        const what = `${state}, ${theme}, ${width}`;
        assert.deepEqual(await s.script(CUT), [], what);
        const { checked, wrong } = await runAxe(s);
        assert.ok(checked > 0, what);
        assert.deepEqual(wrong, [], what);
      }
      await setSize(s, 1280, 800);
    }
  }

  before(async () => {
    project = await projectOf();
    await project.write(analysis('The bookings of a month in a sheet.'));
    await start();
    await connect(true);
    const store = createStore({ dataStore: createJsonStore(s.data), project: { folder: () => project.folder, need: () => project.folder }, digest: createDigest() });
    await store.save([taskOfIssue(ISSUE, { repository: PLACE, at: '2026-12-25T08:00:00Z' })]);
    await at('choose').press('Enter');
  });
  after(async () => { await s?.close(); await project?.done(); });

  test('before a yes the page says which version, what was checked and who may answer', async () => {
    await open('approval-press');
    assert.equal(await stepNow(), 'analysis-ready');
    const page = await panel();
    for (const words of [/Version 1 of the analysis/, /The bookings of a month in a sheet\./, /docs\/tasks\/70\/analysis\.md/, /sha256:[0-9a-f]{64}/, /marta\s+This is you\.\s+✓\s+May approve/, /An agent, or an automatic rule[\s\S]*Never/, /The system asks you twice/, /Nothing on the platform enforces it/]) assert.match(page, words);
    assert.equal(await at('approval-why').count(), 0);
    assert.match(await readFile(path.join(s.home, 'git.txt'), 'utf8'), /^(?:(?:ls-remote|fetch) file\n)+$/, 'the list of who may approve was fetched, from the folder only');
  });

  test('the keyboard reaches the reading of the analysis and then the yes, and nothing covers them', async () => {
    await open('approval-press');
    const stops = await stopsOf(s);
    assert.deepEqual(stops.filter(({ free }) => !free), []);
    assert.deepEqual(stops.slice(-2).map(({ id }) => id), ['read-to-approve', 'approve-analysis']);
  });

  test('before a yes it is whole in both themes, wide and narrow', () => drawn('before a yes', 'approval-press'));

  test('a no to either question leaves nothing', async () => {
    for (const given of [[0], [1, 0]]) {
      await open('approval-press');
      await answer(...given);
      await press('approve-analysis');
      await status('Nothing was written.');
      assert.equal((await said()).length, given.length);
      assert.deepEqual([project.here(), project.answers(), await stepNow()], [0, [], 'analysis-ready']);
    }
  });

  test('a yes takes two questions, the second shows all that is written, and then it is on the platform', async () => {
    await open('approval-press');
    await answer(1, 1);
    await press('approve-analysis');
    await seen('approval-given');
    const [first, second] = await said();
    assert.match(first, /^Approve version 1 of the analysis of 70\?\n[\s\S]*[\s\S]*marta[\s\S]*\nApprove version 1$/);
    assert.match(second, /On GitHub, as marta\nIn example\/orders, on analysis\/70\n[\s\S]*Message: “Approve version 1 of the analysis of 70”/);
    const [yes, ...others] = project.answers();
    assert.deepEqual([yes.answer, yes.by, yes.ownWork, yes.subject.version, others], ['yes', MARTA, false, 1, []]);
    for (const words of [`${FOLDER}/approvals/1.json`, '"answer":"yes"', yes.subject.document, yes.subject.task, yes.at]) assert.ok(second.includes(words), words);
    assert.doesNotMatch(second, /do not fit/);
    assert.match(await panel(), /Version 1 is approved[\s\S]*Who\s+marta/);
    assert.equal(await stepNow(), 'in-development');
  });

  test('a yes is whole in both themes, wide and narrow', () => drawn('a yes', 'approval-given'));

  test('a new version ends the yes, and the page shows what is different', async () => {
    await project.write(analysis('The bookings of a month in a sheet, with who booked.'));
    await open('approval-lapsed');
    assert.equal(await stepNow(), 'analysis-ready');
    assert.match(await panel(), /The analysis changed after the yes\.[\s\S]*with who booked[\s\S]*Last saved by Luca/);
    await drawn('a yes that ended', 'approval-lapsed');
  });

  test('a yes taken back without a network holds the task at once, and after a restart', async () => {
    await open('approval-press');
    await answer(1, 1);
    await press('approve-analysis');
    await seen('approval-given');
    assert.equal(await stepNow(), 'in-development');
    await connect(false);
    await press('withdraw-approval');
    await at('approval-reason').fill(REASON);
    await answer(1);
    await press('send-withdrawal');
    await seen('approval-waits');
    assert.match((await said()).join('\n'), new RegExp(`^Take back the yes to version 2 of the analysis of 70\\?\\n[\\s\\S]*The reason: ${REASON}`));
    assert.equal(await stepNow(), 'analysis-ready');
    await s.stop();
    await start({ again: s.home });
    await at('choose').press('Enter');
    await open('approval-waits');
    assert.doesNotMatch(await panel(), /nobody knows whether/, 'here it is known: it was taken back');
    assert.match(await panel(), new RegExp(`the others do not see it yet[\\s\\S]*${REASON}`));
    assert.equal(await stepNow(), 'analysis-ready');
    assert.deepEqual(project.answers().map((one) => one.answer), ['yes', 'yes'], 'the platform has not seen it');
    await drawn('a withdrawal that waits', 'approval-waits');
  });

  test('when the platform answers again it is written there by a press, and it stays that the yes was there', async () => {
    await connect(true);
    await open('approval-waits');
    await answer(1);
    await press('write-withdrawal');
    await at('approval-waits').waitFor({ state: 'detached' });
    const [asked] = await said();
    for (const words of ['Withdraw the approval of version 2 of the analysis of 70', '"answer":"withdrawn"', REASON]) assert.ok(asked.includes(words), words);
    assert.doesNotMatch(asked, /do not fit/);
    assert.deepEqual(project.answers().map((one) => one.answer), ['yes', 'yes', 'withdrawn']);
    assert.match(await panel(), /It was taken back\. The analysis is the same as before\./);
    assert.equal(await stepNow(), 'analysis-ready');
    assert.doesNotMatch(await readFile(path.join(s.home, 'git.txt'), 'utf8'), /none/, 'nothing tried to go anywhere else');
  });
});
