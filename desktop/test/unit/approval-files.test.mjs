/** The files of the answers to an analysis, on its branch: which there are, how one is added, and what is taken away again. On a real repository. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { createApprovalFiles } from '../../src/computer/tasks/approval-files.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';

const PATH = 'docs/tasks/70/analysis.md';
const FOLDER = 'docs/tasks/70/approvals';
const AUTHOR = { name: 'Marta Riva', email: 'marta@example.invalid' };
const AT = '2026-12-25T10:00:00Z';

describe('the files of the answers', () => {
  let repo;
  let files;
  let branch;
  const one = (seen, text = '{}\n') => ({ key: '70', seen, make: (number) => text.replace('N', String(number)), message: 'Answer', author: AUTHOR, at: AT });
  before(async () => { repo = await repository(); });
  after(() => repo.done());
  const fresh = () => { files = createApprovalFiles(repo.given); branch = createAnalysisBranch(repo.given); };

  test('there is none without a branch, and in a folder that is no repository', async () => {
    fresh();
    assert.deepEqual(await files.read(repo.folder, '70'), { state: 'ok', there: [], here: [] });
    assert.deepEqual(await files.read(repo.home, '70'), { state: 'ok', there: [], here: [] });
  });

  test('10 comes after 9, a name without a number comes first, and what is no plain file has no text', async () => {
    await repo.commit('analysis/70', { [PATH]: whole(), [`${FOLDER}/9.json`]: 'nine', [`${FOLDER}/10.json`]: 'ten', [`${FOLDER}/2.json`]: 'two', [`${FOLDER}/notes.txt`]: 'x', [`${FOLDER}/01.json`]: 'y', [`${FOLDER}/11.json/deep`]: 'z', [`${FOLDER}/3.json`]: 'a'.repeat(70_000) });
    fresh();
    const { here, there } = await files.read(repo.folder, '70');
    assert.deepEqual(here.map(({ number, name, text }) => [number, name, text]), [[null, '01.json', 'y'], [null, 'notes.txt', 'x'], [2, '2.json', 'two'], [3, '3.json', null], [9, '9.json', 'nine'], [10, '10.json', 'ten'], [11, '11.json', null]]);
    assert.deepEqual(there, []);
  });

  test('a new one takes the next number, is one commit, and changes neither the version nor what is open here', async () => {
    fresh();
    const [state, { commit }] = [await repo.state(), await branch.read(repo.folder, '70')];
    const made = await files.write(repo.folder, one(commit, 'number N\n'));
    assert.deepEqual([made.ok, made.number], [true, 12], 'the place of a folder is taken');
    assert.equal(repo.git('show', `analysis/70:${FOLDER}/12.json`), 'number 12');
    assert.deepEqual(await repo.state(), state);
    fresh();
    assert.deepEqual([(await branch.read(repo.folder, '70')).versions.length, (await branch.read(repo.folder, '70')).commit], [1, commit]);
    const other = await files.write(repo.folder, one('f'.repeat(40)));
    assert.deepEqual([other.ok, other.detail], [false, 'other-version'], 'only beside the version that was read');
    assert.equal(await made.undo(), true);
    assert.deepEqual([repo.git('rev-parse', 'analysis/70'), await made.undo()], [commit, false]);
  });

  test('an answer that never arrived is taken away also after a restart, and nothing else ever is', async () => {
    const other = await repository();
    try {
      const version = await other.commit('analysis/70', { [PATH]: whole() });
      const answers = () => createApprovalFiles(other.given);
      const take = (commit) => answers().write(other.folder, { key: '70', takeAway: commit });
      assert.equal(await take(version), false, 'a version of the analysis stays');
      other.git('push', '-q', 'origin', 'analysis/70');
      other.git('fetch', '-q');
      const made = await answers().write(other.folder, one(version));
      assert.deepEqual([await take(version), await take(made.commit), other.git('rev-parse', 'analysis/70')], [false, true, version]);
      const sent = await answers().write(other.folder, one(version));
      other.git('push', '-q', 'origin', 'analysis/70');
      other.git('fetch', '-q');
      assert.deepEqual([await take(sent.commit), other.git('rev-parse', 'analysis/70')], [false, sent.commit], 'one that the others have stays');
    } finally { await other.done(); }
  });

  test('what the platform has is told from what is only here, and a branch that was not here goes away again', async () => {
    repo.git('push', '-q', 'origin', 'analysis/70');
    repo.git('fetch', '-q');
    repo.git('update-ref', '-d', 'refs/heads/analysis/70');
    fresh();
    const { commit } = await branch.read(repo.folder, '70');
    const made = await files.write(repo.folder, one(commit));
    fresh();
    const { here, there } = await files.read(repo.folder, '70');
    assert.deepEqual([here.length, there.length, here.at(-1).number], [there.length + 1, 7, 12]);
    await made.undo();
    assert.deepEqual(repo.refs(), ['refs/remotes/origin/analysis/70']);
  });

  // The app has one adapter for the analysis and one for the answers. Both clocks stand still, so no look grows old by itself.
  test('a look taken while an answer is on its way is not kept: once it is noted as sent, both adapters say so', async () => {
    const other = await repository();
    try {
      const version = await other.commit('analysis/70', { [PATH]: whole() });
      other.git('push', '-q', 'origin', 'analysis/70');
      other.git('fetch', '-q');
      const still = { now: () => 0 };
      const [answers, analysis] = [createApprovalFiles(other.given, still), createAnalysisBranch(other.given, still)];
      assert.equal((await analysis.read(other.folder, '70')).here, version);
      const made = await answers.write(other.folder, one(version, 'yes'));
      assert.equal((await analysis.read(other.folder, '70')).here, made.commit, 'the adapter of the analysis sees the commit of the answer');
      // The page reads again while the answer is being sent.
      assert.deepEqual((await answers.read(other.folder, '70')).there, []);
      other.git('--git-dir', other.remote, 'fetch', '-q', other.top, 'analysis/70:analysis/70');
      assert.equal(await analysis.sent(other.folder, { key: '70', commit: made.commit, author: AUTHOR }), true);
      assert.deepEqual((await answers.read(other.folder, '70')).there.map(({ text }) => text), ['yes']);
    } finally { await other.done(); }
  });

  test('after the merge they are read on the main branch, and a withdrawal still finds its place: a new branch that starts there', async () => {
    const other = await repository();
    try {
      await other.commit('main', { [PATH]: whole(), [`${FOLDER}/1.json`]: 'one' });
      other.git('push', '-q', 'origin', 'main');
      other.git('fetch', '-q');
      assert.deepEqual((await createApprovalFiles(other.given).read(other.folder, '70')).there, [{ number: 1, name: '1.json', text: 'one' }]);
      const { commit, isMerged, unsent, there, start } = await createAnalysisBranch(other.given).read(other.folder, '70');
      const answers = createApprovalFiles(other.given);
      const made = await answers.write(other.folder, one(commit, 'two'));
      assert.deepEqual([isMerged, unsent, there, made.ok, made.number, other.git('rev-parse', `${made.commit}^`)], [true, [], null, true, 2, start]);
      other.git('push', '-q', 'origin', 'analysis/70');
      other.git('fetch', '-q');
      const after = await createApprovalFiles(other.given).read(other.folder, '70');
      assert.deepEqual(after.there.map(({ text }) => text), ['one', 'two']);
    } finally { await other.done(); }
  });
});
