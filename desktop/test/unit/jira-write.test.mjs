/** What the app changes on Jira, through the program of the product, against an invented site: shown first, sent once, read back, and never "not sent" without a proof. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createJiraProgram } from '../../src/computer/tasks/jira-program.mjs';
import { detailOf, isJiraChange, TOLD } from '../../src/core/tasks/jira-task.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createWrites } from '../../src/services/tasks/writes.mjs';
import words from '../../src/parts/task/write-words.mjs';
import { ago, INSTALLED, JIRA_PLACE, JIRA_TASK, jiraApp, KEY, ME, PAIR } from '../tasks/jira.mjs';

const MIA = { accountId: ME, name: 'Mia' };
const change = (kind, given, target = JIRA_TASK) => ({ kind, place: JIRA_PLACE, target, with: given, because: '' });
const MOVE = change('state', { transition: '21', from: 'To Do', to: 'In Progress' });
const TAKE = change('assignee', { from: null, to: ME });
const SAY = change('comment', { text: 'First line\nsecond line' });
const MAKE = change('create', { type: '10001', title: 'Export the bookings', text: 'They copy them by hand.' }, null);
const EVERY = [MOVE, TAKE, SAY, MAKE];
const ALLOWED = { 'GET /mypermissions': (res) => { const have = { havePermission: true }; res.writeHead(200); res.end(JSON.stringify({ permissions: { BROWSE_PROJECTS: have, TRANSITION_ISSUES: have, ASSIGN_ISSUES: have, ADD_COMMENTS: have, CREATE_ISSUES: have } })); } };
const how = ({ outcome, reason, detail }) => [outcome, reason, detail];

/** Each test has a Jira of its own, where this account may do everything. */
const withWriter = (options, body) => async () => {
  const app = await jiraApp({ ...options, faults: { ...ALLOWED, ...options.faults } });
  const { writes: writer } = createJiraProgram(app.given, { startProgram: app.startProgram, now: app.now, isRunning: () => false });
  const plan = (given) => writer.plan({ change: given, done: [], task: null, writeId: 'w' });
  const jobOf = async (given, sentAt = null) => { const { calls: [call] } = await plan(given); return { change: given, writeId: 'w-11111111-2222-3333', account: MIA, done: [], call, sentAt }; };
  try { await body({ app, writer, plan, jobOf, write: (job) => writer.write(job, () => {}) }); } finally { app.close(); }
};

test('a plan says from what to what, with the account, and sends nothing', withWriter({}, async ({ app, plan }) => {
  const shown = await Promise.all(EVERY.map(plan));
  assert.deepEqual(shown.map(({ state, account }) => [state, account]), EVERY.map(() => ['ready', MIA]));
  assert.deepEqual(shown.map(({ calls }) => calls), [
    [{ what: 'state', before: 'To Do', after: 'In Progress' }], [{ what: 'assignees', before: null, after: 'Mia' }], [{ what: 'comment', before: null, after: 'First line\nsecond line' }],
    [{ what: 'create', before: null, after: 'Export the bookings', more: [{ name: 'kind', value: 'Task' }, { name: 'text', value: 'They copy them by hand.' }] }],
  ]);
  assert.equal(app.writes(), 0);
}));

test('what cannot be done is said before the person is asked', withWriter({}, async ({ app, plan }) => {
  const whyOf = async (given) => { const { state, reason, detail } = await plan(given); return [state, reason, detail]; };
  const moved = (given) => change('state', { ...MOVE.with, ...given });
  assert.deepEqual(await whyOf(moved({ transition: '99' })), ['no', 'not-allowed', 'not-offered']);
  assert.deepEqual(await whyOf(moved({ to: 'Done' })), ['no', 'changed', 'leads-elsewhere']);
  assert.deepEqual(await whyOf(moved({ transition: '31', to: 'Done' })), ['no', 'not-allowed', 'needs-fields']);
  assert.deepEqual(await whyOf(moved({ from: 'In Progress', to: 'To Do' })), ['no', 'already-so', undefined]);
  assert.deepEqual(await whyOf(moved({ from: 'Blocked' })), ['no', 'changed', 'changed-by-another']);
  assert.deepEqual(await whyOf(change('assignee', { from: 'somebody', to: ME })), ['no', 'changed', 'changed-by-another']);
  assert.deepEqual(await whyOf(change('assignee', { from: ME, to: null })), ['no', 'already-so', undefined]);
  assert.deepEqual(await whyOf(change('create', { ...MAKE.with, type: '7' }, null)), ['no', 'not-allowed', 'no-kind']);
  assert.deepEqual(await whyOf(change('fields', { title: { from: 'a', to: 'b' } })), ['no', 'not-allowed', 'bad-change']);
  app.jira.faults['GET /mypermissions'] = undefined;
  assert.deepEqual(await whyOf(TAKE), ['no', 'no-right', undefined], 'the invented account may not give tasks');
  assert.equal(app.writes(), 0);
}));

test('a change in another form than that of the program is refused here', () => {
  for (const good of EVERY) assert.equal(isJiraChange(good), true, good.kind);
  const wrong = [
    { ...MOVE, target: null }, { ...MOVE, target: `jira:${JIRA_PLACE}#OTHER-1` }, { ...MOVE, target: 'jira:other.atlassian.net/PRE#PRE-70' }, change('state', { from: 'a', to: 'b' }), change('state', { ...MOVE.with, item: null }),
    change('assignee', { from: [], to: [ME] }), change('comment', { text: '' }), change('comment', { text: ' a' }), change('comment', { text: 'a\tb' }), { ...MAKE, target: JIRA_TASK },
    change('create', { ...MAKE.with, title: 'x'.repeat(256) }, null), change('create', { ...MAKE.with, title: 'a\nb' }, null), change('create', { ...MAKE.with, assignee: ME }, null), change('close', { reason: 'completed' }), { ...SAY, with: null },
  ];
  for (const one of wrong) assert.equal(isJiraChange(one), false, JSON.stringify(one));
});

test('each kind is sent once with the name of the key alone, and is done when it was read back', async () => {
  for (const [given, made] of [[MOVE], [TAKE], [SAY, '10010'], [MAKE, 'PRE-71']]) {
    await withWriter({}, async ({ app, writer, jobOf }) => {
      const job = await jobOf(given);
      const programs = [];
      const answer = await writer.write(job, (id) => programs.push(id));
      assert.deepEqual([answer.outcome, answer.readBack, answer.made, app.writes(), programs], ['done', job.call.after, made, 1, [4711]], given.kind);
      const { args, input, how: started } = app.asked.at(-1);
      assert.deepEqual([args.length, input.do, input.accountId, input.key, input.sentAt, started.signal], [1, 'write', ME, 'env:TEST_JIRA_KEY', null, undefined], 'a write is never ended from here');
      assert.doesNotMatch(JSON.stringify([app.asked, answer]), new RegExp(`${KEY}|${PAIR.replace(/[+/=]/g, '.')}`));
    })();
  }
});

test('only when no program was started is it certain that nothing was sent', async () => {
  const cases = [
    [(a) => ({ ...a, stdout: '' }), 'unknown', 'no-answer'], [(a) => ({ ...a, code: null, stdout: '', reason: 'timeout' }), 'unknown', 'no-answer'], [(a) => ({ ...a, code: 2 }), 'unknown', 'no-answer'],
    [(a) => ({ ...a, stdout: a.stdout.replace(ME, 'somebody-else') }), 'unknown', 'no-answer'], [(a) => ({ ...a, code: null, stdout: '', reason: 'ENOENT', program: null }), 'not-sent', 'node-missing'],
    [(a) => ({ ...a, code: 2, stdout: '{"state":"not-read","reason":"not-allowed","detail":"bad-input"}' }), 'not-sent', 'bad-change'],
  ];
  for (const [change_, outcome, detail] of cases) {
    await withWriter({ ends: (a, input) => (input.do === 'write' ? change_(a) : a) }, async ({ jobOf, write }) => {
      const job = await jobOf(MOVE);
      const answer = await write(job);
      assert.deepEqual([answer.outcome, answer.detail], [outcome, detail]);
      const again = await write({ ...job, sentAt: ago(1) });
      assert.equal(again.outcome, 'unknown', 'of an attempt before this one that proves nothing');
    })();
  }
});

test('a look only reads: it finds what arrived, proves a state that did not after five minutes, and a new task never', withWriter({}, async ({ app, writer, jobOf, write }) => {
  const [move, make] = [await jobOf(MOVE), await jobOf(MAKE)];
  assert.deepEqual(how(await writer.look({ ...move, sentAt: ago(1) })), ['unknown', 'no-network', 'too-early']);
  assert.deepEqual(how(await writer.look({ ...move, sentAt: ago(6) })), ['not-sent', 'no-network', 'did-not-happen']);
  assert.deepEqual(how(await writer.look({ ...make, sentAt: ago(6) })), ['unknown', 'unexpected-answer', 'list-may-lag']);
  assert.equal(app.writes(), 0);
  assert.equal((await write(make)).made, 'PRE-71');
  const found = await writer.look({ ...make, sentAt: ago(1) });
  assert.deepEqual([found.outcome, found.made], ['done', 'PRE-71']);
  assert.equal(app.writes(), 1);
}));

test('without the plugin a write is not sent and a look does not know', withWriter({}, async ({ app, writer, jobOf }) => {
  const job = await jobOf(MOVE);
  const other = createJiraProgram({ ...app.given, dataStore: { read: async () => ({ content: null }) } }, { startProgram: app.startProgram }).writes;
  assert.deepEqual(how(await other.write(job, () => {})), ['not-sent', 'not-signed-in', 'no-key-name']);
  assert.deepEqual(how(await other.look({ ...job, sentAt: ago(6) })), ['unknown', 'not-signed-in', 'no-key-name']);
  assert.equal(INSTALLED.enabled && writer.provider, 'jira');
}));

test('the whole path: shown, asked, sent, no answer, that task waits, and a look finds the comment by its mark', async () => {
  const app = await jiraApp({ faults: ALLOWED });
  let isLost = true;
  const startProgram = async (...given) => { const ended = await app.startProgram(...given); return isLost && given[2].input.includes('"do":"write"') ? { ...ended, code: null, stdout: '', reason: 'timeout' } : ended; };
  const jiraProgram = createJiraProgram(app.given, { startProgram, now: app.now, isRunning: () => false });
  const history = createHistory({ dataStore: app.memory.store, now: app.now });
  const dialogs = [];
  const writes = createWrites({ dataStore: app.memory.store, askToConfirm: async (dialog) => { dialogs.push(dialog); return true; }, jiraProgram, tasks: { history }, now: app.now });
  const press = async (given) => { const { preview, ...no } = await writes.prepare(given); return preview ? writes.send(preview.id) : no; };
  const lost = await press(SAY);
  assert.deepEqual([lost.outcome, lost.account, (await press(MOVE)).detail], ['unknown', 'Mia', 'one-is-unknown']);
  assert.deepEqual(dialogs[0].lines[0], ['confirm.task.write.account', { account: 'Mia', platform: 'Jira' }]);
  const seen = await writes.look(lost.writeId);
  assert.deepEqual([seen.outcome, seen.calls[0].made, app.writes()], ['done', '10010', 1]);
  isLost = false;
  const done = await press(MAKE);
  assert.deepEqual([done.outcome, done.calls[0].what, done.calls[0].made, (await press(MOVE)).outcome], ['done', 'create', 'PRE-71', 'done']);
  const all = JSON.stringify(await Promise.all(['writes', 'history'].map((name) => app.memory.store.list(name))));
  assert.doesNotMatch(all, new RegExp(KEY));
  app.close();
});

/** Those of which the reason says enough: the app has no sentence of its own for them. */
const REASON_SAYS_IT = ['already-so', 'answer-too-large', 'cannot-browse', 'comments-not-in-order', 'comments-too-large', 'did-not-happen', 'history-not-read', 'jira-left-some-out', 'malformed', 'more-to-read', 'redirect', 'task-too-large', 'time-limit', 'tls-off', 'too-many-pages'];
test('every detail that the program can say is known here, and each that is shown has a sentence in both languages', () => {
  const source = ['jira-task.mjs', 'lib/jira-calls.mjs', 'lib/jira-key.mjs'].map((name) => readFileSync(new URL(`../../../plugins/emberdoor-pmo/scripts/${name}`, import.meta.url), 'utf8')).join('\n');
  const said = [...source.matchAll(/\b(?:no|refuse)\('[a-z-]+', '([a-z-]+)'|\bdetail: '([a-z-]+)'|^ {2}'([a-z-]+)': '[A-Z]/gm)].map((found) => found.slice(1).find(Boolean));
  assert.ok(new Set(said).size > 30, String(new Set(said).size));
  assert.deepEqual([...new Set(said)].filter((detail) => detailOf(detail) === null && !REASON_SAYS_IT.includes(detail)), []);
  const shown = [...new Set([...said.map(detailOf).filter(Boolean), ...TOLD.filter((one) => one !== 'bad-site')])];
  for (const language of ['en', 'it']) assert.deepEqual(shown.filter((detail) => !(`task.write.detail.${detail}` in words[language])), []);
});
