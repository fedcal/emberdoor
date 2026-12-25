/** What the app changes on GitHub, against an invented one: sent once, read back, and "nothing arrived" only with a proof (T32). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGithubWrite } from '../../src/computer/tasks/github-write.mjs';
import { carriesKey, isGithubChange } from '../../src/core/tasks/github-write-paths.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createWrites } from '../../src/services/tasks/writes.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { createGithub, givenOf, PLACE, PLANTED, sha, TASK, USERS } from '../tasks/github.mjs';

const MINUTE = 60_000;
const ME = { accountId: '583231', name: 'octocat' };
const change = (kind, given, target = TASK) => ({ kind, place: PLACE, target, with: given });
const CLOSE = change('state', { item: null, from: 'open', to: 'closed' });
const MOVE = change('state', { item: 'PVTI_1', from: 'To do', to: 'Doing' });
const SAY = change('comment', { text: 'Looks good.\n  Thanks' });
const GIVE = change('assignee', { from: ['11'], to: ['12', '583231'] });
const EDIT = change('fields', { title: { from: 'Task 70', to: 'Export' }, text: { from: 'First\nsecond', to: '' }, labels: { from: ['bug'], to: ['ui', 'a, b'] } });
const MAKE = change('create', { title: 'Import', text: 'By hand', project: { id: 'PVT_1', status: 'Doing' } }, null);
const BRANCH = change('branch', { commit: sha('b') }, 'work/70-export');
const COMMIT = change('commit', { commit: sha('c'), expected: null, base: sha('a') }, 'analysis/70');

function setup({ git } = {}) {
  const github = createGithub();
  const writer = createGithubWrite(givenOf(), { startProgram: github.startProgram, now: () => new Date(github.clock.at), wait: async () => {}, ...(git ? { git } : {}) });
  const plan = (given, done = [], task = null) => writer.plan({ change: given, done, task, writeId: 'w' });
  const jobOf = async (given, more = {}) => { const { calls: [call] } = await plan(given, more.done ?? [], more.task ?? TASK); return { change: given, writeId: 'w', account: ME, done: [], call, sentAt: null, ...more }; };
  const attempt = (job, at = github.clock.at) => ({ ...job, sentAt: { first: new Date(at).toISOString(), last: new Date(at).toISOString() } });
  return { github, writer, plan, jobOf, attempt, write: (job) => writer.write(job, () => {}) };
}
const why = ({ state, reason, detail }) => [state, reason, detail];
const how = ({ outcome, reason, detail }) => [outcome, reason, detail];

test('a plan says from what to what, with the account, and changes nothing', async () => {
  const s = setup();
  const callsOf = async (given) => { const { state, account, calls } = await s.plan(given, [], TASK); assert.deepEqual([state, account], ['ready', ME]); return calls.map(({ what, before, after, more }) => [what, before, after, ...(more ? [more] : [])]); };
  assert.deepEqual(await callsOf(CLOSE), [['state', 'open', 'closed']]);
  assert.deepEqual(await callsOf(MOVE), [['state', 'To do', 'Doing']]);
  assert.deepEqual(await callsOf(SAY), [['comment', null, 'Looks good.\n  Thanks']]);
  assert.deepEqual(await callsOf(GIVE), [['assignees', 'anna', 'bianca\noctocat']]);
  assert.deepEqual(await callsOf(EDIT), [['title', 'Task 70', 'Export'], ['text', 'First\nsecond', ''], ['labels', 'bug', 'a, b\nui']]);
  assert.deepEqual(await callsOf(change('close', { reason: 'not_planned' })), [['state', 'open', 'closed: not_planned']]);
  assert.deepEqual(await callsOf(MAKE), [['issue', null, 'Import', [{ name: 'text', value: 'By hand' }]], ['project', null, 'Orders'], ['status', null, 'Doing']]);
  assert.deepEqual(await callsOf(BRANCH), [['branch', null, sha('b')]]);
  assert.deepEqual(s.github.sent, []);
});

test('each kind is sent once, by the program of the person, with its content in the body, and is done when it was read back', async () => {
  for (const given of [CLOSE, MOVE, SAY, GIVE, change('close', { reason: 'completed' }), BRANCH]) {
    const s = setup();
    const job = await s.jobOf(given);
    const answer = await s.write(job);
    assert.deepEqual([answer.outcome, answer.readBack, s.github.sent.length], ['done', job.call.after, 1], given.kind);
    const sent = s.github.asked.find(({ isChange }) => isChange);
    assert.equal(sent.file, '/bin-of-the-person/gh');
    assert.deepEqual(sent.args.slice(-3, -1), ['--input', '-'], 'the content is in no argument, which other programs can read');
    assert.ok(!sent.args.some((word) => word.includes('Looks good')));
  }
  const s = setup();
  await s.write(await s.jobOf(EDIT));
  assert.deepEqual(s.github.sent, [['PATCH', `repos/${PLACE}/issues/70`, { title: 'Export' }]], 'one field for each call');
});

test('a new task goes through its three calls, each one on what the one before made', async () => {
  const s = setup();
  s.github.firstStatus = 'To do';
  const done = [];
  for (const what of ['issue', 'project', 'status']) {
    const job = await s.jobOf(MAKE, { done: [...done] });
    assert.equal(job.call.what, what);
    const { outcome, made } = await s.write(job);
    assert.equal(outcome, 'done', what);
    done.push({ ...job.call, outcome, ...(made ? { made } : {}) });
  }
  assert.deepEqual([done[0].made, done[1].made, s.github.sent.length], ['74', 'PVTI_74', 3]);
  assert.deepEqual([s.github.issues.get(74).body, s.github.items.at(-1).status], ['By hand', 'Doing'], 'also when the Project gives a first status by itself');
});

test('what has no right, no place or no sense is refused before anybody is asked', async () => {
  const cases = [
    [CLOSE, (g) => { g.issue70().state = 'closed'; }, ['no', 'already-so', undefined]],
    [MOVE, (g) => { g.items[0].status = 'Done'; }, ['no', 'changed', 'changed-by-another']],
    [MOVE, (g) => { g.items[0].number = 9; }, ['no', 'changed', 'other-item']],
    [MOVE, (g) => { g.project.closed = true; }, ['no', 'not-allowed', 'project-closed']],
    [MOVE, (g) => { g.project.viewerCanUpdate = false; }, ['no', 'no-right', 'project-scope']],
    [MOVE, (g) => { g.project.options = [{ id: 'x', name: 'Doing' }, { id: 'y', name: 'Doing' }]; }, ['no', 'not-allowed', 'no-status']],
    [MOVE, (g) => { g.project.options = null; }, ['no', 'not-allowed', 'no-status']],
    [change('state', { item: null, from: 'open', to: 'Done' }), () => {}, ['no', 'not-allowed', 'no-status']],
    [change('state', { item: 'PVTI_9', from: 'To do', to: 'Doing' }), () => {}, ['no', 'not-found-or-no-right', undefined]],
    [change('comment', { text: 'x' }, `github:${PLACE}#71`), () => {}, ['no', 'not-allowed', 'not-an-issue']],
    [change('comment', { text: 'x' }, `github:${PLACE}#99`), () => {}, ['no', 'not-found-or-no-right', undefined]],
    [SAY, (g) => { g.repository.full_name = 'example/new-name'; }, ['no', 'changed', 'moved']],
    [SAY, (g) => { g.issue70().repository_url = 'https://api.github.com/repos/example/other'; }, ['no', 'changed', 'moved']],
    [SAY, (g) => { g.repository.archived = true; }, ['no', 'not-allowed', 'archived']],
    [GIVE, (g) => { Object.assign(g.repository.permissions, { push: false, triage: false }); }, ['no', 'no-right', 'needs-triage']],
    [EDIT, (g) => { Object.assign(g.repository.permissions, { push: false, triage: false }); }, ['no', 'no-right', 'needs-triage']],
    [change('assignee', { from: ['11'], to: ['13'] }), () => {}, ['no', 'not-allowed', 'cannot-be-assigned']],
    [change('assignee', { from: ['11'], to: ['99'] }), () => {}, ['no', 'not-found-or-no-right', undefined]],
    [change('assignee', { from: ['12'], to: [] }), () => {}, ['no', 'changed', 'changed-by-another']],
    [change('assignee', { from: [], to: ['11'] }), () => {}, ['no', 'already-so', undefined]],
    [change('fields', { labels: { from: ['bug'], to: ['new'] } }), () => {}, ['no', 'not-allowed', 'no-label']],
    [change('fields', { labels: { from: ['bug'], to: ['UI'] } }), (g) => { g.labelIs = 'ui'; }, ['no', 'not-allowed', 'no-label']],
    [change('fields', { title: { from: 'x', to: 'y' } }), () => {}, ['no', 'changed', 'changed-by-another']],
    [change('fields', { title: { from: 'x', to: 'Task 70' } }), () => {}, ['no', 'already-so', undefined]],
    [change('close', { reason: 'completed' }), (g) => { g.issue70().state = 'closed'; }, ['no', 'already-so', undefined]],
    [MAKE, (g) => { g.repository.has_issues = false; }, ['no', 'not-allowed', 'no-issues']],
    [MAKE, (g) => { g.project.closed = true; }, ['no', 'not-allowed', 'project-closed']],
    [BRANCH, (g) => { g.branches.set('work/70-export', sha('b')); }, ['no', 'already-so', undefined]],
    [BRANCH, (g) => { g.branches.set('work/70-export', sha('a')); }, ['no', 'changed', 'branch-is-there']],
    [BRANCH, (g) => { g.commits.length = 0; }, ['no', 'not-allowed', 'no-commit']],
    [BRANCH, (g) => { g.repository.permissions.push = false; }, ['no', 'no-right', 'needs-push']],
    [BRANCH, (g) => { g.repository.default_branch = 'work/70-export'; }, ['no', 'not-allowed', 'default-branch']],
    [change('branch', { commit: sha('b') }, 'work/170'), () => {}, ['no', 'not-allowed', 'not-of-the-task']],
  ];
  for (const [given, prepare, expected] of cases) {
    const s = setup();
    prepare(s.github);
    assert.deepEqual(why(await s.plan(given, [], TASK)), expected, JSON.stringify([given, expected]));
    assert.deepEqual(s.github.sent, []);
  }
  assert.deepEqual(why(await setup().plan(BRANCH)), ['no', 'not-allowed', 'not-of-the-task'], 'nor without a task');
});

test('a call that has no clear answer is unknown, whether it arrived or not, and nothing of the errors is kept', async () => {
  const cases = { 'lost-before': ['unknown', 'no-network', 'no-answer'], 'lost-after': ['unknown', 'no-network', 'no-answer'], 'cut-after': ['unknown', 'unexpected-answer', undefined], 'trouble-after': ['unknown', 'unexpected-answer', undefined], refused: ['refused', 'not-allowed', 'platform-refused'], forbidden: ['refused', 'no-right', undefined], limited: ['refused', 'too-many-requests', undefined], 'signed-out': ['not-sent', 'not-signed-in', undefined], 'not-started': ['not-sent', 'program-missing', undefined] };
  for (const [fate, expected] of Object.entries(cases)) for (const given of [SAY, CLOSE]) {
    const s = setup();
    const job = await s.jobOf(given);
    s.github.fate = fate;
    const answer = await s.write(job);
    assert.deepEqual(how(answer), expected, fate);
    assert.equal(s.github.sent.length, 1, 'never a second time');
    assert.ok(!JSON.stringify(answer).includes(PLANTED));
  }
});

test('GraphQL says yes to a refusal too: only a known kind of error is a no', async () => {
  for (const [errors, expected] of [[[{ type: 'INSUFFICIENT_SCOPES', message: PLANTED }], ['refused', 'no-right', 'project-scope']], [[{ type: 'FORBIDDEN' }], ['refused', 'no-right', undefined]], [[{ message: PLANTED }], ['unknown', 'unexpected-answer', undefined]], [[{ type: 'FORBIDDEN' }, { type: 'NEW' }], ['unknown', 'unexpected-answer', undefined]]]) {
    const s = setup();
    const job = await s.jobOf(MOVE);
    s.github.graphErrors = errors;
    assert.deepEqual(how(await s.write(job)), expected);
  }
});

test('a yes that did nothing, or something else, is not done', async () => {
  const s = setup();
  const job = await s.jobOf(GIVE);
  s.github.drops = true;
  assert.deepEqual(how(await s.write(job)), ['unknown', 'changed', 'read-back-differs'], 'GitHub drops people without a word when somebody has no right');
  const edited = setup();
  const say = await edited.jobOf(SAY);
  edited.github.before = (path) => { if (path.includes('issues/comments/')) edited.github.comments[0].body = 'Other'; };
  const answer = await edited.write(say);
  assert.deepEqual([...how(answer), answer.made], ['unknown', 'changed', 'read-back-differs', '900']);
});

test('the account that wrote is the one of the dialog, before the call and after it', async () => {
  const s = setup();
  const job = await s.jobOf(SAY);
  s.github.me = USERS.anna;
  assert.deepEqual([...how(await s.write(job)), s.github.sent.length], ['not-sent', 'changed', 'other-account', 0]);
  const during = setup();
  const next = await during.jobOf(SAY);
  during.github.before = () => { if (during.github.asked.filter(({ args }) => args.at(-1) === 'user').length === 3) during.github.me = USERS.anna; };
  assert.deepEqual([...how(await during.write(next)), during.github.sent.length], ['unknown', 'changed', 'other-account', 1]);
});

test('right before the call the thing is read again: changed, already so, too late or with another clock, nothing is sent', async () => {
  const s = setup();
  const job = await s.jobOf(CLOSE);
  s.github.issue70().state = 'closed';
  const answer = await s.write(job);
  assert.deepEqual([...how(answer), s.github.sent.length], ['done', undefined, 'by-anybody', 0]);
  const other = setup();
  const title = await other.jobOf(EDIT);
  other.github.issue70().title = 'Of somebody else';
  assert.deepEqual([...how(await other.write(title)), other.github.sent.length], ['not-sent', 'changed', 'changed-by-another', 0]);
  const late = setup();
  const slow = await late.jobOf(CLOSE);
  late.github.before = () => { late.clock = late.github.clock.at += MINUTE; };
  assert.deepEqual([...how(await late.write(slow)), late.github.sent.length], ['not-sent', 'stopped', 'too-late', 0]);
  const apart = setup();
  const skewed = await apart.jobOf(CLOSE);
  apart.github.skew = -2 * MINUTE;
  assert.deepEqual([...how(await apart.write(skewed)), apart.github.sent.length], ['not-sent', 'unexpected-answer', 'clocks-differ', 0]);
});

test('a look finds what arrived, and says that a value did not only when nobody can have touched it since', async () => {
  const arrived = setup();
  const job = arrived.attempt(await arrived.jobOf(CLOSE));
  arrived.github.fate = 'lost-after';
  await arrived.write(job);
  const found = await arrived.writer.look(job);
  assert.deepEqual([...how(found), found.readBack], ['done', undefined, 'by-anybody', 'closed']);

  for (const [given, touch] of [[CLOSE, (g) => { g.issue70().updated_at = g.at(); }], [MOVE, (g) => { g.items[0].updatedAt = g.at(); }]]) {
    const s = setup();
    const lost = s.attempt(await s.jobOf(given));
    s.github.fate = 'lost-before';
    await s.write(lost);
    assert.deepEqual(how(await s.writer.look(lost)), ['unknown', 'no-network', 'too-early']);
    s.github.clock.at += 6 * MINUTE;
    assert.deepEqual(how(await s.writer.look(lost)), ['not-sent', 'no-network', 'did-not-happen']);
    s.github.skew = 5 * MINUTE;
    assert.deepEqual(how(await s.writer.look(lost)), ['unknown', 'unexpected-answer', 'clocks-differ']);
    s.github.skew = 0;
    touch(s.github);
    assert.deepEqual(how(await s.writer.look(lost)), ['unknown', 'changed', 'changed-since']);
    assert.equal(s.github.sent.length, 1, 'a look sends nothing');
  }
  const other = setup();
  const title = other.attempt(await other.jobOf(EDIT));
  other.github.issue70().title = 'Of somebody else';
  assert.deepEqual(how(await other.writer.look(title)), ['unknown', 'changed', 'changed-by-another']);
});

test('a comment whose number nobody told is only one that may be ours, and those of others are not', async () => {
  const s = setup();
  const job = s.attempt(await s.jobOf(SAY));
  s.github.fate = 'lost-after';
  await s.write(job);
  const found = await s.writer.look(job);
  assert.deepEqual([...how(found), found.made, found.candidates], ['unknown', 'unexpected-answer', 'may-be-ours', undefined, ['900']]);

  const lost = setup();
  const again = lost.attempt(await lost.jobOf(SAY));
  const comment = (user, body) => lost.github.comments.push({ id: 1, user, body, created_at: lost.github.at() });
  comment(USERS.anna, 'Looks good.\n  Thanks');
  lost.github.clock.at += 6 * MINUTE;
  assert.deepEqual(how(await lost.writer.look(again)), ['unknown', 'no-network', 'not-seen'], 'the same words of somebody else are not it, and one that is not there may have been deleted');
  comment(USERS.octocat, 'Something else');
  assert.deepEqual(how(await lost.writer.look(again)), ['unknown', 'unexpected-answer', 'may-be-ours']);
  lost.github.comments.length = 0;
  for (let i = 0; i < 100; i += 1) comment(USERS.anna, 'x');
  assert.deepEqual(how(await lost.writer.look(again)), ['unknown', 'unexpected-answer', 'too-many']);
});

test('what GitHub answered with a number did arrive: it is looked for by that number, and never called not sent', async () => {
  const s = setup();
  const job = s.attempt(await s.jobOf(SAY));
  s.github.before = () => { if (s.github.comments.length > 0) s.github.me = USERS.anna; };
  const first = await s.write(job);
  assert.deepEqual([...how(first), first.made], ['unknown', 'changed', 'other-account', '900']);
  s.github.before = () => {};
  const known = { ...job, call: { ...job.call, made: first.made } };
  s.github.clock.at += 6 * MINUTE;
  assert.deepEqual(how(await s.writer.look(known)), ['unknown', 'changed', 'other-account'], 'who looks is another account');
  s.github.me = USERS.octocat;
  s.github.comments[0].user = USERS.anna;
  assert.deepEqual(how(await s.writer.look(known)), ['unknown', 'changed', 'other-account'], 'or who wrote it is');
  s.github.comments[0].user = USERS.octocat;
  assert.deepEqual((({ outcome, detail, made, readBack }) => [outcome, detail, made, readBack])(await s.writer.look(known)), ['done', undefined, '900', job.call.after]);
  s.github.comments[0].body = 'Other';
  assert.deepEqual(how(await s.writer.look(known)), ['unknown', 'changed', 'read-back-differs']);
  s.github.comments.length = 0;
  assert.deepEqual(how(await s.writer.look(known)), ['unknown', 'not-found-or-no-right', undefined], 'deleted since');
  const make = setup();
  const task = make.attempt(await make.jobOf(MAKE));
  await make.write(task);
  make.github.lags = true;
  assert.equal((await make.writer.look({ ...task, call: { ...task.call, made: '74' } })).outcome, 'done', 'a new task too, also when the list does not have it');
});

test('a branch, a commit and a place in a Project that are not there may have been there: a look never says they were not sent', async () => {
  const inProject = async (s) => { const done = [{ what: 'issue', before: null, after: 'Import', outcome: 'done', made: '74' }]; s.github.issues.set(74, s.github.issue(74, { title: 'Import' })); return s.jobOf(MAKE, { done }); };
  const git = { between: async () => ({ ok: true, commits: 1, authors: 'a', message: 'm', difference: '+a' }), push: async () => ({ arrived: 'unknown', reason: 'no-network' }) };
  for (const [name, jobIn, hide] of [
    ['commit', (s) => s.jobOf(COMMIT), () => {}],
    ['branch', (s) => s.jobOf(BRANCH), (g) => { g.branches.clear(); }],
    ['project', inProject, (g) => { g.items.length = 0; }],
  ]) {
    const s = setup({ git });
    const job = s.attempt(await jobIn(s));
    assert.equal(job.call.what, name);
    s.github.fate = 'lost-after';
    await s.write(job);
    hide(s.github);
    assert.deepEqual(how(await s.writer.look(job)), ['unknown', 'no-network', 'too-early'], name);
    s.github.clock.at += 6 * MINUTE;
    assert.deepEqual(how(await s.writer.look(job)), ['unknown', 'no-network', 'not-seen'], name);
  }
});

test('a look is made by the account that wrote, and says nothing when it cannot know who looks', async () => {
  const s = setup();
  const job = s.attempt(await s.jobOf(CLOSE));
  s.github.clock.at += 6 * MINUTE;
  s.github.me = USERS.anna;
  assert.deepEqual(how(await s.writer.look(job)), ['unknown', 'changed', 'other-account']);
  s.github.me = { id: 'x' };
  assert.deepEqual(how(await s.writer.look(job)), ['unknown', 'unexpected-answer', undefined]);
  s.github.me = USERS.octocat;
  assert.deepEqual(how(await s.writer.look(job)), ['not-sent', 'no-network', 'did-not-happen']);
});

test('a new task stays unknown for ever, and those with its title are said', async () => {
  const s = setup();
  const job = s.attempt(await s.jobOf(MAKE));
  s.github.fate = 'lost-after';
  await s.write(job);
  s.github.lags = true;
  s.github.clock.at += 60 * MINUTE;
  assert.deepEqual(how(await s.writer.look(job)), ['unknown', 'unexpected-answer', 'list-may-lag']);
  s.github.lags = false;
  s.github.issues.set(80, { ...s.github.issues.get(74), number: 80, body: 'Other' });
  s.github.issues.set(81, { ...s.github.issues.get(74), number: 81, user: USERS.anna });
  const found = await s.writer.look(job);
  assert.deepEqual([...how(found), found.made, found.candidates], ['unknown', 'unexpected-answer', 'may-be-ours', undefined, ['74', '80']]);
});

test('a commit goes out through git with what the dialog said, and its lines are in the plan', async () => {
  const pushes = [];
  const git = { between: async (asked) => ({ ok: true, commits: 1, authors: 'octocat', message: 'Analysis', difference: `+${asked.from[0]}` }), push: async (given, started) => { pushes.push(given); started(8); return s.answer(); } };
  const s = setup({ git });
  const job = await s.jobOf(COMMIT);
  assert.deepEqual(job.call, { what: 'commit', before: null, after: sha('c'), more: [{ name: 'message', value: 'Analysis' }, { name: 'author', value: 'octocat' }, { name: 'commits', value: '1' }, { name: 'files', value: '+a' }] });
  s.answer = () => { s.github.branches.set('analysis/70', sha('c')); return { arrived: 'yes' }; };
  assert.equal((await s.write(job)).outcome, 'done');
  assert.deepEqual(pushes, [{ project: '/work/orders', place: PLACE, login: 'octocat', branch: 'analysis/70', commit: sha('c'), expected: null, base: sha('a') }]);
  assert.deepEqual(why(await s.plan(COMMIT, [], TASK)), ['no', 'already-so', undefined]);
  const next = { ...COMMIT, with: { commit: sha('d'), expected: sha('c'), base: null } };
  const second = await s.jobOf(next);
  s.answer = () => ({ arrived: 'refused', reason: 'not-allowed', detail: 'needs-signature' });
  assert.deepEqual(how(await s.write(second)), ['refused', 'not-allowed', 'needs-signature']);
  s.github.branches.set('analysis/70', sha('e'));
  assert.deepEqual(why(await s.plan(next, [], TASK)), ['no', 'changed', 'changed-by-another']);
  assert.deepEqual(why(await s.plan(COMMIT, [], TASK)), ['no', 'changed', 'branch-is-there']);
  s.github.branches.delete('analysis/70');
  assert.deepEqual(why(await s.plan({ ...COMMIT, with: { commit: sha('d'), expected: null, base: sha('f') } }, [], TASK)), ['no', 'not-allowed', 'no-commit']);
});

test('only a change of the closed form is one, and a branch is of the task only when its key is a whole word of the name', () => {
  for (const good of [CLOSE, MOVE, SAY, GIVE, EDIT, MAKE, BRANCH, COMMIT]) assert.equal(isGithubChange(good), true, good.kind);
  const wrong = [
    { ...SAY, with: { text: ' ' } }, { ...SAY, with: { text: 'a\u0000' } }, { ...SAY, with: { text: 'a', more: 1 } }, { ...SAY, with: {} }, { ...SAY, target: null }, { ...SAY, target: `github:${PLACE}#0` }, { ...SAY, target: 'github:example/other#70' },
    { ...EDIT, with: {} }, { ...EDIT, with: { title: { from: 'a', to: ' b' } } }, { ...EDIT, with: { title: { to: 'b' } } }, { ...EDIT, with: { state: { from: 'a', to: 'b' } } },
    { ...GIVE, with: { from: [], to: ['anna'] } }, { ...GIVE, with: { from: [], to: ['1', '1'] } }, { ...MAKE, target: TASK }, { ...MAKE, with: { title: 'x', text: '', project: { id: 'a b', status: null } } },
    { ...BRANCH, with: { commit: 'main' } }, ...['-x/70', 'a/../70', '70.lock', 'a//70', '70/', '/70', 'a b/70', '@{70}', 'refs\n70'].map((target) => ({ ...BRANCH, target })),
    { ...COMMIT, with: { commit: sha('c'), expected: null, base: null } }, { ...COMMIT, with: { commit: sha('c'), expected: sha('a'), base: sha('a') } }, { ...SAY, kind: 'merge' },
  ];
  for (const one of wrong) assert.equal(isGithubChange(one), false, JSON.stringify(one));
  assert.deepEqual(['work/70', '70-export', 'work/70-x/y', 'work/170', 'work/700', 'work-70', 'v70'].map((name) => carriesKey(name, TASK)), [true, true, true, false, false, false, false]);
});

test('the whole path over the invented GitHub: no answer, that task stops, a look says what may be it, a person lets it go, and it is there once', async () => {
  const { github, writer } = setup();
  const memory = createMemoryStore();
  const now = () => new Date(github.clock.at);
  const history = createHistory({ dataStore: memory.store, now });
  const dialogs = [];
  const writes = createWrites({ dataStore: memory.store, askToConfirm: async (dialog) => { dialogs.push(dialog); return true; }, githubWrite: writer, tasks: { history }, now });
  const press = async (given, about) => { const { preview, ...no } = await writes.prepare(given, about); return preview ? writes.send(preview.id) : no; };
  github.fate = 'lost-after';
  const lost = await press(SAY);
  assert.deepEqual([lost.outcome, (await press(CLOSE)).detail], ['unknown', 'one-is-unknown']);
  assert.deepEqual((await writes.look(lost.writeId)).calls[0].candidates, ['900']);
  github.clock.at += 6 * MINUTE;
  assert.equal(await writes.letGo(lost.writeId), 'let-go');
  assert.equal((await press(BRANCH, { task: TASK })).outcome, 'done', 'a branch knows its task from who asks');
  assert.equal((await press(BRANCH, { task: `github:${PLACE}#7` })).detail, 'not-of-the-task');
  assert.deepEqual([github.comments.length, github.sent.length, dialogs.length], [1, 2, 3]);
  assert.deepEqual(dialogs[0].lines[0], ['confirm.task.write.account', { account: 'octocat', platform: 'GitHub' }]);
  assert.ok(!JSON.stringify([lost, await history.read(TASK), await writes.open()]).includes(PLANTED));
});
