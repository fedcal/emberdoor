/** Jira read through the program of the product, against an invented site: what is believed, what is dropped, and each way in which it cannot be read. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createJiraProgram } from '../../src/computer/tasks/jira-program.mjs';
import { runProgram } from '../../src/computer/tasks/program.mjs';
import { jiraIn, problemsOfSignIn, siteOf, taskFrom, trackerOf, whyNotRead } from '../../src/core/tasks/jira-task.mjs';
import { problemsOf } from '../../src/core/tasks/task.mjs';
import { fileOf, INSTALLED, JIRA_PLACE, JIRA_TASK, jiraApp, KEY, ME, PAIR, SIGN_IN, SITE, withJiraApp } from '../tasks/jira.mjs';

const programOf = (app) => createJiraProgram(app.given, { startProgram: app.startProgram, now: app.now });
const why = (answer) => [answer.state, answer.reason, answer.detail];
const never = new AbortController().signal;

test('the site comes from the file of the project, and only one of Jira Cloud is taken', () => {
  assert.deepEqual(jiraIn(fileOf()), { state: 'found', site: SITE, project: 'PRE' });
  assert.deepEqual(jiraIn(fileOf({ site: 'https://Example.atlassian.net/', project: 'two words' })), { state: 'found', site: SITE, project: null });
  for (const site of ['http://example.atlassian.net', 'https://example.atlassian.net:8443', 'https://example.atlassian.net/jira', 'https://a@example.atlassian.net', 'https://example.atlassian.net.evil.example', 'https://jira.example.com', 'https://example.atlassian.net\n', undefined, 7]) {
    assert.equal(siteOf(site), null, String(site));
    assert.deepEqual(jiraIn(fileOf({ site })), { state: 'no-site' });
  }
  for (const text of [null, '', '{', '[]', '{}', fileOf({ provider: 'github' })]) assert.deepEqual(jiraIn(text), { state: 'none' });
});

test('a project keeps its tasks on Jira only when its file says so: without a word of it, or without a file, it is GitHub', () => {
  assert.deepEqual([fileOf(), '{}', '{"tracker":{"provider":"github"}}', '', null].map(trackerOf), ['jira', 'github', 'github', 'github', 'github']);
});
test('of a key only its name is taken, and a key typed in its place is refused', () => {
  assert.deepEqual(problemsOfSignIn(SIGN_IN), []);
  assert.deepEqual(problemsOfSignIn({ ...SIGN_IN, key: 'store:jira-work' }), []);
  for (const key of ['JIRA_TOKEN', 'ATATT3xFfGF0aaaaaaaaaaaaaaaaaaaaaaa', 'store:-w', 'env:A B', 'env:A\n', 'store:ATATT3xFfGF0aaaaaaaaaaaaaaaaaaaaaaa']) assert.deepEqual(problemsOfSignIn({ ...SIGN_IN, key }), ['key'], key);
  for (const email of ['-a@example.com', 'me', 'me@exa mple', '', undefined]) assert.deepEqual(problemsOfSignIn({ ...SIGN_IN, email }), ['email'], String(email));
  assert.deepEqual(problemsOfSignIn({ ...SIGN_IN, cloudId: 'x' }), ['cloudId']);
  assert.deepEqual(problemsOfSignIn(), ['email', 'key']);
});

test('the program of the product is asked, with the name of the key, and nothing of the question is in an argument', withJiraApp({}, async (app) => {
  const answer = await programOf(app).places();
  assert.deepEqual(answer, { state: 'ok', value: [{ id: JIRA_PLACE, name: 'Bookings', kind: 'jira-project' }], at: '2026-12-25T10:00:00Z' });
  const [{ program, args, input, how }] = app.asked;
  assert.deepEqual([program, args], ['/bin-of-the-person/node', ['/home/person/.claude/plugins/pmo/scripts/jira-task.mjs']]);
  assert.deepEqual(input, { do: 'places', site: SITE, ...SIGN_IN });
  assert.equal(how.cwd, '/home/person', 'not in the folder of the project');
  assert.ok(how.timeoutMs > 160_000, 'the program ends by itself first');
  assert.deepEqual([KEY, PAIR].filter((secret) => JSON.stringify([app.asked, answer]).includes(secret)), []);
}));

test('a task, its steps, the kinds and the rights are read, and what is not known here is dropped', withJiraApp({}, async (app) => {
  const jira = programOf(app);
  const { state, value } = await jira.read(JIRA_TASK);
  assert.deepEqual([state, value.id, value.key, value.source.url, value.fields.state.read], ['ok', JIRA_TASK, 'PRE-70', `https://${SITE}/browse/PRE-70`, 'To Do']);
  assert.deepEqual(problemsOf(value), []);
  assert.deepEqual((await jira.types(JIRA_PLACE)).value, [{ id: '10001', name: 'Task' }]);
  assert.deepEqual((await jira.transitions(JIRA_TASK)).value.offered.map(({ to, needs }) => [to, needs]), [['In Progress', []], ['Done', ['Resolution']]]);
  const rights = (await jira.abilities(JIRA_PLACE)).value;
  assert.deepEqual([rights.account, rights.name, rights.can.state, rights.can.assignee, rights.can.comment, rights.can.merge], [{ provider: 'jira', accountId: ME }, 'Mia', true, false, 'not-known', false]);
}));

test('a record with another id, another address or more in it is never taken as it is', withJiraApp({}, async (app) => {
  const { value } = await programOf(app).read(JIRA_TASK);
  const more = taskFrom({ ...value, secret: 'x', source: { ...value.source, url: 'https://elsewhere.example/x' }, fields: { ...value.fields, sprint: { read: 'x' }, title: { read: 'A', mine: 'B', base: 'A' } } }, JIRA_PLACE);
  assert.deepEqual([more.secret, more.source.url, more.fields.sprint, more.fields.title], [undefined, `https://${SITE}/browse/PRE-70`, undefined, { read: 'A' }]);
  for (const wrong of [null, {}, { ...value, id: `jira:${SITE}/OTHER#PRE-70` }, { ...value, key: 'OTHER-1' }, { ...value, comments: null }, { ...value, readAt: 'today' }, { ...value, fields: {} }]) assert.equal(taskFrom(wrong, JIRA_PLACE), null);
}));

test('no program, no name of a key, no key there and a key that is refused are four different answers', async () => {
  const readWith = async (options) => { const app = await jiraApp(options); try { return [await programOf(app).places(), app.jira.seen.length]; } finally { app.close(); } };
  const refused = (res) => { res.writeHead(401); res.end('{}'); };
  const cases = [
    [{ list: [] }, 'plugin-missing', 0], [{ list: [{ ...INSTALLED, enabled: false }] }, 'plugin-missing', 0], [{ list: [{ ...INSTALLED, id: 'emberdoor-pmo@elsewhere' }] }, 'plugin-missing', 0],
    [{ list: [{ ...INSTALLED, installPath: '/work/orders/pmo' }] }, 'plugin-missing', 0], [{ has: ['node'] }, 'plugin-missing', 0], [{ list: null }, 'claude-silent', 0], [{ has: ['claude'] }, 'node-missing', 0],
    [{ platform: 'win32' }, 'not-on-windows', 0], [{ platform: 'win32', signIn: null }, 'not-on-windows', 0], [{ signIn: null }, 'no-key-name', 0], [{ signIn: { ...SIGN_IN, key: KEY } }, 'no-key-name', 0], [{ faults: { 'GET /myself': refused } }, 'key-refused', 1],
  ];
  for (const [options, detail, calls] of cases) {
    const [answer, seen] = await readWith(options);
    assert.deepEqual([answer.state, whyNotRead(answer), seen], ['not-read', detail, calls], JSON.stringify(options));
  }
  const absent = await jiraApp();
  absent.deps.readKey = async () => ({ ok: false, reason: 'not-signed-in', detail: 'key-not-found' });
  assert.equal(whyNotRead(await programOf(absent).places()), 'key-not-found');
  absent.close();
});

test('the name of a key serves the site that it was given for, and no other that a project names', withJiraApp({ file: fileOf({ site: 'https://other.atlassian.net' }) }, async (app) => {
  assert.deepEqual(why(await programOf(app).places()), ['not-read', 'not-signed-in', 'no-key-name']);
  assert.deepEqual(app.asked, []);
}));

test('only the project of the file is offered, and one that the account does not see is said', async () => {
  const readFor = async (tracker) => { const app = await jiraApp({ file: fileOf(tracker) }); try { return await programOf(app).places(); } finally { app.close(); } };
  assert.equal((await readFor({ project: 'Bookings of ours' })).value.length, 1, 'without the key of a project all are offered');
  assert.deepEqual(why(await readFor({ project: 'OTHER' })), ['not-read', 'not-found-or-no-right', undefined]);
  assert.deepEqual(why(await readFor({ site: 'https://jira.example.com' })), ['not-read', 'unexpected-answer', 'bad-site']);
});

test('an answer that is cut, is not of the interface or never comes is said, with no word of it', async () => {
  const endings = [
    [(a) => ({ ...a, stdout: a.stdout.slice(0, 20) }), 'unexpected-answer'], [(a) => ({ ...a, stdout: '{"state":"ok","value":[{"id":"x"}],"at":"2026-12-25T10:00:00Z"}' }), 'unexpected-answer'],
    [(a) => ({ ...a, code: null, stdout: '', reason: 'timeout' }), 'no-network'], [(a) => ({ ...a, code: null, stdout: '', reason: 'too-much' }), 'too-large'],
    [(a) => ({ ...a, stdout: '{"state":"not-read","reason":"a sentence with invented-key","detail":"another one"}' }), 'unexpected-answer'],
  ];
  for (const [ends, reason] of endings) {
    const app = await jiraApp({ ends });
    const answer = await programOf(app).places();
    app.close();
    assert.deepEqual([answer.state, answer.reason], ['not-read', reason]);
    assert.doesNotMatch(JSON.stringify(answer), /sentence|another one/);
  }
});

/* ---------------------------------------------------------------- lists */

const issue = (n, status = 'To Do') => ({ id: String(n), key: `PRE-${n}`, fields: { summary: `Task ${n}`, description: null, status: { name: status }, assignee: null, labels: [], fixVersions: [], attachment: [] } });
/** Pages by the token that asks for them, for each kind of question. */
const searching = (pages) => ({ 'GET /search/jql': (res, _answer, _req, url) => {
  const page = pages(url.searchParams.get('jql'), url.searchParams.get('nextPageToken'));
  res.writeHead(page.status ?? 200, { 'Content-Type': 'application/json', ...page.headers });
  res.end(JSON.stringify(page.status ? {} : page));
} });
const two = (jql, token) => (token ? { isLast: true, issues: [issue(3)] } : { nextPageToken: 'second', issues: [issue(1), issue(2)] });
async function listed(app, filter = { much: 'recent' }, onPage = async () => {}, stop = never) {
  const pages = [];
  const answer = await programOf(app).list(JIRA_PLACE, filter, async (page) => { pages.push(page); await onPage(page, pages); }, stop);
  return { answer, pages };
}

test('a list is read one page for each run, and each is kept before the next is asked for', withJiraApp({ faults: searching(two) }, async (app) => {
  const runs = [];
  const { answer, pages } = await listed(app, { much: 'recent' }, async () => { runs.push(app.asked.length); await new Promise((r) => { setTimeout(r, 5); }); assert.equal(app.asked.length, runs.at(-1), 'it waits'); });
  assert.deepEqual([answer.state, answer.value.map(({ key }) => key), answer.rest.next, answer.rest.received], ['ok', ['PRE-1', 'PRE-2', 'PRE-3'], null, 3]);
  assert.deepEqual(pages.map(({ tasks, read, entries }) => [tasks.length, read, entries.map(({ kind }) => kind)]), [[2, 2, ['task', 'task']], [1, 3, ['task']]]);
  assert.deepEqual(app.asked.map(({ input }) => [input.pages, input.next, input.filter]), [[1, null, { open: true, days: 90 }], [1, 'second', { open: true, days: 90 }]]);
  const again = await listed(app, { much: 'recent', from: pages[1].from });
  assert.deepEqual(again.answer.value.map(({ key }) => key), ['PRE-3'], 'a page that could not be kept is asked for again');
}));

test('a task that was closed since the last reading is given as outside, and one that is not kept here is not', withJiraApp({ faults: searching((jql) => (jql.includes('statusCategory') ? { isLast: true, issues: [issue(1)] } : { isLast: true, issues: [issue(1), issue(2, 'Done'), issue(9, 'Done')] })) }, async (app) => {
  const known = [1, 2, 4].map((n) => `jira:${JIRA_PLACE}#PRE-${n}`);
  const { answer, pages } = await listed(app, { much: 'recent', known, since: '2026-12-20T10:00:00Z' });
  assert.deepEqual([answer.state, answer.value.length, answer.rest.outside], ['ok', 1, 1]);
  assert.deepEqual(pages[1].entries.map(({ key, kind, task }) => [key, kind, task.fields.state.read]), [['PRE-2', 'outside', 'Done']]);
  assert.deepEqual(app.asked[1].input.filter, { open: false, days: 6 });
  const all = await listed(app, { much: 'all', known, since: '2026-12-20T10:00:00Z' });
  assert.deepEqual([all.pages.length, app.asked.at(-1).input.filter], [1, {}], 'with all of them there is nothing outside');
}));

test('a list that changed while it was read is never whole: it begins again from where nothing is missing', async () => {
  const changes = [(jql, token) => (token ? { isLast: true, issues: [issue(2)] } : { nextPageToken: 'second', issues: [issue(1), issue(2)] }), (jql, token) => (token ? { status: 400 } : { nextPageToken: 'second', issues: [issue(1)] })];
  for (const pages of changes) {
    const app = await jiraApp({ faults: searching(pages) });
    const { answer } = await listed(app);
    app.close();
    assert.deepEqual([answer.state, answer.reason, answer.rest.moved, answer.rest.next], ['partial', 'unexpected-answer', true, { list: 'choice', next: null }]);
  }
});

test('a list that is cut says how far it is and when it can go on, and a stop starts nothing more', async () => {
  const busy = await jiraApp({ faults: searching((jql, token) => (token ? { status: 429, headers: { 'Retry-After': '300' } } : two(jql, token))) });
  const { answer } = await listed(busy);
  busy.close();
  assert.deepEqual([answer.state, answer.reason, answer.value.length, answer.rest.next, answer.rest.until], ['partial', 'too-many-requests', 2, { list: 'choice', next: 'second' }, '2026-12-25T10:05:00Z']);
  const app = await jiraApp({ faults: searching(two) });
  const stop = new AbortController();
  const stopped = await listed(app, { much: 'recent' }, async () => stop.abort(), stop.signal);
  const [runs, unkept] = [app.asked.length, listed(app, { much: 'recent' }, async () => { throw new Error('the disk is full'); })];
  await assert.rejects(unkept, /the disk is full/);
  const gone = await jiraApp({ faults: { 'GET /project/PRE': (res) => { res.writeHead(404); res.end('{}'); } } });
  const none = await listed(gone);
  app.close();
  gone.close();
  assert.deepEqual([stopped.answer.reason, stopped.answer.rest.next, runs], ['stopped', { list: 'choice', next: 'second' }, 1]);
  assert.deepEqual([none.answer.state, none.answer.reason, none.pages.length], ['not-read', 'not-found-or-no-right', 0], 'never an empty list');
});

test('the real program is started and answers, with no key and no network', async () => {
  const app = await jiraApp({ signIn: { ...SIGN_IN, key: 'env:EMBERDOOR_TEST_NOT_THERE' } });
  const script = fileURLToPath(new URL('../../../plugins/emberdoor-pmo/scripts/jira-task.mjs', import.meta.url));
  const started = [];
  // Without a SHELL no login shell is asked, so nothing of this computer is read.
  const startProgram = async (_file, _args, { env, cwd, ...how }) => runProgram(process.execPath, [script], { ...how, cwd: process.cwd(), env: { PATH: '' }, started: (id) => started.push(id) });
  const answer = await createJiraProgram(app.given, { startProgram }).places();
  app.close();
  assert.deepEqual([why(answer), started.length], [['not-read', 'not-signed-in', 'key-not-found'], 1]);
  assert.match(readFileSync(script, 'utf8'), /one on standard output, no arguments/);
});
