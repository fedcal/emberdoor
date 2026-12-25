/** The import against the records of slice T1, the real ones, and every way a reading can be cut. Every answer is invented. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createGithubRead } from '../../src/computer/tasks/github-read.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { pathsOf } from '../../src/core/tasks/github-paths.mjs';
import { taskOfIssue } from '../../src/core/tasks/github-task.mjs';
import { commands } from '../../src/parts/taskImport/computer.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { printed } from '../github.mjs';
import { testHost } from '../host.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const REPO = 'acme/room-booking';
const NOW = new Date('2026-12-25T12:00:00Z');
const SINCE = '2026-09-26T12:00:00Z';
const issue = (number, more = {}) => ({
  number, title: `Task ${number}`, body: 'Words', state: 'open', state_reason: null, updated_at: '2026-12-20T10:00:00Z',
  html_url: `https://github.com/${REPO}/issues/${number}`, repository_url: `https://api.github.com/repos/${REPO}`,
  assignees: [], labels: [], milestone: null, comments: 0, ...more,
});
const next = (query) => ({ Link: `<https://api.github.com/repositories/1/issues?${query}>; rel="next"` });
const PATHS = pathsOf(REPO);
const open = (offset = 0, after) => PATHS.issues({ offset, size: 50, since: SINCE, after }, 'recent');
const note = { id: 1, body: 'Soon', user: { id: 9 }, created_at: '2026-12-22T09:10:00Z' };
const ASK = { project: '/a' };
const ISSUES = { ...ASK, place: REPO, much: 'recent' };
const BOARD = `${REPO}/projects/3`;

/** The app's records over a disk in memory, a `gh` in memory, and a project that a test can close. */
function app(answers, { memory = createMemoryStore(), seen = () => {}, after = () => {} } = {}) {
  const asked = [];
  const turns = new Map();
  let folder = '/a';
  let left = new AbortController();
  const project = {
    folder: () => folder, need: () => folder, left: () => left.signal,
    seen(request) { if (request?.project !== folder) throw new CommandError('other-project'); return folder; },
  };
  const other = () => { folder = '/b'; left.abort(); left = new AbortController(); };
  const start = async (args) => {
    const path = args.at(-1);
    asked.push(path);
    const given = [answers[path] ?? printed(404, {})].flat();
    const turn = Math.min(turns.get(path) ?? 0, given.length - 1);
    turns.set(path, turn + 1);
    seen(path, other);
    return given[turn];
  };
  const store = createStore({ dataStore: memory.store, project, digest: createDigest() });
  const watched = { ...store, save: async (tasks) => { await store.save(tasks); after(tasks, other); } };
  const delivery = { read: async () => ({ state: 'found', repository: REPO }) };
  const given = testHost({ project, delivery, tasks: { store: watched }, tell: () => {} });
  const platform = () => createGithubRead({ project, delivery, env: {}, workbench: { describe: async () => ({}) } }, { find: async () => start, now: () => NOW });
  return { run: commands(given, { platform }), store, memory, asked, other };
}
const idOf = (number) => `github:${REPO}#${number}`;
const numbers = async (store) => (await store.entries()).tasks.map(({ id }) => Number(id.split('#')[1])).sort((a, b) => a - b);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const sum = ({ new: added, present, damaged, drafts, leftOut, outside, unseen, duplicates }) => added + present + damaged + drafts + leftOut + outside + unseen + duplicates;

describe('with the records of the tasks of slice T1', () => {
  test('R1: the import runs, keeps page by page, and a second one makes no copy', async () => {
    const saved = [];
    const host = app({ [open()]: printed(200, [issue(1), issue(2)], next('page=2')), [open(50)]: printed(200, [issue(3)]) }, { after: (tasks) => saved.push(tasks.length) });
    const first = await host.run['taskImport.start'](ISSUES);
    assert.deepEqual([first.ended, first.counts.new, first.counts.received, first.open], ['done', 3, 3, idOf(1)]);
    assert.deepEqual([await numbers(host.store), saved], [[1, 2, 3], [2, 1]]);
    const second = await host.run['taskImport.start'](ISSUES);
    assert.deepEqual([second.counts.new, second.counts.present], [0, 3]);
    assert.equal((await numbers(host.store)).length, 3);
  });

  test('R1: a record that cannot be read is counted and named, left as it is, and the import goes on', async () => {
    const memory = createMemoryStore();
    let collection;
    memory.store.subscribe((change) => { if (change.id === idOf(1)) collection = change.collection; });
    const host = app({ [open()]: [printed(200, [issue(1), issue(2)]), printed(200, [issue(1, { title: 'Theirs' }), issue(2)])] }, { memory });
    await host.run['taskImport.start'](ISSUES);
    await memory.plant(collection, idOf(1), '{ broken');
    const answer = await host.run['taskImport.start'](ISSUES);
    assert.deepEqual([answer.ended, answer.damaged, answer.counts.damaged, answer.counts.present], ['done', ['1'], 1, 1]);
    assert.equal(sum(answer.counts), answer.counts.received);
    assert.equal(await memory.raw(collection, idOf(1)), '{ broken');
  });

  test('R6: a disk that fails keeps what was written, says so, and goes on from there', async () => {
    const memory = createMemoryStore();
    let full = false;
    const write = memory.store.write.bind(memory.store);
    const failing = { ...memory, store: { ...memory.store, write: async (collection, key, ...rest) => { if (full && key === idOf(2)) throw new Error('ENOSPC'); return write(collection, key, ...rest); } } };
    const host = app({ [open()]: printed(200, [issue(1)], next('page=2')), [open(50)]: printed(200, [issue(2)]) }, { memory: failing });
    full = true;
    const cut = await host.run['taskImport.start'](ISSUES);
    assert.deepEqual([cut.ended, cut.reason, cut.canResume, cut.counts.new], ['part', 'not-kept', true, 1]);
    full = false;
    const whole = await host.run['taskImport.resume'](ASK);
    assert.deepEqual([whole.ended, whole.counts.new, await numbers(host.store)], ['done', 2, [1, 2]]);
  });
});

describe('a reading that was cut', () => {
  test('R2: after a pause the last page is read again, so tasks that moved up are not lost', async () => {
    const answers = {
      [open()]: [printed(200, range(1, 50).map((n) => issue(n)), next('page=2')), printed(200, range(3, 52).map((n) => issue(n)), next('page=2'))],
      [open(50)]: [printed(429, {}), printed(200, range(53, 60).map((n) => issue(n)))],
    };
    const host = app(answers);
    const cut = await host.run['taskImport.start'](ISSUES);
    assert.equal(cut.ended, 'part');
    const whole = await host.run['taskImport.resume'](ASK);
    assert.deepEqual([whole.ended, await numbers(host.store)], ['done', range(1, 60)]);
    assert.deepEqual([whole.counts.new, whole.counts.received, whole.counts.duplicates], [60, 60, 0]);
  });

  test('R3: a next page that cannot be followed is a part, not the end', async () => {
    for (const link of [next('after=abc.def~1'), next('cursor=abc')]) {
      const host = app({ [open()]: printed(200, [issue(1)], link) });
      const answer = await host.run['taskImport.start'](ISSUES);
      assert.deepEqual([answer.ended, answer.reason], ['part', 'unexpected-answer']);
    }
  });

  test('R3: a limit or a stop among the comments of the last page is a part, with its time, and reading again brings them', async () => {
    const host = app({ [open()]: printed(200, [issue(1, { comments: 1 })]), [PATHS.comments(1, 1)]: [printed(429, {}, { 'Retry-After': '600' }), printed(200, [note])] });
    const cut = await host.run['taskImport.start'](ISSUES);
    assert.deepEqual([cut.ended, cut.reason, cut.until, cut.canResume, cut.noComments], ['part', 'too-many-requests', '2026-12-25T12:10:00.000Z', true, 1]);
    const whole = await host.run['taskImport.resume'](ASK);
    assert.deepEqual([whole.ended, whole.noComments, (await host.store.read(idOf(1))).comments.length], ['done', 0, 1]);
  });
});

describe('R4: the project is fixed when the import starts', () => {
  const answers = () => ({ [open()]: printed(200, [issue(1), issue(2)], next('page=2')), [open(50)]: printed(200, [issue(3), issue(4)]) });
  const inOther = async (host) => numbers(host.store);

  test('another folder opened between two pages gets nothing', async () => {
    const host = app(answers(), { after: (_tasks, other) => other() });
    await assert.rejects(host.run['taskImport.start'](ISSUES), /other-project/);
    assert.deepEqual(await inOther(host), []);
  });

  test('another folder opened before the first call gets nothing', async () => {
    const host = app(answers());
    const going = host.run['taskImport.start'](ISSUES);
    host.other();
    await going.catch(() => {});
    assert.deepEqual(await inOther(host), []);
  });
});

describe('R5: importing again updates what changed there, whatever the choice says', () => {
  test('an issue that was closed there is closed here', async () => {
    const closed = issue(1, { state: 'closed', state_reason: 'completed', updated_at: '2026-12-24T10:00:00Z' });
    const host = app({ [open()]: [printed(200, [issue(1)]), printed(200, [closed, issue(9, { state: 'closed' })])] });
    await host.run['taskImport.start'](ISSUES);
    const again = await host.run['taskImport.start'](ISSUES);
    assert.deepEqual([again.counts.present, again.counts.outside, again.counts.new], [1, 1, 0]);
    assert.equal((await host.store.read(idOf(1))).fields.state.read, 'closed:completed');
    assert.deepEqual(await numbers(host.store), [1]);
  });

  test('the question reaches back to the oldest reading that is kept here', async () => {
    const old = taskOfIssue(issue(1), { repository: REPO, at: '2026-05-01T08:00:00Z' });
    const since = PATHS.issues({ offset: 0, size: 50, since: '2026-05-01T08:00:00Z' }, 'recent');
    const host = app({ [since]: printed(200, []) });
    await host.store.save([old]);
    await host.run['taskImport.start'](ISSUES);
    assert.deepEqual(host.asked, [since]);
  });

  test('an item of a board that was closed is updated too', async () => {
    const item = (state) => ({ id: 5, content_type: 'Issue', content: issue(1, { state }), archived_at: null, fields: [{ name: 'Status', data_type: 'single_select', value: { name: { raw: state === 'open' ? 'Doing' : 'Done' } } }] });
    const ITEMS = PATHS.items('Organization', 'acme', 3, 42, { offset: 0, size: 50, since: null });
    const host = app({
      [PATHS.repository]: printed(200, { owner: { login: 'acme', type: 'Organization' } }), [PATHS.fields('Organization', 'acme', 3)]: printed(200, [{ id: 42, name: 'Status', data_type: 'single_select' }]),
      [ITEMS]: [printed(200, [item('open')]), printed(200, [item('closed')])],
    });
    const choice = { ...ASK, place: BOARD, much: 'recent' };
    await host.run['taskImport.start'](choice);
    const again = await host.run['taskImport.start'](choice);
    assert.deepEqual([again.counts.present, again.counts.outside], [1, 0]);
    assert.equal((await host.store.read(idOf(1))).fields.state.read, 'Done');
  });
});

// These were written after the code they hold.
describe('what a reading must not lose', () => {
  test('a board that is refused when going on keeps where it was and from when it can', async () => {
    const from = { offset: 0, size: 50, since: null, after: 'abc' };
    const platform = createGithubRead({ project: { folder: () => '/a' }, delivery: { read: async () => ({ state: 'found', repository: REPO }) }, env: {}, workbench: { describe: async () => ({}) } },
      { find: async () => async () => printed(429, {}, { 'Retry-After': '60' }), now: () => NOW });
    const answer = await platform.list(BOARD, { much: 'all', from });
    assert.deepEqual([answer.state, answer.rest.next, answer.rest.until], ['partial', from, '2026-12-25T12:01:00.000Z']);
  });
  test('an issue with no number of comments has them unread, and a label may be only a text', () => {
    const task = taskOfIssue(issue(1, { comments: undefined, labels: ['front desk'] }), { repository: REPO, at: '2026-12-25T08:00:00Z' });
    assert.deepEqual([task.unread, task.fields.labels.read], [['comments'], ['front desk']]);
  });
});

describe('what E-02 asks before importing', () => {
  const ORG = printed(200, { owner: { login: 'acme', type: 'Organization' } });
  const BOARDS = PATHS.boards('Organization', 'acme');
  test('how many issues there are is asked of the search, and is not known when the search did not finish', async () => {
    const answers = {
      [PATHS.repository]: ORG, [BOARDS]: printed(200, []),
      [PATHS.count(REPO, SINCE)]: printed(200, { total_count: 8, incomplete_results: false }),
      [PATHS.count(REPO, null)]: printed(200, { total_count: 20, incomplete_results: true }),
    };
    const ways = await app(answers).run['taskImport.ways'](ASK);
    assert.deepEqual(ways.many, { recent: 8, all: null });
    assert.match(PATHS.count(REPO, SINCE), /^search\/issues\?q=repo%3Aacme%2Froom-booking%20is%3Aissue%20is%3Aopen%20updated%3A%3E%3D2026-09-26&per_page=1$/);
  });
  test('the boards that hold items of this repository come first', async () => {
    const host = app({
      [PATHS.repository]: ORG, [BOARDS]: printed(200, [{ number: 1, title: 'Elsewhere' }, { number: 3, title: 'Shop' }]),
      [PATHS.holds('Organization', 'acme', 1, REPO)]: printed(200, []), [PATHS.holds('Organization', 'acme', 3, REPO)]: printed(200, [{ id: 5, content: issue(1) }]),
    });
    const ways = await host.run['taskImport.ways'](ASK);
    assert.deepEqual(ways.places.map(({ name }) => name), [REPO, 'Shop', 'Elsewhere']);
  });
});
