/**
 * Screen E-23 in the real app, hidden: a merge through the one path for writing, with the dialog of the system, against a
 * stand-in `gh`. A commit that arrives while the dialog is there stops it, and nothing is sent.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { ON } from '../../src/parts/index.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { launch } from './launch.mjs';
import { answerAsPlatform } from './stand-in-gh.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
const REPO = 'acme/room-booking';
const HEAD = 'c'.repeat(40);
const NEW_HEAD = 'd'.repeat(40);

const pull = (more = {}) => ({
  number: 7, title: 'Move a booking', state: 'open', draft: false, merged: false, merged_by: null, mergeable: true, mergeable_state: 'clean', updated_at: '2026-01-01T00:00:00Z',
  head: { ref: '1', sha: HEAD, repo: { full_name: REPO } }, base: { ref: 'develop', sha: 'a'.repeat(40) }, ...more,
});
const answered = (body) => ({ body, headers: { Date: new Date().toUTCString() } });

describe('the merge of a task', { skip }, () => {
  let s;
  let repo;
  const asked = (command, request) => s.script(`window.emberdoor.ask(${JSON.stringify(command)}, ${JSON.stringify({ project: repo.folder, id: `github:${REPO}#1`, ...request })})`);
  const sent = async () => (await readFile(path.join(s.home, 'gh-sent.txt'), 'utf8').catch(() => ''));

  before(async () => {
    repo = await repository();
    s = await launch({ claude: false });
    const store = createStore({ dataStore: createJsonStore(s.data), project: { folder: () => repo.folder, need: () => repo.folder }, digest: createDigest() });
    await store.save([taskFrom({ sourceId: '1', place: REPO, title: 'Move a booking', state: 'open' })]);
    const file = JSON.stringify({ branches: { development: 'develop', mergeInto: ['develop'] } });
    const merged = pull({ state: 'closed', merged: true, merged_by: { id: 583231 } });
    // One answer for each reading, in the order of the two merges that are asked below; the last one stays.
    const readings = [pull(), pull(), pull({ head: { ref: '1', sha: NEW_HEAD, repo: { full_name: REPO } } }), pull(), pull(), pull(), pull(), merged];
    await answerAsPlatform(s, {
      answers: {
        user: answered({ id: 583231, login: 'octocat' }),
        [`repos/${REPO}`]: answered({ full_name: REPO, default_branch: 'main', archived: false, permissions: { push: true }, allow_merge_commit: true }),
        [`repos/${REPO}/pulls?head=acme:1&state=all&sort=created&direction=desc&per_page=10`]: answered([pull()]),
        [`repos/${REPO}/pulls/7`]: readings.map(answered),
        [`repos/${REPO}/contents/${PRODUCT.folder}/delivery.json`]: answered({ type: 'file', encoding: 'base64', content: Buffer.from(file).toString('base64') }),
        [`repos/${REPO}/commits/${HEAD}/check-runs?per_page=100`]: answered({ total_count: 1, check_runs: [{ status: 'completed', conclusion: 'success' }] }),
        [`repos/${REPO}/commits/${HEAD}/status?per_page=100`]: answered({ state: 'pending', total_count: 0, statuses: [] }),
        [`PUT repos/${REPO}/pulls/7/merge`]: answered({ merged: true }),
      },
    });
    await s.chooseFolder(repo.folder);
    await s.page.locator('#choose').click();
    await s.answerDialogs(1);
  });
  after(async () => {
    await s?.close();
    await repo?.done();
  });

  /** The panel is in a step that needs a record that nobody gives yet: the commands are asked as the page asks them. */
  test('a commit that arrives while the dialog is there stops the merge', async () => {
    const read = await asked('taskMerge.read');
    assert.deepEqual([read.ok, read.data.state, read.data.blocker], [true, 'read', null], JSON.stringify(read));
    const reply = await asked('taskMerge.merge', { head: read.data.head });
    assert.deepEqual([reply.data.outcome, reply.data.detail], ['refused', 'moved-head'], JSON.stringify(reply));
    assert.ok(!(await sent()).includes('/merge'));
  });

  test('after the yes the commit that was shown is sent once, and read back', async () => {
    const read = await asked('taskMerge.read');
    const reply = await asked('taskMerge.merge', { head: read.data.head });
    assert.equal(reply.data.outcome, 'done', JSON.stringify(reply));
    const all = await sent();
    assert.equal(all.split('pulls/7/merge').length, 2);
    assert.ok(all.includes(HEAD));
  });
});
