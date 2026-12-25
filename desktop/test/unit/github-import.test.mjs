/** Importing from GitHub (slice T2). Every answer of the platform here is invented. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cursorOf, pathsOf, placeOf, scopesMayRead } from '../../src/core/tasks/github-paths.mjs';
import { commentOf, isRecent, keptWith, sortItem, taskOfIssue } from '../../src/core/tasks/github-task.mjs';
import { problemsOf } from '../../src/core/tasks/task.mjs';
import { createGithubRead } from '../../src/computer/tasks/github-read.mjs';
import { ended, printed } from '../github.mjs';
import { testHost } from '../host.mjs';
import { commands } from '../../src/parts/taskImport/computer.mjs';

const REPO = 'acme/room-booking';
const NOW = new Date('2026-12-25T12:00:00Z');
const AT = '2026-12-25T12:00:00Z';

const issue = (number, more = {}) => ({
  number, title: `Task ${number}`, body: 'Words', state: 'open', state_reason: null, updated_at: '2026-12-20T10:00:00Z',
  html_url: `https://github.com/${REPO}/issues/${number}`, repository_url: `https://api.github.com/repos/${REPO}`,
  assignees: [{ id: 583231, login: 'octocat' }], labels: [{ name: 'front desk' }], milestone: { title: 'January' }, comments: 0, ...more,
});
const note = (id, body = 'Soon') => ({ id, body, user: { id: 9919 }, created_at: '2026-12-22T09:10:00Z' });
const link = (query) => ({ Link: `<https://api.github.com/repositories/1/issues?${query}>; rel="next", <https://api.github.com/x?page=9>; rel="last"` });

const PATHS = pathsOf(REPO);
const FIRST = { offset: 0, size: 50, since: null };
const open = (more = {}) => PATHS.issues({ ...FIRST, since: '2026-09-26T12:00:00Z', ...more }, 'recent');
const all = (more = {}) => PATHS.issues({ ...FIRST, ...more }, 'all');

/** A `gh` in memory: `answers[path]` is one answer or a list given in turn; `asked` has the arguments of each call. */
function standIn(answers = {}, { repository = REPO, program = true, delivery = 'found', signal } = {}) {
  const asked = [];
  const turns = new Map();
  const start = async (args) => {
    asked.push(args);
    const path = args.at(-1);
    const given = [answers[path] ?? printed(404, { message: 'Not Found' })].flat();
    const turn = Math.min(turns.get(path) ?? 0, given.length - 1);
    turns.set(path, turn + 1);
    const answer = given[turn];
    signal?.();
    return answer;
  };
  const given = { project: { folder: () => '/work/x' }, delivery: { read: async () => ({ state: delivery, repository }) }, env: {}, workbench: { describe: async () => ({}) } };
  return { asked, platform: createGithubRead(given, { find: async () => (program ? start : null), now: () => NOW }), paths: () => asked.map((args) => args.at(-1)) };
}
const read = (platform, filter = {}, stop = new AbortController().signal, pages = []) => platform.list(REPO, { much: 'recent', ...filter }, (page) => pages.push(page.read), stop);

describe('the closed list of questions', () => {
  test('a place is a repository or one of its boards, and nothing else', () => {
    assert.deepEqual(placeOf(REPO), { repository: REPO, board: null });
    assert.deepEqual(placeOf(`${REPO}/projects/3`), { repository: REPO, board: 3 });
    for (const bad of ['', 'acme', 'acme/..', `${REPO}/projects/0`, `${REPO}/projects/3x`, `${REPO}?a=1`, `${REPO}\n`, 'a/b/c', null]) assert.equal(placeOf(bad), null, String(bad));
  });
  test('a next page is taken from the header as a cursor or as the next offset, and never as an address', () => {
    assert.deepEqual(cursorOf(link('after=Y3Vyc29yOjE%3D&per_page=50').Link, FIRST), { offset: 0, size: 50, since: null, after: 'Y3Vyc29yOjE=' });
    assert.deepEqual(cursorOf(link('page=2').Link, FIRST), { offset: 50, size: 50, since: null });
    assert.equal(cursorOf('<https://api.github.com/x?page=1>; rel="prev"', FIRST), null);
    assert.equal(cursorOf(undefined, FIRST), null);
    assert.equal(cursorOf(link('after=%3Cx%3E%20y').Link, FIRST), null, 'a cursor of another form is not followed');
  });
  test('the scopes of a classic token say whether boards can be read; without the header nobody knows', () => {
    assert.equal(scopesMayRead('repo, read:org'), false);
    assert.equal(scopesMayRead('repo, read:project'), true);
    assert.equal(scopesMayRead('project'), true);
    assert.equal(scopesMayRead(undefined), null);
  });
});

describe('a task out of an issue', () => {
  test('is a whole record of interface 1.1', () => {
    const task = taskOfIssue(issue(70), { repository: REPO, at: AT });
    assert.deepEqual(problemsOf(task), []);
    assert.equal(task.id, `github:${REPO}#70`);
    assert.equal(task.key, '70');
    assert.equal(task.fields.state.read, 'open');
    assert.deepEqual(task.fields.assignees.read, ['583231']);
    assert.equal(task.fields.milestone.read, 'January');
    assert.ok(!('conditions' in task.fields), 'GitHub has none');
  });
  test('keeps why it was closed, so that cancelled is never read as done', () => {
    const state = (more) => taskOfIssue(issue(1, more), { repository: REPO, at: AT }).fields.state.read;
    assert.equal(state({ state: 'closed', state_reason: 'not_planned' }), 'closed:not_planned');
    assert.equal(state({ state: 'closed', state_reason: 'completed' }), 'closed:completed');
    assert.equal(state({ state: 'closed' }), 'closed');
  });
  test('says which comments were not read, and is null when the answer has another form', () => {
    assert.deepEqual(taskOfIssue(issue(1, { comments: 2 }), { repository: REPO, at: AT }).unread, ['comments']);
    for (const bad of [{ number: 0 }, { title: 4 }, { html_url: 'http://github.com/x' }, { assignees: 'x' }, { labels: [{}] }]) assert.equal(taskOfIssue(issue(1, bad), { repository: REPO, at: AT }), null, JSON.stringify(bad));
    assert.equal(commentOf({ id: 1, body: null, user: null, created_at: '2026-12-22T09:10:00Z' }).author, '');
    assert.equal(commentOf({ id: 'x' }), null);
  });
  test('the usual filter is open items touched in the last 90 days', () => {
    assert.equal(isRecent(issue(1), NOW), true);
    assert.equal(isRecent(issue(1, { state: 'closed' }), NOW), false);
    assert.equal(isRecent(issue(1, { updated_at: '2026-09-26T11:59:59Z' }), NOW), false);
  });
  test('a second reading changes only what was read: what the person wrote stays', () => {
    const before = taskOfIssue(issue(1), { repository: REPO, at: AT, status: 'Todo', projectItem: '5' });
    const mine = { ...before, fields: { ...before.fields, title: { read: 'Task 1', base: 'Task 1', mine: 'Mine' } }, comments: [commentOf(note(1))] };
    const fresh = taskOfIssue(issue(1, { title: 'Theirs', comments: 1 }), { repository: REPO, at: AT });
    const kept = keptWith(mine, fresh);
    assert.deepEqual(kept.fields.title, { read: 'Theirs', base: 'Task 1', mine: 'Mine' });
    assert.equal(kept.fields.state.read, 'Todo', 'the issue alone does not know the board');
    assert.equal(kept.source.projectItem, '5');
    assert.equal(kept.comments.length, 1, 'what was not read again is not taken away');
    assert.equal(mine.fields.title.read, 'Task 1', 'the old record is not changed');
  });
  test('an item of a board is a task, a draft, left out, or one that cannot be seen', () => {
    const of = (more) => sortItem({ id: 5, content_type: 'Issue', content: issue(7), archived_at: null, fields: [{ name: 'Status', data_type: 'single_select', value: { name: { raw: 'Todo' } } }], ...more }, { repository: REPO });
    assert.deepEqual([of({}).kind, of({}).status, of({}).projectItem], ['task', 'Todo', '5']);
    assert.equal(of({ content_type: 'DraftIssue' }).kind, 'draft');
    assert.equal(of({ content_type: 'PullRequest' }).kind, 'left');
    assert.equal(of({ archived_at: '2026-01-01T00:00:00Z' }).kind, 'left');
    assert.equal(of({ content: issue(7, { repository_url: 'https://api.github.com/repos/acme/other' }) }).kind, 'left', 'its number would be taken for one of this repository');
    assert.equal(of({ content: null }).kind, 'unseen');
    assert.equal(of({ fields: [] }).status, null);
  });
});

describe('reading the issues of a repository', () => {
  test('every call is a GET from the closed list, pull requests are left out, and the numbers add up', async () => {
    const { platform, asked, paths } = standIn({
      [open()]: printed(200, [issue(1), issue(2, { pull_request: {} }), issue(3, { comments: 1 })], link('page=2')),
      [open({ offset: 50 })]: printed(200, [issue(3, { comments: 1 }), issue(4, { title: 9 })]),
      [PATHS.comments(3, 1)]: printed(200, [note(11)]),
      [PATHS.issues({ offset: 49, size: 1, since: '2026-09-26T12:00:00Z' }, 'recent')]: printed(200, [issue(3)]),
    });
    const pages = [];
    const answer = await read(platform, {}, new AbortController().signal, pages);
    assert.equal(answer.state, 'ok');
    assert.deepEqual(answer.value.map(({ key }) => key), ['1', '3']);
    assert.equal(answer.value[1].comments[0].text, 'Soon');
    assert.deepEqual(answer.value[1].unread, []);
    const { received, leftOut, unseen, duplicates, drafts, outside } = answer.rest;
    assert.deepEqual({ received, leftOut, unseen, duplicates, drafts, outside }, { received: 5, leftOut: 1, unseen: 1, duplicates: 1, drafts: 0, outside: 0 });
    assert.equal(answer.value.length + leftOut + unseen + duplicates + drafts + outside, received);
    assert.deepEqual(pages, [2, 2], 'how many tasks there are after each page');
    assert.equal(paths().length, 4, 'two pages, the comments, and where the first page ended');
    for (const args of asked) assert.deepEqual([args.slice(0, 3), args.filter((one) => /^(?:-f|-F|-X|--field|--raw-field|--input)/.test(one))], [['api', '--method', 'GET'], []]);
  });

  test('all, also the closed ones, is asked without a date', async () => {
    const { platform, paths } = standIn({ [all()]: printed(200, []) });
    assert.deepEqual(await read(platform, { much: 'all' }).then(({ state, value }) => [state, value]), ['ok', []]);
    assert.match(paths()[0], /^repos\/acme\/room-booking\/issues\?state=all&sort=created&direction=asc&per_page=50&page=1$/);
  });

  test('a read cut in the middle says how far it got and why, and goes on from there', async () => {
    const answers = { [open()]: printed(200, [issue(1)], link('after=abc')), [open({ after: 'abc' })]: [printed(429, {}, { 'Retry-After': '600' }), printed(200, [issue(2)])] };
    const { platform, paths } = standIn(answers);
    const cut = await read(platform);
    assert.deepEqual([cut.state, cut.reason, cut.value.length, cut.rest.until], ['partial', 'too-many-requests', 1, '2026-12-25T12:10:00.000Z']);
    const rest = await read(platform, { from: cut.rest.next });
    assert.deepEqual([rest.state, rest.value.map(({ key }) => key)], ['ok', ['1', '2']]);
    assert.equal(paths().filter((path) => path === open()).length, 2, 'the last page is read again');
  });

  test('going on too early is refused at once, and still says from when it can', async () => {
    const { platform } = standIn({ [open({ after: 'abc' })]: printed(429, {}, { 'Retry-After': '60' }) });
    const answer = await read(platform, { from: { offset: 0, size: 50, since: '2026-09-26T12:00:00Z', after: 'abc' } });
    assert.deepEqual([answer.state, answer.value, answer.rest.until, answer.rest.next.after], ['partial', [], '2026-12-25T12:01:00.000Z', 'abc']);
  });

  test('stopping keeps what had arrived', async () => {
    const stop = new AbortController();
    const { platform, paths } = standIn({ [open()]: printed(200, [issue(1)], link('page=2')) }, { signal: () => stop.abort() });
    const cut = await read(platform, {}, stop.signal);
    assert.deepEqual([cut.state, cut.reason, cut.value.length], ['partial', 'stopped', 1]);
    assert.deepEqual(cut.rest.next, { offset: 0, size: 50, since: '2026-09-26T12:00:00Z', read: 1 });
    assert.equal(paths().length, 1);
  });

  test('a page too large for the program is asked for in smaller ones', async () => {
    const large = ended(null, 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER');
    const { platform } = standIn({ [open()]: large, [open({ size: 10 })]: printed(200, [issue(1)]) });
    const answer = await read(platform);
    assert.deepEqual([answer.state, answer.value.length], ['ok', 1]);
    const none = standIn({ [open()]: large, [open({ size: 10 })]: large, [open({ size: 1 })]: large });
    assert.deepEqual(await read(none.platform), { state: 'not-read', reason: 'too-large' });
  });

  test('a comment that could not be read is named, and the task is kept', async () => {
    const { platform } = standIn({ [open()]: printed(200, [issue(3, { comments: 1 })]), [PATHS.comments(3, 1)]: printed(500, {}) });
    const { value } = await read(platform);
    assert.deepEqual(value[0].unread, ['comments']);
  });

  test('what could not be read is never an empty list, and each way has its reason', async () => {
    const cases = [[ended(4), 'not-signed-in'], [ended(1), 'no-network'], [printed(403, {}), 'no-right'], [printed(404, {}), 'not-found-or-no-right'], [printed(200, {}), 'unexpected-answer'], [printed(200, 'x'), 'unexpected-answer'], [printed(502, {}), 'no-network']];
    for (const [answer, reason] of cases) assert.deepEqual(await read(standIn({ [open()]: answer }).platform), { state: 'not-read', reason });
    assert.deepEqual(await read(standIn({}, { program: false }).platform), { state: 'not-read', reason: 'program-missing' });
    assert.deepEqual(await read(standIn({}, { delivery: 'absent', repository: null }).platform), { state: 'not-read', reason: 'not-found-or-no-right' });
  });

  test('a place of another project is not asked about', async () => {
    const { platform, asked } = standIn();
    assert.equal((await platform.list('acme/other', { much: 'all' }, () => {}, new AbortController().signal)).state, 'not-read');
    assert.equal((await platform.read('github:acme/other#1')).state, 'not-read');
    assert.equal(asked.length, 0);
  });

  test('one task is read directly, with its comments', async () => {
    const { platform, paths } = standIn({ [PATHS.issue(7)]: printed(200, issue(7, { comments: 1 })), [PATHS.comments(7, 1)]: printed(200, [note(1)]) });
    const answer = await platform.read(`github:${REPO}#7`);
    assert.deepEqual([answer.state, answer.value.comments.length, paths().length], ['ok', 1, 2]);
    const pull = standIn({ [PATHS.issue(8)]: printed(200, issue(8, { pull_request: {} })) });
    assert.deepEqual(await pull.platform.read(`github:${REPO}#8`), { state: 'not-read', reason: 'not-found-or-no-right' });
  });
});

describe('boards', () => {
  const ORG = { full_name: REPO, owner: { login: 'acme', type: 'Organization' } };
  const BOARD = `${REPO}/projects/3`;
  const item = (id, number, status = 'Todo', more = {}) => ({ id, content_type: 'Issue', content: issue(number), archived_at: null, fields: [{ name: 'Status', data_type: 'single_select', value: { name: { raw: status } } }], ...more });
  const FIELDS = [{ id: 1, name: 'Title', data_type: 'title' }, { id: 42, name: 'Status', data_type: 'single_select' }];
  const scoped = (body, scopes = 'repo, read:project') => printed(200, body, { 'X-Oauth-Scopes': scopes });
  const BOARDS = PATHS.boards('Organization', 'acme');
  const ITEMS = PATHS.items('Organization', 'acme', 3, 42, { offset: 0, size: 50, since: null });

  test('the places are the repository and the boards of its owner', async () => {
    const { platform, paths } = standIn({ [PATHS.repository]: printed(200, ORG), [BOARDS]: scoped([{ number: 3, title: 'Shop work', state: 'open' }, { number: 4, title: 'Old', state: 'closed' }]) });
    const { state, value } = await platform.places();
    assert.equal(state, 'ok');
    assert.deepEqual(value.map(({ id, name, kind }) => [id, name, kind]), [[REPO, REPO, 'issues'], [BOARD, 'Shop work', 'project']]);
    assert.deepEqual(paths(), ['repos/acme/room-booking', 'orgs/acme/projectsV2?per_page=100', PATHS.holds('Organization', 'acme', 3, REPO)], 'a closed board is not asked');
  });

  test('the boards of every page are offered', async () => {
    const next = { Link: '<https://api.github.com/organizations/1/projectsV2?per_page=100&after=b2s%3D>; rel="next"' };
    const { platform } = standIn({ [PATHS.repository]: printed(200, ORG), [BOARDS]: printed(200, [{ number: 3, title: 'One' }], next), [PATHS.boards('Organization', 'acme', 'b2s=')]: printed(200, [{ number: 9, title: 'Two' }]) });
    const { state, value } = await platform.places();
    assert.deepEqual([state, value.map(({ name }) => name)], ['ok', [REPO, 'One', 'Two']]);
  });

  test('a token without the scope is told apart from a board that is not there', async () => {
    for (const answer of [scoped([], 'repo'), printed(404, {}, { 'X-Oauth-Scopes': 'repo' })]) {
      const { platform } = standIn({ [PATHS.repository]: printed(200, ORG), [BOARDS]: answer });
      const places = await platform.places();
      assert.deepEqual([places.state, places.reason, places.value.length], ['partial', 'no-right', 1]);
    }
    const gone = await standIn({ [PATHS.repository]: printed(200, ORG) }).platform.places();
    assert.equal(gone.reason, 'not-found-or-no-right');
  });

  test('the items of a board are read with its status, drafts and pull requests are counted, and the filter holds', async () => {
    const old = item(4, 4, 'Done', { content: issue(4, { state: 'closed' }) });
    const { platform, paths } = standIn({
      [PATHS.repository]: printed(200, ORG), [PATHS.fields('Organization', 'acme', 3)]: scoped(FIELDS),
      [ITEMS]: scoped([item(1, 1), item(2, 2, 'x', { content_type: 'DraftIssue' }), item(3, 3, 'x', { content_type: 'PullRequest' }), old, item(5, 5, 'x', { content: null })]),
    });
    const answer = await platform.list(BOARD, { much: 'recent' }, () => {}, new AbortController().signal);
    assert.equal(answer.state, 'ok');
    assert.deepEqual(answer.value.map((task) => [task.id, task.fields.state.read, task.source.projectItem]), [[`github:${REPO}#1`, 'Todo', '1']]);
    const { received, drafts, leftOut, unseen, outside } = answer.rest;
    assert.deepEqual({ received, drafts, leftOut, unseen, outside }, { received: 5, drafts: 1, leftOut: 1, unseen: 1, outside: 1 });
    assert.equal(paths().at(-1), 'orgs/acme/projectsV2/3/items?per_page=50&fields=42');
  });

  test('a board without a status field keeps the state of the issue', async () => {
    const { platform } = standIn({
      [PATHS.repository]: printed(200, { full_name: REPO, owner: { login: 'ada', type: 'User' } }), [PATHS.fields('User', 'ada', 3)]: scoped([]),
      [PATHS.items('User', 'ada', 3, null, { offset: 0, size: 50, since: null })]: scoped([item(1, 1, 'x', { fields: [] })]),
    });
    const { value } = await platform.list(BOARD, { much: 'all' }, () => {}, new AbortController().signal);
    assert.equal(value[0].fields.state.read, 'open');
  });

  test('what this account can do says who it is, and never claims a right it has not asked about', async () => {
    const { platform } = standIn({ user: printed(200, { id: 583231, login: 'octocat' }) });
    const { value } = await platform.abilities(REPO);
    assert.deepEqual(value.account, { provider: 'github', accountId: '583231' });
    assert.ok(Object.values(value.can).every((one) => one === 'not-known'));
  });
});

/** Records as slice T1 keeps them, in memory: the real ones are in github-import-store.test.mjs. */
function memoryStore(tasks = []) {
  let known = new Map(tasks.map((task) => [task.id, task]));
  return {
    entries: async () => ({ tasks: [...known.values()].map(({ id, key }) => ({ id, key })), whole: true }),
    read: async (id) => known.get(id) ?? null,
    save: async (some) => { known = new Map([...known, ...some.map((task) => [task.id, task])]); return { repaired: [], refused: [] }; },
  };
}
const kept = async (store) => (await store.entries()).tasks;

function importer(answers, { store = memoryStore(), signal, repository = REPO, delivery = 'found', changed } = {}) {
  const gh = standIn(answers, { signal, repository, delivery });
  const told = [];
  const left = new AbortController();
  const project = { folder: () => '/work/x', need: () => '/work/x', seen: () => '/work/x', left: () => left.signal };
  const host = testHost({ project, tasks: { store }, tell: (name) => { told.push(name); changed?.(left); }, delivery: { read: async () => ({ state: delivery, repository }), text: async () => null } });
  return { gh, store, told, left, commands: commands(host, { platform: () => gh.platform }) };
}
const ASK = { project: '/work/x' };
const ISSUES = { ...ASK, place: REPO, much: 'recent' };

describe('the import', () => {
  test('new, present, left out and unread add up to what was received, and a second import makes no copy', async () => {
    const { commands: run, store, told } = importer({ [open()]: printed(200, [issue(1), issue(2), issue(3, { pull_request: {} }), issue(4, { title: 4 })]) });
    const first = await run['taskImport.start'](ISSUES);
    assert.deepEqual([first.ended, first.counts.new, first.counts.present, first.counts.leftOut, first.counts.unseen, first.counts.received], ['done', 2, 0, 1, 1, 4]);
    assert.equal(first.open, `github:${REPO}#1`);
    const second = await run['taskImport.start'](ISSUES);
    assert.deepEqual([second.counts.new, second.counts.present, second.open], [0, 2, null]);
    assert.equal((await kept(store)).length, 2);
    assert.ok(told.includes('taskImport') && told.includes('task'));
  });

  test('a second import keeps what the person wrote', async () => {
    const mine = taskOfIssue(issue(1), { repository: REPO, at: AT });
    const store = memoryStore([{ ...mine, fields: { ...mine.fields, title: { read: 'Task 1', base: 'Task 1', mine: 'Mine' } } }]);
    const { commands: run } = importer({ [open()]: printed(200, [issue(1, { title: 'Theirs' })]) }, { store });
    await run['taskImport.start'](ISSUES);
    assert.deepEqual((await store.read(mine.id)).fields.title, { read: 'Theirs', base: 'Task 1', mine: 'Mine' });
  });

  test('a reading cut in the middle keeps what arrived, and resuming adds to the same numbers', async () => {
    const answers = { [open()]: printed(200, [issue(1)], link('after=abc')), [open({ after: 'abc' })]: [printed(429, {}), printed(200, [issue(1), issue(2)])] };
    const { commands: run, store } = importer(answers);
    const cut = await run['taskImport.start'](ISSUES);
    assert.deepEqual([cut.ended, cut.reason, cut.canResume, cut.counts.new], ['part', 'too-many-requests', true, 1]);
    assert.equal((await kept(store)).length, 1);
    const whole = await run['taskImport.resume'](ASK);
    assert.deepEqual([whole.ended, whole.canResume, whole.counts.new, whole.counts.present, whole.counts.duplicates, whole.counts.received], ['done', false, 2, 0, 0, 2]);
  });

  test('a reading that does not come says why, keeps the old record, and is not an empty import', async () => {
    const { commands: run } = importer({ [open()]: ended(4) });
    const answer = await run['taskImport.start'](ISSUES);
    assert.deepEqual([answer.ended, answer.reason, answer.counts, answer.canResume], ['failed', 'not-signed-in', null, false]);
  });

  test('the stop button stops the reading that is going on', async () => {
    let stop;
    const answers = { [open()]: printed(200, [issue(1)], link('page=2')) };
    const { commands: run } = importer(answers, { signal: () => stop() });
    stop = () => run['taskImport.stop'](ASK);
    const cut = await run['taskImport.start'](ISSUES);
    assert.deepEqual([cut.ended, cut.reason], ['part', 'stopped']);
  });

  test('when another project is opened nothing of this one is kept', async () => {
    let gone;
    const { commands: run, store, left } = importer({ [open()]: printed(200, [issue(1)]) }, { signal: () => gone.abort() });
    gone = left;
    await assert.rejects(run['taskImport.start'](ISSUES), /other-project/);
    assert.deepEqual(await kept(store), []);
  });

  test('a platform that says nothing more than interface 2.1 is counted by what came', async () => {
    const store = memoryStore();
    const task = taskOfIssue(issue(1), { repository: REPO, at: AT });
    const host = testHost({ project: { seen: () => '/work/x', left: () => new AbortController().signal }, tasks: { store }, tell: () => {} });
    const run = commands(host, { platform: () => ({ places: async () => null, list: async () => ({ state: 'ok', value: [task], at: AT }) }) });
    const answer = await run['taskImport.start'](ISSUES);
    assert.deepEqual([answer.ended, answer.counts.new, answer.counts.received, answer.canResume], ['done', 1, 1, false]);
  });

  test('without a place to keep tasks, or without a repository in the configuration, the page says so and nothing is asked', async () => {
    for (const [options, state] of [[{ store: null }, 'no-store'], [{ delivery: 'absent', repository: null }, 'no-platform']]) {
      const { commands: run, gh } = importer({}, options);
      assert.equal((await run['taskImport.ways'](ASK)).state, state);
      assert.equal(gh.asked.length, 0);
    }
    const { commands: run } = importer({}, { store: null });
    assert.equal((await run['taskImport.start'](ISSUES)).reason, 'no-store');
  });

  test('the ways are asked of the platform, and the progress is how many tasks have arrived', async () => {
    const { commands: run } = importer({ [PATHS.repository]: printed(200, { full_name: REPO, owner: { login: 'acme', type: 'Organization' } }), [PATHS.boards('Organization', 'acme')]: printed(200, []) });
    const ways = await run['taskImport.ways'](ASK);
    assert.deepEqual([ways.state, ways.places.length, ways.reason, ways.last], ['read', 1, null, null]);
    assert.deepEqual(await run['taskImport.state'](ASK), { running: false, read: 0 });
  });
});
