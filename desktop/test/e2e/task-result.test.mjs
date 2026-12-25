/**
 * Screen E-21 in the real app, hidden: the conditions of an analysis, read from the branches of a repository that the test
 * makes in a temporary folder, and the checks of a stand-in `gh`.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, symlink } from 'node:fs/promises';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { ON } from '../../src/parts/index.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { deliveryText } from '../named-there.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { answerAsPlatform } from './stand-in-gh.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
const REPO = 'acme/room-booking';
const TITLE = 'Move a booking';
const DOCUMENT = whole();
const code = (name) => ({ of: 'code', kind: 'test', file: 'test/move.test.mjs', name, command: 'node --test' });
const PROOFS = {
  schema: 'task-proofs.v1',
  producedBy: 'develop-task',
  task: '1',
  analysis: { version: 1, document: createDigest().sha256(DOCUMENT) },
  conditions: [
    { id: 'C1', proofs: [code('moves it'), { ...code('moves it from a message'), of: 'product' }] },
    { id: 'C2', proofs: [code('frees the old time'), { of: 'product', kind: 'none', reason: 'Two people at once cannot be tried by hand' }] },
  ],
};
const TESTS = "test('moves it'); test('moves it from a message'); test('frees the old time');\n";

describe('the result of a task', { skip }, () => {
  let s;
  let repo;

  before(async () => {
    repo = await repository();
    const state = {
      [`${PRODUCT.folder}/${DELIVERY_NAME}`]: deliveryText(),
      [`${PRODUCT.folder}/tracker.json`]: JSON.stringify({ stepStates: { 'in-development': 'open' } }),
    };
    await repo.commit('main', state);
    repo.git('push', '-q', 'origin', 'main');
    await repo.commit('analysis/1', { 'docs/tasks/1/analysis.md': DOCUMENT });
    const head = await repo.commit('1', { 'docs/tasks/1/proofs.json': JSON.stringify(PROOFS), 'test/move.test.mjs': TESTS });

    s = await launch({ claude: false });
    // The app has a PATH of its own here, and reads the branches with git.
    await mkdir(path.join(s.home, 'bin'), { recursive: true });
    await symlink(path.join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), 'git'), path.join(s.home, 'bin', 'git'));
    const store = createStore({ dataStore: createJsonStore(s.data), project: { folder: () => repo.folder, need: () => repo.folder }, digest: createDigest() });
    await store.save([taskFrom({ sourceId: '1', place: REPO, title: TITLE, state: 'open' })]);
    await answerAsPlatform(s, {
      answers: {
        [`repos/${REPO}/commits/${head}/check-runs?per_page=100`]: { body: { total_count: 1, check_runs: [{ status: 'completed', conclusion: 'success' }] } },
        [`repos/${REPO}/commits/${head}/status?per_page=100`]: { body: { state: 'pending', total_count: 0, statuses: [] } },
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

  /**
   * The panel is offered only after an approval, which needs a main branch fetched over https or ssh: this repository has
   * neither. So the command is asked as the page asks it, and the drawing is tested with the pieces (unit/result-page).
   */
  test('the computer reads the branch and its checks: a test that is there with green checks is not proven', async () => {
    const reply = await s.script(`window.emberdoor.ask('result.read', ${JSON.stringify({ project: repo.folder, id: `github:${REPO}#1` })})`);
    assert.equal(reply.ok, true, JSON.stringify(reply));
    const { state, proofs, checks, commit, conditions, files } = reply.data;
    assert.deepEqual([state, proofs, checks, files, commit.length], ['read', 'read', 'green', 'no-list', 7]);
    assert.deepEqual(conditions.map(({ id, outcome }) => [id, outcome]), [['C1', 'there'], ['C2', 'not-proven']]);
  });
});
