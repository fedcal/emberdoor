/** Before a phase that needs an approval, the platform is asked for the answers of that task: what a colleague took back is seen without a `git fetch`. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { rm, writeFile } from 'node:fs/promises';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { createApprovalFiles } from '../../src/computer/tasks/approval-files.mjs';
import { createApproved } from '../../src/services/engine/approved.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { answerText } from '../tasks/answers.mjs';
import { whole } from '../tasks/analysis-text.mjs';

const PATH = 'docs/tasks/70/analysis.md';
const FOLDER = 'docs/tasks/70/approvals';
const AUTHOR = { name: 'Marta Riva', email: 'marta@example.invalid' };
const TIP = 'refs/remotes/origin/analysis/70';
const [YES, WITHDRAWN, OTHER_YES, NO] = [answerText('yes', { n: 1 }), answerText('withdrawn', { n: 2 }), answerText('yes', { by: '583231', n: 3 }), answerText('no', { by: '583231', n: 4 })];
const NAMES = new Map([[YES, 'yes'], [WITHDRAWN, 'withdrawn'], [OTHER_YES, 'other yes'], [NO, 'no']]);

describe('the branches of a task on the platform', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));
  /** A clone that knows version and yes, and a colleague who sends more to the platform without this clone hearing of it. */
  async function open(given = {}) {
    const s = await repository(given);
    made.push(s);
    const inProject = (change) => Object.fromEntries(Object.entries(change).map(([name, text]) => [given.at ? `${given.at}/${name}` : name, text]));
    const first = await s.commit('analysis/70', inProject({ [PATH]: whole(), [`${FOLDER}/1.json`]: YES }));
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    const options = { protocols: 'file' };
    const [branch, files] = [createAnalysisBranch(s.given, options), createApprovalFiles(s.given, options)];
    const tell = async (name, change) => {
      const [before, tracked] = [s.git('rev-parse', `refs/heads/${name}`), s.git('for-each-ref', '--format=%(refname) %(objectname)', 'refs/remotes')];
      const commit = await s.commit(name, inProject(change));
      s.git('push', '-q', '-f', 'origin', `${commit}:refs/heads/${name}`);
      s.git('update-ref', `refs/heads/${name}`, before);
      for (const line of tracked.split('\n')) if (!line.includes('/HEAD ')) s.git('update-ref', ...line.split(' '));
      return commit;
    };
    const there = (...args) => s.git('--git-dir', s.remote, 'update-ref', ...args);
    const texts = async () => (await files.read(s.folder, '70')).there.map(({ name, text }) => [name, NAMES.get(text) ?? text]);
    return { ...s, first, branch, files, tell, there, texts, latest: () => branch.latest(s.folder, '70'), names: async () => (await texts()).map(([name]) => name) };
  }

  test('a withdrawal of a colleague is there afterwards, at once, and nothing else of the clone moved', async () => {
    const s = await open();
    assert.deepEqual(await s.names(), ['1.json']);
    const [state, local] = [await s.state(), s.git('rev-parse', 'refs/heads/analysis/70')];
    const commit = await s.tell('analysis/70', { [`${FOLDER}/2.json`]: WITHDRAWN });
    assert.deepEqual(await s.names(), ['1.json'], 'this clone does not know');
    assert.equal(await s.latest(), 'ok');
    assert.deepEqual([await s.names(), s.git('rev-parse', TIP)], [['1.json', '2.json'], commit]);
    assert.deepEqual([await s.state(), s.git('rev-parse', 'refs/heads/analysis/70')], [state, local]);
    assert.equal(await s.latest(), 'ok', 'and when nothing changed');
  });

  test('after the merge the answers of the main branch count, also when the branch is gone there', async () => {
    const s = await open();
    await s.tell('main', { [PATH]: whole(), [`${FOLDER}/1.json`]: YES, [`${FOLDER}/2.json`]: WITHDRAWN });
    s.git('--git-dir', s.remote, 'update-ref', '-d', 'refs/heads/analysis/70');
    assert.equal(await s.latest(), 'ok');
    assert.deepEqual([await s.names(), s.refs()], [['1.json', '2.json'], ['refs/heads/analysis/70']]);
  });

  describe('a withdrawal that this clone knows is never forgotten', () => {
    /** The yes was merged, and it was taken back on the branch of the analysis. `more` is what the main branch has beside the yes. */
    async function takenBack(more = {}, given) {
      const s = await open(given);
      await s.tell('main', { [PATH]: whole(), [`${FOLDER}/1.json`]: YES, ...more });
      const known = await s.tell('analysis/70', { [`${FOLDER}/2.json`]: WITHDRAWN });
      assert.deepEqual([await s.latest(), await s.names()], ['ok', ['1.json', '2.json']]);
      return { ...s, known };
    }
    const stays = async (s) => assert.deepEqual([await s.latest(), await s.names(), s.git('rev-parse', TIP)], ['gone', ['1.json', '2.json'], s.known]);

    for (const at of [undefined, 'orders app', 'attività']) {
      test(`when the branch that has it is deleted there, and the main one has only the yes: the project is ${at ? `in “${at}”` : 'the repository'}`, async () => {
        const s = await takenBack({}, { at });
        s.there('-d', 'refs/heads/analysis/70');
        await stays(s);
        await stays(s);
      });
    }

    test('when the branch is made again or moved back without it', async () => {
      const s = await takenBack();
      s.there('refs/heads/analysis/70', s.first);
      await stays(s);
    });

    test('when another answer has its number', async () => {
      const s = await takenBack({ [`${FOLDER}/2.json`]: OTHER_YES });
      s.there('-d', 'refs/heads/analysis/70');
      await stays(s);
    });

    test('when the same answers are there in another order, so that the yes would be the last one', async () => {
      const s = await takenBack();
      await s.tell('analysis/70', { [`${FOLDER}/1.json`]: WITHDRAWN, [`${FOLDER}/2.json`]: YES });
      await stays(s);
    });

    test('when it is there only under a name that is not a number', async () => {
      const s = await takenBack({ [`${FOLDER}/copy.json`]: WITHDRAWN });
      s.there('-d', 'refs/heads/analysis/70');
      await stays(s);
      assert.deepEqual([(await writeAgain(s)).count, await s.latest(), (await s.texts()).at(-1)], [1, 'ok', ['3.json', 'withdrawn']]);
    });

    test('when the main branch has it, and the branch was sent there again without it', async () => {
      const s = await open();
      await s.tell('main', { [PATH]: whole(), [`${FOLDER}/1.json`]: YES, [`${FOLDER}/2.json`]: WITHDRAWN });
      assert.equal(await s.latest(), 'gone', 'the branch is what is read, and it has only the yes');
      assert.deepEqual([(await writeAgain(s)).count, await s.latest(), await s.texts()], [1, 'ok', [['1.json', 'yes'], ['3.json', 'withdrawn']]], 'under a number that neither branch has');
    });

    /** What the person presses: one commit after what the platform has, sent there, and noted here. */
    const press = (s) => s.files.write(s.folder, { again: true, key: '70', message: 'Again', author: AUTHOR, at: '2026-12-31T10:00:00Z' });
    async function writeAgain(s) {
      const noted = s.git('rev-parse', TIP);
      const made = await press(s);
      if (!made.ok) return made;
      s.git('push', '-q', 'origin', `${made.commit}:refs/heads/analysis/70`);
      s.git('update-ref', TIP, noted);
      assert.equal(await s.branch.sent(s.folder, { key: '70', commit: made.commit, author: AUTHOR }), true);
      return made;
    }
    const onPlatform = (s) => s.git('--git-dir', s.remote, 'ls-tree', '-r', '--name-only', 'analysis/70', '--', 'docs/tasks/70').split('\n').map((name) => name.replace('docs/tasks/70/', ''));

    test('it is written there again, on a new branch after the main one, and then everybody knows it', async () => {
      const s = await takenBack();
      s.there('-d', 'refs/heads/analysis/70');
      assert.equal(await s.latest(), 'gone');
      const before = [await s.state(), s.git('rev-parse', 'refs/heads/analysis/70')];
      const made = await writeAgain(s);
      assert.deepEqual([made.ok, made.tip, made.count, made.isOther, s.git('rev-parse', `${made.commit}^`)], [true, null, 1, false, made.main]);
      assert.deepEqual([await s.state(), s.git('rev-parse', 'refs/heads/analysis/70')], before, 'nothing of this computer moved');
      assert.deepEqual([onPlatform(s), await s.latest(), await s.texts()], [['analysis.md', 'approvals/1.json', 'approvals/3.json'], 'ok', [['1.json', 'yes'], ['3.json', 'withdrawn']]]);
      assert.equal((await press(s)).detail, 'ok', 'and there is nothing left to write');
    });

    test('in a folder with an accent too', async () => {
      const s = await takenBack({}, { at: 'attività' });
      s.there('-d', 'refs/heads/analysis/70');
      assert.deepEqual([(await writeAgain(s)).count, await s.latest(), await s.texts()], [1, 'ok', [['1.json', 'yes'], ['3.json', 'withdrawn']]]);
    });

    test('when its number was taken it comes after all that is there', async () => {
      const s = await takenBack({ [`${FOLDER}/2.json`]: OTHER_YES });
      s.there('-d', 'refs/heads/analysis/70');
      assert.deepEqual([(await writeAgain(s)).count, await s.latest(), await s.texts()], [1, 'ok', [['1.json', 'yes'], ['2.json', 'other yes'], ['3.json', 'withdrawn']]]);
    });

    test('one that stands before its yes is written once more after it', async () => {
      const s = await takenBack();
      await s.tell('analysis/70', { [`${FOLDER}/1.json`]: WITHDRAWN, [`${FOLDER}/2.json`]: YES });
      assert.deepEqual([(await writeAgain(s)).count, await s.latest(), await s.texts()], [1, 'ok', [['1.json', 'withdrawn'], ['2.json', 'yes'], ['3.json', 'withdrawn']]]);
    });

    test('a yes that was lost with it is not written again: only what takes away goes there, in its order', async () => {
      const s = await takenBack();
      const known = await s.tell('analysis/70', { [`${FOLDER}/2.json`]: WITHDRAWN, [`${FOLDER}/3.json`]: OTHER_YES, [`${FOLDER}/4.json`]: NO });
      assert.deepEqual([await s.latest(), s.git('rev-parse', TIP)], ['ok', known]);
      s.there('-d', 'refs/heads/analysis/70');
      assert.deepEqual([(await writeAgain(s)).count, await s.latest(), await s.texts()], [2, 'ok', [['1.json', 'yes'], ['5.json', 'withdrawn'], ['6.json', 'no']]]);
    });

    test('one that cannot be read may be a withdrawal, so it is missed, and nothing is written in its place', async () => {
      for (const text of ['a'.repeat(70_000), 'not in its form']) {
        const s = await takenBack();
        const known = await s.tell('analysis/70', { [`${FOLDER}/2.json`]: WITHDRAWN, [`${FOLDER}/3.json`]: text });
        assert.deepEqual([await s.latest(), s.git('rev-parse', TIP)], ['ok', known]);
        s.there('-d', 'refs/heads/analysis/70');
        const { ok, detail } = await writeAgain(s);
        assert.deepEqual([ok, detail, await s.latest()], [false, 'not-read', 'gone']);
      }
    });

    test('a branch that was made again without it goes on from where it is', async () => {
      const s = await takenBack();
      s.there('refs/heads/analysis/70', s.first);
      const made = await writeAgain(s);
      assert.deepEqual([made.tip, s.git('rev-parse', `${made.commit}^`), await s.latest()], [s.first, s.first, 'ok']);
    });

    test('another text of the analysis there is told, and stays', async () => {
      const s = await open();
      await s.tell('main', { [PATH]: whole({ risks: 'Of the main one.' }), [`${FOLDER}/1.json`]: YES });
      await s.tell('analysis/70', { [`${FOLDER}/2.json`]: WITHDRAWN });
      assert.equal(await s.latest(), 'ok');
      s.there('-d', 'refs/heads/analysis/70');
      const made = await writeAgain(s);
      s.git('update-ref', '-d', 'refs/heads/analysis/70');
      assert.deepEqual([made.isOther, made.count, (await createAnalysisBranch(s.given).read(s.folder, '70')).text], [true, 1, whole({ risks: 'Of the main one.' })]);
    });

    test('and once the main branch has it too, the branch can go', async () => {
      const s = await takenBack({ [`${FOLDER}/2.json`]: WITHDRAWN });
      s.there('-d', 'refs/heads/analysis/70');
      assert.deepEqual([await s.latest(), await s.names(), s.refs()], ['ok', ['1.json', '2.json'], ['refs/heads/analysis/70']]);
    });
  });

  describe('a yes that the platform lost is not missed', () => {
    test('the branch went, the main one has the analysis without it, and a new yes is asked for', async () => {
      const s = await open();
      await s.tell('main', { [PATH]: whole() });
      s.there('-d', 'refs/heads/analysis/70');
      assert.deepEqual([await s.latest(), await s.names(), s.refs()], ['ok', [], ['refs/heads/analysis/70']]);
    });

    test('this computer did not see that a later yes was taken back: its own old yes never goes there', async () => {
      const s = await open();
      await s.tell('analysis/70', { [`${FOLDER}/1.json`]: OTHER_YES, [`${FOLDER}/2.json`]: answerText('withdrawn', { by: '583231', n: 5 }) });
      const made = await s.files.write(s.folder, { again: true, key: '70', message: 'Again', author: AUTHOR, at: '2026-12-31T10:00:00Z' });
      assert.deepEqual([made.ok, made.detail, (await s.texts()).length], [false, 'ok', 2]);
    });
  });

  describe('when the platform has no analysis any more', () => {
    const again = (s) => s.files.write(s.folder, { again: true, key: '70', message: 'Again', author: AUTHOR, at: '2026-12-31T10:00:00Z' });

    test('nothing is forgotten here, and the app sends back neither the branch nor its yes', async () => {
      const s = await open();
      s.there('-d', 'refs/heads/analysis/70');
      assert.deepEqual([await s.latest(), s.git('rev-parse', TIP)], ['analysis-gone', s.first]);
      const { ok, detail } = await again(s);
      assert.deepEqual([ok, detail], [false, 'analysis-gone']);
    });

    test('the main branch was cleaned of it, and no branch was ever here: the old main one is not offered', async () => {
      const s = await open();
      s.git('update-ref', '-d', TIP);
      s.there('-d', 'refs/heads/analysis/70');
      await s.tell('main', { [PATH]: whole(), [`${FOLDER}/1.json`]: YES, [`${FOLDER}/2.json`]: WITHDRAWN });
      assert.deepEqual([await s.latest(), await s.names()], ['ok', ['1.json', '2.json']]);
      await s.tell('main', { 'README.md': 'cleaned\n' });
      assert.deepEqual([await s.latest(), await s.names(), (await again(s)).detail], ['analysis-gone', ['1.json', '2.json'], 'analysis-gone']);
    });
  });

  test('answers that were on the main branch are not forgotten when it is written anew', async () => {
    const s = await open();
    const before = s.git('rev-parse', 'refs/heads/main');
    await s.tell('main', { [PATH]: whole(), [`${FOLDER}/1.json`]: YES, [`${FOLDER}/2.json`]: WITHDRAWN });
    s.git('--git-dir', s.remote, 'update-ref', '-d', 'refs/heads/analysis/70');
    assert.equal(await s.latest(), 'ok');
    s.git('--git-dir', s.remote, 'update-ref', 'refs/heads/main', before);
    assert.deepEqual([await s.latest(), await s.names()], ['analysis-gone', ['1.json', '2.json']]);
  });

  test('without an answer of the platform nothing is known, and nothing moves', async () => {
    const s = await open();
    await s.tell('analysis/70', { [`${FOLDER}/2.json`]: WITHDRAWN });
    assert.equal(await createAnalysisBranch(s.given).latest(s.folder, '70'), 'not-fetched', 'an address that is a folder is not asked');
    await rm(s.remote, { recursive: true });
    assert.deepEqual([await s.latest(), s.git('rev-parse', TIP)], ['not-fetched', s.first]);
    assert.equal(await s.branch.latest(s.home, '70'), 'no-repository');
  });

  test('a clone without its past can ask too', async () => {
    const s = await open();
    await s.tell('analysis/70', { [`${FOLDER}/2.json`]: WITHDRAWN });
    await writeFile(`${s.top}/.git/shallow`, `${s.first}\n`);
    assert.deepEqual([await s.latest(), await s.names()], ['ok', ['1.json', '2.json']]);
  });
});

test('a phase asks first, and starts nothing when the platform does not answer', async () => {
  const asked = [];
  const holds = (state) => createApproved(async () => { asked.push('facts'); return null; }, async () => ({}), async (id) => { asked.push(id); return state; })({ taskId: 't', folder: '/w', approval: 'x' });
  assert.deepEqual([await holds('ok'), asked], [false, ['t', 'facts']], 'the answers are read after it');
  asked.length = 0;
  assert.deepEqual([await holds('not-fetched'), await holds('gone'), await holds('analysis-gone'), asked], ['platform-not-read', false, false, ['t', 't', 't']]);
});
