/** The files of the answers to an analysis, on a real repository with its platform beside it, and which of them count. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { createApprovalFiles } from '../../src/computer/tasks/approval-files.mjs';
import { HOOKS_OFF, QUIET } from '../../src/computer/tasks/git-own.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { approvalsWorld } from '../tasks/approvals.mjs';

const PATH = 'docs/tasks/70/analysis.md';
const FOLDER = 'docs/tasks/70/approvals';
const AUTHOR = { name: 'Marta Riva', email: 'marta@example.invalid' };
const AT = '2026-12-25T10:00:00Z';

describe('the files of the answers', () => {
  let repo;
  let files;
  let branch;
  /** On the branch of this computer, as for a task that is only here. */
  const one = (seen, text = '{}\n') => ({ key: '70', isLocal: true, seen, make: (number) => text.replace('N', String(number)), message: 'Answer', author: AUTHOR, at: AT });
  before(async () => { repo = await repository(); });
  after(() => repo.done());
  const fresh = () => { files = createApprovalFiles(repo.given); branch = createAnalysisBranch(repo.given); };

  // First, and with what git says: the app reads git's refusals without their text.
  test('git takes the settings that the app gives it', () => {
    const { status, stderr } = spawnSync('git', [...HOOKS_OFF, '-C', repo.folder, 'rev-parse', '--git-dir'], { env: { ...repo.given.env, ...QUIET }, encoding: 'utf8' });
    assert.equal(status, 0, stderr);
  });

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
  });

  test('for the platform it goes on from what the platform has, moves no branch, and works beside a folder where somebody has it open', async () => {
    const other = await repository();
    try {
      const old = await other.commit('analysis/70', { [PATH]: whole({ risks: 'Old.' }) });
      const version = await other.commit('analysis/70', { [PATH]: whole() });
      other.git('push', '-q', 'origin', 'analysis/70');
      other.git('fetch', '-q');
      other.git('update-ref', 'refs/heads/analysis/70', old);
      other.git('worktree', 'add', '-q', `${other.home}/open`, 'analysis/70');
      const inOpen = () => [other.git('-C', `${other.home}/open`, 'status', '--porcelain'), other.git('-C', `${other.home}/open`, 'rev-parse', '--symbolic-full-name', 'HEAD')];
      const before = [other.git('for-each-ref'), await other.state(), inOpen()];
      const answers = createApprovalFiles(other.given);
      const made = await answers.write(other.folder, { ...one(version, 'number N\n'), isLocal: false });
      assert.deepEqual([made.ok, made.number, other.git('rev-parse', `${made.commit}^`), other.git('show', `${made.commit}:${FOLDER}/1.json`)], [true, 1, version, 'number 1']);
      assert.deepEqual([other.git('for-each-ref'), await other.state(), inOpen()], before, 'as long as it is not sent, it is nowhere');
      assert.deepEqual((await createApprovalFiles(other.given).read(other.folder, '70')), { state: 'ok', there: [], here: [] });
      assert.deepEqual(before.at(-1), ['', 'refs/heads/analysis/70']);
    } finally { await other.done(); }
  });

  test('for the platform it is never put after a version that the platform does not have', async () => {
    const other = await repository();
    try {
      const version = await other.commit('analysis/70', { [PATH]: whole() });
      const made = await createApprovalFiles(other.given).write(other.folder, { ...one(version), isLocal: false });
      assert.deepEqual([made.ok, made.detail], [false, 'not-sent']);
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
      const made = await answers.write(other.folder, { ...one(commit, 'two'), isLocal: false });
      assert.deepEqual([isMerged, unsent, there, made.ok, made.number, other.git('rev-parse', `${made.commit}^`)], [true, [], null, true, 2, start]);
      other.git('push', '-q', 'origin', `${made.commit}:refs/heads/analysis/70`);
      other.git('fetch', '-q');
      const after = await createApprovalFiles(other.given).read(other.folder, '70');
      assert.deepEqual(after.there.map(({ text }) => text), ['one', 'two']);
      assert.deepEqual(after.onMain, ['1.json'], 'and which of them the main branch has is known');
      await other.commit('main', { [`${FOLDER}/2.json`]: 'another two' });
      other.git('push', '-q', 'origin', 'main');
      other.git('fetch', '-q');
      assert.deepEqual((await createApprovalFiles(other.given).read(other.folder, '70')).onMain, ['1.json'], 'another file under the same name is not that answer');
    } finally { await other.done(); }
  });
});

describe('what is in the folder of the answers', () => {
  test('counts only when its name is a number, and is named when it is not', async () => {
    const good = approvalsWorld();
    await good.approve();
    const world = approvalsWorld();
    world.strange = [{ number: null, name: 'x.json', text: good.there[0] }];
    assert.deepEqual([(await world.step()).step, (await world.step()).notValid, (await world.look()).strange], ['analysis-ready', 1, ['x.json']], 'a good yes under another name opens nothing');
    good.strange = [{ number: null, name: '01.json', text: JSON.stringify({ ...JSON.parse(good.there[0]), answer: 'withdrawn', reason: 'x' }) }];
    assert.deepEqual([(await good.step()).step, (await good.look()).strange, (await good.of())[0].valid], ['in-development', ['01.json'], false], 'and it is said');
  });

  test('one that cannot be read after the yes may be a withdrawal: nobody knows, nothing goes on, and the page names it', async () => {
    const broken = [null, '{', '[]', '{"schema":"approval.v1","answer":"withdrawn"}', '{"schema":"approval.v2"}'];
    for (const text of broken) {
      const world = approvalsWorld();
      await world.approve();
      world.there = [...world.there, text];
      await assert.rejects(world.of(), /approvals-not-read/, String(text));
      const { action, missing } = await world.step();
      const { isRead, unclear, stop } = await world.look();
      assert.deepEqual([action, missing, isRead, unclear, stop], [null, ['approvals'], false, ['2.json'], 'approvals-not-read'], String(text));
    }
  });

  test('one that cannot be read changes nothing before a later answer, after a yes to an older version, or when it says yes itself', async () => {
    const world = approvalsWorld();
    await world.approve();
    const [yes] = world.there;
    world.there = [null, yes];
    assert.equal((await world.step()).step, 'in-development');
    world.there = [yes, yes.replace('"stated"', '"enforced"')];
    assert.deepEqual([(await world.step()).step, (await world.step()).notValid], ['in-development', 1]);
    world.there = [yes, null];
    world.save(whole({ risks: 'Newer.' }));
    assert.deepEqual([(await world.step()).lapsed, (await world.approve()).outcome], ['analysis-changed', 'done'], 'nobody is held for a yes that lapsed already');
  });
});
