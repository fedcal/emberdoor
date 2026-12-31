/** Before a phase that needs an approval, the platform is asked for the answers of that task: what a colleague took back is seen without a `git fetch`. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { rm, writeFile } from 'node:fs/promises';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { createApprovalFiles } from '../../src/computer/tasks/approval-files.mjs';
import { createApproved } from '../../src/services/engine/approved.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';

const PATH = 'docs/tasks/70/analysis.md';
const FOLDER = 'docs/tasks/70/approvals';
const AUTHOR = { name: 'Marta Riva', email: 'marta@example.invalid' };
const TIP = 'refs/remotes/origin/analysis/70';

describe('the branches of a task on the platform', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));
  /** A clone that knows version and yes, and a colleague who sends more to the platform without this clone hearing of it. */
  async function open(given) {
    const s = await repository(given);
    made.push(s);
    const first = await s.commit('analysis/70', { [PATH]: whole(), [`${FOLDER}/1.json`]: 'yes' });
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    const options = { protocols: 'file' };
    const [branch, files] = [createAnalysisBranch(s.given, options), createApprovalFiles(s.given, options)];
    const tell = async (name, change) => {
      const [before, tracked] = [s.git('rev-parse', `refs/heads/${name}`), s.git('for-each-ref', '--format=%(refname) %(objectname)', 'refs/remotes')];
      const commit = await s.commit(name, change);
      s.git('push', '-q', 'origin', `${commit}:refs/heads/${name}`);
      s.git('update-ref', `refs/heads/${name}`, before);
      for (const line of tracked.split('\n')) if (!line.includes('/HEAD ')) s.git('update-ref', ...line.split(' '));
      return commit;
    };
    return { ...s, first, branch, files, tell, latest: () => branch.latest(s.folder, '70'), names: async () => (await files.read(s.folder, '70')).there.map(({ name }) => name) };
  }

  test('a withdrawal of a colleague is there afterwards, at once, and nothing else of the clone moved', async () => {
    const s = await open();
    assert.deepEqual(await s.names(), ['1.json']);
    const [state, local] = [await s.state(), s.git('rev-parse', 'refs/heads/analysis/70')];
    const commit = await s.tell('analysis/70', { [`${FOLDER}/2.json`]: 'withdrawn' });
    assert.deepEqual(await s.names(), ['1.json'], 'this clone does not know');
    assert.equal(await s.latest(), 'ok');
    assert.deepEqual([await s.names(), s.git('rev-parse', TIP)], [['1.json', '2.json'], commit]);
    assert.deepEqual([await s.state(), s.git('rev-parse', 'refs/heads/analysis/70')], [state, local]);
    assert.equal(await s.latest(), 'ok', 'and when nothing changed');
  });

  test('after the merge the answers of the main branch count, also when the branch is gone there', async () => {
    const s = await open();
    await s.tell('main', { [PATH]: whole(), [`${FOLDER}/1.json`]: 'yes', [`${FOLDER}/2.json`]: 'withdrawn' });
    s.git('--git-dir', s.remote, 'update-ref', '-d', 'refs/heads/analysis/70');
    assert.equal(await s.latest(), 'ok');
    assert.deepEqual([await s.names(), s.refs()], [['1.json', '2.json'], ['refs/heads/analysis/70']]);
  });

  test('a branch that is gone there with its answers is no approval, and is not forgotten here', async () => {
    const s = await open();
    s.git('--git-dir', s.remote, 'update-ref', '-d', 'refs/heads/analysis/70');
    assert.deepEqual([await s.latest(), s.git('rev-parse', TIP)], ['gone', s.first]);
  });

  describe('a withdrawal that this clone knows is never forgotten', () => {
    /** The yes was merged, and it was taken back on the branch of the analysis. `more` is what the main branch has beside the yes. */
    async function takenBack(more = {}) {
      const s = await open();
      await s.tell('main', { [PATH]: whole(), [`${FOLDER}/1.json`]: 'yes', ...more });
      const known = await s.tell('analysis/70', { [`${FOLDER}/2.json`]: 'withdrawn' });
      assert.deepEqual([await s.latest(), await s.names()], ['ok', ['1.json', '2.json']]);
      return { ...s, known, there: (...args) => s.git('--git-dir', s.remote, 'update-ref', ...args) };
    }
    const stays = async (s) => assert.deepEqual([await s.latest(), await s.names(), s.git('rev-parse', TIP)], ['gone', ['1.json', '2.json'], s.known]);

    test('when the branch that has it is deleted there, and the main one has only the yes', async () => {
      const s = await takenBack();
      s.there('-d', 'refs/heads/analysis/70');
      await stays(s);
      await stays(s);
    });

    test('when the branch is made again or moved back without it', async () => {
      const s = await takenBack();
      s.there('refs/heads/analysis/70', s.first);
      await stays(s);
    });

    test('when another answer has its number', async () => {
      const s = await takenBack({ [`${FOLDER}/2.json`]: 'another yes' });
      s.there('-d', 'refs/heads/analysis/70');
      await stays(s);
    });

    /** What the person presses: one commit after what the platform has, sent there, and noted here. */
    async function writeAgain(s) {
      const made = await s.files.write(s.folder, { again: true, key: '70', message: 'Again', author: AUTHOR, at: '2026-12-31T10:00:00Z' });
      if (!made.ok) return made;
      s.git('push', '-q', 'origin', `${made.commit}:refs/heads/analysis/70`);
      s.git('update-ref', TIP, s.known);
      assert.equal(await s.branch.sent(s.folder, { key: '70', commit: made.commit, author: AUTHOR }), true);
      return made;
    }
    const onPlatform = (s) => s.git('--git-dir', s.remote, 'ls-tree', '-r', '--name-only', 'analysis/70', '--', 'docs/tasks/70').split('\n').map((name) => name.replace('docs/tasks/70/', ''));
    const textsOf = async (s) => (await s.files.read(s.folder, '70')).there.map(({ name, text }) => [name, text]);

    test('it is written there again, on a new branch after the main one, and then everybody knows it', async () => {
      const s = await takenBack();
      s.there('-d', 'refs/heads/analysis/70');
      assert.equal(await s.latest(), 'gone');
      const before = [await s.state(), s.git('rev-parse', 'refs/heads/analysis/70')];
      const made = await writeAgain(s);
      assert.deepEqual([made.ok, made.tip, made.isWhole, made.count, made.isOther, s.git('rev-parse', `${made.commit}^`)], [true, null, false, 1, false, made.main]);
      assert.deepEqual([await s.state(), s.git('rev-parse', 'refs/heads/analysis/70')], before, 'nothing of this computer moved');
      assert.deepEqual([onPlatform(s), await s.latest(), await textsOf(s)], [['analysis.md', 'approvals/1.json', 'approvals/2.json'], 'ok', [['1.json', 'yes'], ['2.json', 'withdrawn']]]);
      assert.equal((await s.files.write(s.folder, { again: true, key: '70', message: 'Again', author: AUTHOR, at: '2026-12-31T10:00:00Z' })).detail, 'ok', 'and there is nothing left to write');
    });

    test('when its number was taken it comes after all that is there, and after the yes that it takes back', async () => {
      const s = await takenBack({ [`${FOLDER}/2.json`]: 'another yes' });
      s.there('-d', 'refs/heads/analysis/70');
      assert.deepEqual([(await writeAgain(s)).count, await s.latest(), await textsOf(s)], [1, 'ok', [['1.json', 'yes'], ['2.json', 'another yes'], ['3.json', 'withdrawn']]]);
    });

    test('a yes and its withdrawal keep their order when only the number of the yes was taken, and another computer that knew them agrees', async () => {
      const s = await takenBack({ [`${FOLDER}/2.json`]: 'another yes' });
      s.git('update-ref', 'refs/heads/analysis/70', s.first);
      const known = await s.commit('analysis/70', { [`${FOLDER}/2.json`]: 'second yes', [`${FOLDER}/3.json`]: 'second withdrawn' });
      s.git('update-ref', TIP, known);
      s.there('-d', 'refs/heads/analysis/70');
      await writeAgain({ ...s, known });
      s.git('update-ref', '-d', 'refs/heads/analysis/70');
      assert.deepEqual((await textsOf(s)).map(([, text]) => text), ['yes', 'another yes', 'second yes', 'second withdrawn']);
      s.git('update-ref', TIP, known);
      assert.deepEqual([await s.latest(), (await textsOf(s)).length], ['ok', 4]);
    });

    test('one that cannot be read may be a withdrawal, so nothing is written in its place', async () => {
      const s = await takenBack();
      s.git('update-ref', 'refs/heads/analysis/70', s.known);
      const known = await s.commit('analysis/70', { [`${FOLDER}/3.json`]: 'a'.repeat(70_000) });
      s.git('update-ref', TIP, known);
      s.there('-d', 'refs/heads/analysis/70');
      const { ok, detail } = await writeAgain({ ...s, known });
      assert.deepEqual([ok, detail, await s.latest()], [false, 'not-read', 'gone']);
    });

    test('a branch that was made again without it goes on from where it is', async () => {
      const s = await takenBack();
      s.there('refs/heads/analysis/70', s.first);
      const made = await writeAgain(s);
      assert.deepEqual([made.tip, s.git('rev-parse', `${made.commit}^`), await s.latest()], [s.first, s.first, 'ok']);
    });

    test('a version that only this computer still knows is told, and does not go with the answers', async () => {
      const s = await open();
      await s.tell('main', { [PATH]: whole({ risks: 'Of the main one.' }), [`${FOLDER}/1.json`]: 'yes' });
      s.git('update-ref', 'refs/heads/analysis/70', s.first);
      const known = await s.tell('analysis/70', { [`${FOLDER}/2.json`]: 'yes to another' });
      s.git('update-ref', '-d', 'refs/heads/analysis/70');
      await s.latest();
      s.git('--git-dir', s.remote, 'update-ref', '-d', 'refs/heads/analysis/70');
      const made = await writeAgain({ ...s, known });
      assert.deepEqual([made.isOther, made.count, (await createAnalysisBranch(s.given).read(s.folder, '70')).text], [true, 1, whole({ risks: 'Of the main one.' })]);
    });

    test('when the platform has no analysis left the branch comes back as it was', async () => {
      const s = await open();
      s.git('--git-dir', s.remote, 'update-ref', '-d', 'refs/heads/analysis/70');
      const made = await s.files.write(s.folder, { again: true, key: '70', message: 'Again', author: AUTHOR, at: '2026-12-31T10:00:00Z' });
      assert.deepEqual([made.ok, made.isWhole, made.commit], [true, true, s.first]);
    });

    test('and once the main branch has it too, the branch can go', async () => {
      const s = await takenBack({ [`${FOLDER}/2.json`]: 'withdrawn' });
      s.there('-d', 'refs/heads/analysis/70');
      assert.deepEqual([await s.latest(), await s.names(), s.refs()], ['ok', ['1.json', '2.json'], ['refs/heads/analysis/70']]);
    });
  });

  test('answers that were on the main branch are not forgotten when it is written anew', async () => {
    const s = await open();
    const before = s.git('rev-parse', 'refs/heads/main');
    await s.tell('main', { [PATH]: whole(), [`${FOLDER}/1.json`]: 'yes', [`${FOLDER}/2.json`]: 'withdrawn' });
    s.git('--git-dir', s.remote, 'update-ref', '-d', 'refs/heads/analysis/70');
    assert.equal(await s.latest(), 'ok');
    s.git('--git-dir', s.remote, 'update-ref', 'refs/heads/main', before);
    assert.deepEqual([await s.latest(), await s.names()], ['gone', ['1.json', '2.json']]);
  });

  test('without an answer of the platform nothing is known, and nothing moves', async () => {
    const s = await open();
    await s.tell('analysis/70', { [`${FOLDER}/2.json`]: 'withdrawn' });
    assert.equal(await createAnalysisBranch(s.given).latest(s.folder, '70'), 'not-fetched', 'an address that is a folder is not asked');
    await rm(s.remote, { recursive: true });
    assert.deepEqual([await s.latest(), s.git('rev-parse', TIP)], ['not-fetched', s.first]);
    assert.equal(await s.branch.latest(s.home, '70'), 'no-repository');
  });

  test('a clone without its past can ask too', async () => {
    const s = await open();
    await s.tell('analysis/70', { [`${FOLDER}/2.json`]: 'withdrawn' });
    await writeFile(`${s.top}/.git/shallow`, `${s.first}\n`);
    assert.deepEqual([await s.latest(), await s.names()], ['ok', ['1.json', '2.json']]);
  });
});

test('a phase asks first, and starts nothing when the platform does not answer', async () => {
  const asked = [];
  const holds = (state) => createApproved(async () => { asked.push('facts'); return null; }, async () => ({}), async (id) => { asked.push(id); return state; })({ taskId: 't', folder: '/w', approval: 'x' });
  assert.deepEqual([await holds('ok'), asked], [false, ['t', 'facts']], 'the answers are read after it');
  asked.length = 0;
  assert.deepEqual([await holds('not-fetched'), await holds('gone'), asked], ['platform-not-read', false, ['t', 't']]);
});
