/** A task that its platform no longer shows: when that may be written into the record, that it survives a restart, and what takes it away. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createGithubRead } from '../../src/computer/tasks/github-read.mjs';
import { pathsOf } from '../../src/core/tasks/github-paths.mjs';
import { keptWith } from '../../src/core/tasks/github-task.mjs';
import { written } from '../../src/core/tasks/merge-fields.mjs';
import { problemsOf } from '../../src/core/tasks/task.mjs';
import { printed } from '../github.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { opened, START } from '../tasks/sync-app.mjs';
import { TASK } from '../tasks/writes-app.mjs';

const SINCE = '2026-12-25T11:50:00Z';

test('a record may say since when its task is not found: a time, only for a platform, and a record without it is whole', () => {
  const task = taskFrom(START);
  assert.deepEqual(problemsOf(task), []);
  assert.deepEqual(problemsOf({ ...task, notFoundSince: SINCE }), []);
  for (const wrong of [null, '', 'yesterday', 7, true]) assert.deepEqual(problemsOf({ ...task, notFoundSince: wrong }), ['notFoundSince'], String(wrong));
  const source = { provider: 'local', place: '', sourceId: 'LOCAL-t7kq4m', projectItem: null, url: null };
  const local = { ...task, id: 'local:#LOCAL-t7kq4m', key: 'LOCAL-t7kq4m', source, readAt: null };
  assert.deepEqual([problemsOf(local), problemsOf({ ...local, notFoundSince: SINCE })], [[], ['notFoundSince']]);
});

test('any reading that has the task takes it away, and what the person wrote stays; writing here does not', () => {
  const lost = { ...written(taskFrom(START), 'title', 'B'), notFoundSince: SINCE };
  assert.equal(written(lost, 'text', 'y').notFoundSince, SINCE);
  const found = keptWith(lost, taskFrom(START));
  assert.deepEqual([Object.hasOwn(found, 'notFoundSince'), found.fields.title.mine], [false, 'B']);
});

describe('GitHub says that it does not show a task only when that very task was asked for, in a repository that can be read', () => {
  const REPO = 'acme/room-booking';
  const PATHS = pathsOf(REPO);
  const there = printed(200, { full_name: REPO, has_issues: true });
  const issue = (more = {}) => printed(200, { number: 7, title: 'A', body: '', state: 'open', html_url: `https://github.com/${REPO}/issues/7`, repository_url: `https://api.github.com/repos/${REPO}`, assignees: [], labels: [], milestone: null, comments: 0, ...more });
  const read = async (answers, { repository = REPO, program = true } = {}) => {
    const asked = [];
    const start = async (args) => { asked.push(args.at(-1)); return answers[args.at(-1)] ?? printed(404, {}); };
    const given = { project: { folder: () => '/work/x' }, delivery: { read: async () => ({ state: repository ? 'found' : 'absent', repository }) }, env: {}, workbench: { describe: async () => ({}) } };
    const answer = await createGithubRead(given, { find: async () => (program ? start : null), now: () => new Date(SINCE) }).read(`github:${REPO}#7`);
    return { ...answer, asked };
  };
  const isNotShown = async (...given) => { const { state, reason, notShown = false } = await read(...given); return [state, reason, notShown]; };
  const GONE = ['not-read', 'not-found-or-no-right', true];

  test('not there, deleted, or moved to another repository', async () => {
    assert.deepEqual(await isNotShown({ [PATHS.repository]: there }), GONE);
    assert.deepEqual(await isNotShown({ [PATHS.repository]: there, [PATHS.issue(7)]: printed(410, {}) }), GONE);
    const moved = issue({ number: 3, repository_url: 'https://api.github.com/repos/acme/other' });
    assert.deepEqual(await isNotShown({ [PATHS.repository]: there, [PATHS.issue(7)]: moved }), GONE, 'the answer is another task, with another number');
    assert.deepEqual(await isNotShown({ [PATHS.repository]: there, [PATHS.issue(7)]: issue({ repository_url: 'https://api.github.com/repos/acme/other' }) }), GONE);
  });

  test('a repository that is not shown either, has no issues, has another name now, or could not be asked, proves nothing', async () => {
    const no = ['not-read', 'not-found-or-no-right', false];
    assert.deepEqual(await isNotShown({}), no, 'the account sees nothing of it');
    assert.deepEqual(await isNotShown({ [PATHS.repository]: printed(200, { full_name: REPO, has_issues: false }), [PATHS.issue(7)]: printed(410, {}) }), ['not-read', 'unexpected-answer', false]);
    assert.deepEqual(await isNotShown({ [PATHS.repository]: printed(410, {}), [PATHS.issue(7)]: printed(410, {}) }), ['not-read', 'unexpected-answer', false], 'the version of the platform is over');
    assert.deepEqual(await isNotShown({ [PATHS.repository]: printed(200, { full_name: 'acme/rooms', has_issues: true }) }), no);
    assert.deepEqual(await isNotShown({ [PATHS.repository]: printed(502, {}) }), no);
  });

  test('a project without a repository, or with another one, and a failure of another kind', async () => {
    assert.deepEqual(await isNotShown({}, { repository: null }), ['not-read', 'not-found-or-no-right', false]);
    assert.deepEqual(await isNotShown({}, { repository: 'acme/other' }), ['not-read', 'not-found-or-no-right', false]);
    for (const [status, reason] of [[403, 'no-right'], [502, 'no-network'], [401, 'not-signed-in']]) assert.deepEqual(await isNotShown({ [PATHS.repository]: there, [PATHS.issue(7)]: printed(status, {}) }), ['not-read', reason, false]);
    assert.deepEqual(await isNotShown({}, { program: false }), ['not-read', 'program-missing', false]);
  });

  test('one that is there takes one question, also under the new name of a repository', async () => {
    const found = await read({ [PATHS.issue(7)]: issue() });
    assert.deepEqual([found.state, found.asked], ['ok', [PATHS.issue(7)]]);
    const renamed = await read({ [PATHS.issue(7)]: issue({ repository_url: 'https://api.github.com/repos/acme/rooms' }), [PATHS.repository]: printed(200, { full_name: 'acme/rooms', has_issues: true }) });
    assert.deepEqual([renamed.state, renamed.value.id], ['ok', `github:${REPO}#7`]);
  });
});

describe('the record keeps it', () => {
  test('from the first time on, also after a restart, until the task is found again', async () => {
    const it = await opened();
    await it.here('title', 'B');
    it.stand.lose(TASK);
    assert.equal((await it.call('read')).notFoundSince, SINCE);
    assert.ok(it.told.includes('task'));
    const again = it.restarted();
    const { last, notFoundSince, toSend } = await again('state');
    assert.deepEqual([last, notFoundSince, toSend.length], [null, SINCE, 1]);
    await it.minute();
    assert.equal((await again('read')).notFoundSince, '2026-12-25T11:50:00Z', 'the first time, not the last');
    it.stand.find(TASK);
    const found = await again('read');
    assert.deepEqual([found.notFoundSince, found.toSend.length, Object.hasOwn(await it.store.read(TASK), 'notFoundSince')], [null, 1, false]);
  });

  test('no network, or an answer that is not about the task, writes nothing and takes nothing away', async () => {
    const it = await opened();
    it.net.on = false;
    assert.equal((await it.call('read')).notFoundSince, null);
    it.net.on = true;
    it.stand.lose(TASK);
    await it.call('read');
    it.net.on = false;
    assert.equal((await it.call('read')).notFoundSince, '2026-12-25T11:50:00Z');
    const other = await opened();
    other.net.answer = { state: 'not-read', reason: 'not-found-or-no-right' };
    const view = await other.call('read');
    assert.deepEqual([view.notFoundSince, view.last.reason], [null, 'not-found-or-no-right']);
  });

  test('an import that found it while the platform was asked wins', async () => {
    const it = await opened();
    it.stand.lose(TASK);
    it.net.during = async () => { it.net.during = () => {}; await it.store.save([{ ...await it.store.read(TASK), readAt: '2026-12-25T11:49:59Z' }]); };
    assert.equal((await it.call('read')).notFoundSince, null);
  });

  test('an answer with another task in it never takes the place of this one', async () => {
    const it = await opened();
    it.net.answer = { state: 'ok', value: taskFrom({ ...START, sourceId: '71', title: 'Another' }), at: SINCE };
    const view = await it.call('read');
    assert.deepEqual([view.last.state, view.last.reason, (await it.field('title')).read, (await it.store.entries()).tasks.length], ['not-read', 'unexpected-answer', 'A', 1]);
  });
});

test('whoever saves tasks looks at those that were refused', () => {
  const src = new URL('../../src/', import.meta.url);
  const files = readdirSync(src, { recursive: true }).map((name) => name.replaceAll('\\', '/')).filter((name) => name.endsWith('.mjs'));
  const calls = files.flatMap((name) => readFileSync(new URL(name, src), 'utf8').split('\n').filter((line) => /store\.save\(/.test(line)).map((line) => [name, line]));
  assert.ok(calls.length >= 6);
  // Saving no record only drops others, so none can be refused.
  const looks = (line) => /\{ refused \} = .*store\.save\(|allKept\(await [\w.]*store\.save\(|store\.save\(\[\],/.test(line);
  // The import hands its `save` on to keep.mjs, which is the one that looks.
  assert.deepEqual(calls.filter(([, line]) => !looks(line)).map(([name]) => name), ['parts/taskImport/computer.mjs']);
});
