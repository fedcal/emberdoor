/**
 * Screen E-23 in the real app, hidden, against a stand-in `gh` where nothing is in the way of a merge. Nobody gives the
 * delivery record to the app yet, so nothing is merged (interface 1.3): the word of a platform alone never offers it, and
 * neither does the command. The merge itself, with its dialog and a commit that arrives during it, is proven in
 * test/unit/task-merge-page.test.mjs, with a record; it comes here too when a slice gives that fact.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { ON } from '../../src/parts/index.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { deliveryText } from '../named-there.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { answerAsPlatform } from './stand-in-gh.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
const REPO = 'acme/room-booking';
const HEAD = 'c'.repeat(40);
const MOVED = 'Move a booking';
const STATES = { 'to-do': 'Todo', 'ready-to-merge': 'Ready' };

const pull = (key) => ({
  number: 7, title: MOVED, state: 'open', draft: false, merged: false, merged_by: null, mergeable: true, mergeable_state: 'clean', updated_at: '2026-01-01T00:00:00Z',
  head: { ref: key, sha: HEAD, repo: { full_name: REPO } }, base: { ref: 'develop', sha: 'a'.repeat(40) },
});
const answered = (body) => ({ body, headers: { Date: new Date().toUTCString() } });

describe('the merge of a task', { skip }, () => {
  let s;
  let repo;
  const asked = (command, request) => s.script(`window.emberdoor.ask(${JSON.stringify(command)}, ${JSON.stringify({ project: repo.folder, ...request })})`);
  const sent = async () => (await readFile(path.join(s.home, 'gh-sent.txt'), 'utf8').catch(() => ''));

  before(async () => {
    repo = await repository();
    s = await launch({ claude: false });
    // The app has only the programs of its own folder, and the match of the states is read with git.
    await mkdir(path.join(s.home, 'bin'), { recursive: true });
    await symlink(path.join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), 'git'), path.join(s.home, 'bin', 'git'));
    const store = createStore({ dataStore: createJsonStore(s.data), project: { folder: () => repo.folder, need: () => repo.folder }, digest: createDigest() });
    await store.save([
      taskFrom({ sourceId: '1', place: REPO, title: MOVED, state: 'Ready' }),
      taskFrom({ sourceId: '2', place: REPO, title: 'Print a booking', state: 'Todo' }),
    ]);
    // The repository of the project, which the account is asked for, is read from the folder.
    await mkdir(path.join(repo.folder, PRODUCT.folder), { recursive: true });
    await writeFile(path.join(repo.folder, PRODUCT.folder, DELIVERY_NAME), deliveryText());
    const states = JSON.stringify({ stepStates: STATES });
    repo.git('update-ref', 'refs/remotes/origin/main', await repo.commit('main', { [`${PRODUCT.folder}/tracker.json`]: states, [`${PRODUCT.folder}/${DELIVERY_NAME}`]: deliveryText() }));
    const file = JSON.stringify({ branches: { development: 'develop', mergeInto: ['develop'] } });
    await answerAsPlatform(s, {
      answers: {
        user: answered({ id: 583231, login: 'octocat' }),
        [`repos/${REPO}`]: answered({ full_name: REPO, default_branch: 'main', archived: false, permissions: { push: true, triage: true }, owner: { login: 'acme', type: 'Organization' }, allow_merge_commit: true }),
        ...Object.fromEntries(['1', '2'].map((key) => [`repos/${REPO}/pulls?head=acme:${key}&state=all&sort=created&direction=desc&per_page=10`, answered([pull(key)])])),
        [`repos/${REPO}/pulls/7`]: answered(pull('1')),
        [`repos/${REPO}/contents/${PRODUCT.folder}/delivery.json`]: answered({ type: 'file', encoding: 'base64', content: Buffer.from(file).toString('base64') }),
        [`repos/${REPO}/commits/${HEAD}/check-runs?per_page=100`]: answered({ total_count: 1, check_runs: [{ status: 'completed', conclusion: 'success' }] }),
        [`repos/${REPO}/commits/${HEAD}/status?per_page=100`]: answered({ state: 'pending', total_count: 0, statuses: [] }),
        [`PUT repos/${REPO}/pulls/7/merge`]: answered({ merged: true }),
      },
    });
    await s.chooseFolder(repo.folder);
    await s.page.locator('#choose').click();
    await loadAxe(s);
  });
  after(async () => {
    await s?.close();
    await repo?.done();
  });

  const merges = async () => (await sent()).split('pulls/7/merge').length - 1;

  test('a card that somebody moved to "ready to merge" gives no button, and the page names the record that is missing', async () => {
    await goTo(s.page, 'tasks');
    await s.page.getByRole('link', { name: MOVED }).first().press('Enter');
    await s.page.locator('#merge-blocked').waitFor();
    assert.match(await s.page.locator('main').innerText(), /It cannot be merged from here now\.\s+To offer the next step, the app needs this first: .*the delivery record/);
    assert.equal(await s.page.locator('#merge').count(), 0);
    assert.deepEqual([(await runAxe(s)).wrong, await merges()], [[], 0]);
  });

  test('the commands merge neither that task nor one that nobody has begun', async () => {
    await s.answerDialogs(1);
    for (const [key, step] of [['1', 'task.why.platform-only'], ['2', 'task.why.planned']]) {
      const id = `github:${REPO}#${key}`;
      const read = await asked('taskMerge.read', { id });
      assert.deepEqual([read.ok, read.data.state, read.data.preview, read.data.notYet.why[0]], [true, 'read', null, step], JSON.stringify(read));
      const reply = await asked('taskMerge.merge', { id, head: read.data.head });
      assert.deepEqual([reply.data.outcome, await s.asked(), await merges()], ['stale', null, 0], JSON.stringify(reply));
    }
  });
});
