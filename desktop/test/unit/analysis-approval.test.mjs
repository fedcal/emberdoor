/** The answers to an analysis: their files, on a real repository with its platform beside it, and the service that judges and gives them. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { createApprovalFiles } from '../../src/computer/tasks/approval-files.mjs';
import { dialogOf } from '../../src/core/tasks/write-dialog.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { createApproved } from '../../src/services/engine/approved.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { approvalsWorld, LUCA, MARTA, NOW, withTable } from '../tasks/approvals.mjs';
import { taskFrom } from '../tasks/platform.mjs';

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

const last = (world) => JSON.parse(world.there.at(-1));
const keysOf = ({ title, lines, button }) => [title, ...lines, button].map(([key]) => key.replace('confirm.analysisApproval.', ''));
const LOCAL = () => taskFrom({ provider: 'local', place: '', sourceId: 'LOCAL-t7kq2m' });

describe('a yes', () => {
  test('is for the version that was read, after a dialog, and lets the development begin', async () => {
    const world = approvalsWorld();
    assert.deepEqual([(await world.step()).step, (await world.step()).action], ['analysis-ready', 'analysisApproval']);
    assert.deepEqual(await world.approve(), { outcome: 'done' });
    assert.deepEqual(keysOf(world.dialogs[0]), ['yes', 'what', 'who', 'yes.there', 'stated', 'yes.do']);
    const { subject, by, answer, ownWork, enforcement, at } = last(world);
    assert.deepEqual([subject.id, subject.version, by, answer, ownWork, enforcement, at], ['70', 1, MARTA, 'yes', false, 'stated', NOW]);
    assert.equal((await world.step()).step, 'in-development');
    assert.deepEqual(await world.approve(), { outcome: 'refused', reason: 'already' });
  });

  test('opens the phases of the engine for the file that it was written in, and for no other', async () => {
    const world = approvalsWorld();
    await world.approve();
    const { file } = (await world.of()).at(-1);
    const [digest, answer] = [createDigest(), world.there.at(-1)];
    assert.equal(file, `${FOLDER}/1.json`);
    const holds = (approval, documents = [digest.sha256(world.versions[0].text)]) => createApproved(world.facts, async () => ({ documents, approval: answer }))({ taskId: world.task.id, folder: '/w', approval });
    assert.deepEqual([await holds(file), await holds(`${FOLDER}/2.json`), await holds(file, [digest.sha256('another')])], [true, false, false]);
    // A valid yes to something else after it does not take its place.
    world.add({ subject: { kind: 'trial', id: '0.3.6', version: 1, commit: 'a'.repeat(40) } });
    assert.equal(await holds(file), true);
    await world.withdraw();
    assert.equal(await holds(file), false);
  });

  test('nothing is written without the dialog, nor when something changed under it', async () => {
    const changes = [['no', (w) => { w.agreed = false; }, 'cancelled'], ['another version', (w) => { w.onAsk = () => w.save(whole({ risks: 'Newer.' })); }, 'changed'],
      ['a list without them', (w) => { w.onAsk = () => { w.rules = { ...w.rules, text: w.rules.text.replace(/"analysis":\[.*?\]/, '"analysis":[]') }; }; }, 'nobody'],
      ['a list that is not there any more', (w) => { w.onAsk = () => { w.rules = { state: 'not-fetched' }; }; }, 'rules-not-read'], ['another text on the platform', (w) => { w.onAsk = () => { w.platformTask = taskFrom({ text: 'Another.' }); }; }, 'task-changed'], ['another account', (w) => { w.onAsk = () => { w.me = LUCA; }; }, 'not-on-the-list']];
    for (const [what, change, reason] of changes) {
      const world = approvalsWorld();
      change(world);
      const said = await world.approve();
      assert.equal(said.reason ?? said.outcome, reason, what);
      assert.deepEqual([world.dialogs.length, world.here, world.there], [1, [], []], what);
    }
  });

  test('is not asked for when something stops it', async () => {
    const rows = [
      ['a question that is open', { text: whole({ questions: '- [ ] And then?' }) }, {}, 'open-question'], ['a part that is missing', { text: whole({ risks: null }) }, {}, 'incomplete'],
      ['a version that others do not see', {}, { unsent: ['x'] }, 'not-sent'], ['two branches that parted', {}, { relation: 'apart', unsent: null }, 'apart'], ['after the merge', {}, { isMerged: true }, 'merged'],
      ['the text changed on the platform', {}, { platformTask: taskFrom({ text: 'Another.' }) }, 'task-changed'], ['the platform does not answer', {}, { platformTask: null }, 'task-not-read'],
      ['their own work, in a group', { writer: 'marta@example.invalid' }, {}, 'own-work'], ['nobody is on the list', { approvers: [] }, {}, 'nobody'], ['a task only here, in a group', { task: LOCAL() }, {}, 'send-first'],
    ];
    for (const [what, given, state, reason] of rows) {
      const world = Object.assign(approvalsWorld(given), state);
      assert.deepEqual([await world.approve(), world.dialogs.length, world.here], [{ outcome: 'refused', reason }, 0, []], what);
    }
    const noText = approvalsWorld();
    noText.task.fields.text.read = null;
    for (const world of [noText, approvalsWorld({ unread: { delivery: 'unread' } })]) assert.deepEqual([(await world.look()).stop, (await world.approve()).reason, (await world.step()).action], ['facts-not-read', 'facts-not-read', null]);
    assert.equal((await approvalsWorld().approve({ version: 2 })).reason, 'changed');
    assert.equal((await approvalsWorld().approve({ taskNow: `sha256:${'0'.repeat(64)}` })).reason, 'changed');
  });

  test('the text of a task of Jira is read again too, before the dialog and after it, and without it there is no yes', async () => {
    const jira = (more = {}) => ({ ...taskFrom({ provider: 'jira', place: 'example.atlassian.net/PRE', sourceId: 'PRE-70' }), ...more });
    const world = () => approvalsWorld({ task: jira() });
    assert.deepEqual(await world().approve(), { outcome: 'done' });
    const other = (text) => ({ ...jira(), fields: { ...jira().fields, text: { read: text } } });
    const rows = [
      ['another text', { platformTask: other('Another.') }, { reason: 'task-changed' }], ['a text that Jira did not show', { platformTask: other(null) }, { reason: 'task-not-read' }],
      ['a text that is not whole', { platformTask: jira({ unread: ['text: nested too deeply'] }) }, { reason: 'task-not-read' }], ['another task', { platformTask: { ...jira(), id: 'jira:example.atlassian.net/PRE#PRE-71' } }, { reason: 'task-not-read' }],
      ['a key that is refused', { answer: { state: 'not-read', reason: 'not-signed-in', detail: 'key-refused' } }, { reason: 'task-not-read', detail: 'key-refused' }],
    ];
    for (const [what, state, why] of rows) {
      const before = Object.assign(world(), state);
      assert.deepEqual([await before.approve(), before.dialogs.length, before.here], [{ outcome: 'refused', ...why }, 0, []], what);
      const after = world();
      after.onAsk = () => Object.assign(after, state);
      assert.deepEqual([await after.approve(), after.dialogs.length, after.here], [{ outcome: 'refused', ...why }, 1, []], `${what}, under the dialog`);
    }
    const some = Object.assign(world(), { answer: { state: 'partial', value: jira({ unread: ['comments'] }), reason: 'too-large' } });
    assert.deepEqual(await some.approve(), { outcome: 'done' }, 'the comments are no part of what is approved');
  });

  test('the conditions that only the app keeps are no change of the platform', async () => {
    const task = taskFrom();
    const world = approvalsWorld({ task: { ...task, fields: { ...task.fields, conditions: { read: ['The day shows who came'] } } } });
    world.platformTask = task;
    assert.deepEqual(await world.approve(), { outcome: 'done' });
  });

  test('the page says when a part of the text has no words that can be compared', async () => {
    const look = (unread) => approvalsWorld({ task: { ...taskFrom({ provider: 'jira', place: 'example.atlassian.net/PRE', sourceId: 'PRE-70' }), unread } }).look();
    assert.deepEqual([(await look(['comments'])).hasUnseen, (await look(['text: media'])).hasUnseen], [false, true]);
  });

  test('the page says the same first thing that stops it as the press', async () => {
    const world = approvalsWorld();
    const { stop, brief, folder } = await world.look();
    assert.deepEqual([stop, brief, folder], [null, { outcome: 'Something about outcome.', estimate: 'Something about estimate.', outside: 'Something about outside.' }, 'docs/tasks/70/approvals']);
    await world.approve();
    assert.equal((await world.look()).stop, 'already');
    assert.equal((await approvalsWorld({ writer: 'marta@example.invalid' }).look()).stop, 'own-work');
  });

  test('who works alone may approve here too: it stays written, and nothing is sent', async () => {
    const world = approvalsWorld({ task: LOCAL(), members: [], writer: 'marta@example.invalid' });
    world.outcome = 'refused';
    assert.deepEqual(await world.approve(), { outcome: 'done' });
    assert.deepEqual(keysOf(world.dialogs[0]), ['yes', 'what', 'who', 'own', 'yes.here', 'stated', 'yes.do']);
    assert.deepEqual([JSON.parse(world.here[0]).ownWork, world.sent, (await world.of())[0].valid], [true, [], true]);
  });

  test('the dialog names each no that sends the tests or the security check away', async () => {
    const world = approvalsWorld({ text: whole({ changes: withTable({ code: { answer: 'no', point: 'Only texts' }, 'customer-data': { answer: 'no', point: 'Risks' } }) }) });
    await world.approve();
    assert.deepEqual(world.dialogs[0].lines.filter(([key]) => key.includes('.lets.')).map(([key, { point }]) => [key.split('.').at(-1), point]), [['code', 'Only texts'], ['customer-data', 'Risks']]);
    assert.deepEqual((await world.look()).letting.map(({ area }) => area), ['code', 'customer-data']);
  });

  test('when it does not arrive nothing is left, and when nobody knows it is looked for and not sent twice', async () => {
    const world = approvalsWorld();
    world.outcome = 'refused';
    assert.deepEqual(await world.approve(), { outcome: 'refused', reason: 'changed', detail: 'branch-moved' });
    assert.deepEqual(world.here, []);
    world.outcome = 'unknown';
    assert.deepEqual(await world.approve(), { outcome: 'unknown' });
    assert.deepEqual([(await world.look()).isUnknown, (await world.step()).step], [true, 'analysis-ready'], 'it does not count yet');
    assert.deepEqual(await world.finish(), { outcome: 'unknown' });
    world.looked = 'done';
    assert.deepEqual([await world.finish(), (await world.step()).step, world.here.length], [{ outcome: 'done' }, 'in-development', 1]);
  });
});

describe('it lapses', () => {
  test('one changed letter of the analysis, or of the task, and the page says what', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.save(whole({ changes: withTable({}), risks: 'Something about risks!' }));
    const { lapsed, change, last: was } = await world.look();
    assert.deepEqual([lapsed, was.version, change.by, change.lines.filter(({ kind }) => kind !== 'same').length > 1], ['analysis-changed', 1, 'Luca', true]);
    assert.equal((await world.step()).step, 'analysis-ready');

    const other = approvalsWorld();
    await other.approve();
    other.task.fields.text.read = 'By hand.';
    const seen = await other.look();
    assert.deepEqual([seen.lapsed, seen.change.lines.some(({ text }) => text === 'By hand.')], ['task-changed', true]);
    const forged = approvalsWorld();
    forged.add({ subject: { ...JSON.parse(world.there[0]).subject, document: `sha256:${'d'.repeat(64)}` } });
    assert.deepEqual([(await forged.look()).lapsed, (await forged.look()).change], ['analysis-changed', null], 'a number that is of another text is not shown as what was approved');
    const elsewhere = approvalsWorld({ task: taskFrom() });
    elsewhere.add({ subject: { ...JSON.parse(other.there[0]).subject, task: `sha256:${'c'.repeat(64)}` } });
    assert.deepEqual([(await elsewhere.look()).lapsed, (await elsewhere.look()).change], ['task-changed', null], 'the words of then are on another computer');
  });

  test('a label or a person that changes lapses nothing', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.task.fields.labels = { read: ['urgent'] };
    world.task.fields.assignees = { read: [LUCA.accountId] };
    assert.equal((await world.look()).lapsed, null);
  });

  test('a clock that is an hour ahead: its yes does not count, its withdrawal does', async () => {
    const world = approvalsWorld();
    world.add({ at: '2026-12-25T11:00:00Z' });
    assert.deepEqual([(await world.step()).step, (await world.step()).notValid], ['analysis-ready', 1]);
    world.now = new Date('2026-12-25T11:00:00Z');
    assert.equal((await world.step()).step, 'in-development', 'once that time has come');
    world.add({ answer: 'withdrawn', at: '2026-12-25T12:30:00Z', reason: 'x' });
    assert.deepEqual([(await world.step()).step, (await world.step()).lapsed, (await world.step()).notValid], ['analysis-ready', 'withdrawn', 0]);
  });

  test('without the list nobody guesses, and no step goes on', async () => {
    const world = approvalsWorld();
    world.add({});
    world.rules = { state: 'not-fetched' };
    await assert.rejects(world.of(), /approvals-not-read/);
    for (const state of ['merged', 'in_acceptance', 'accepted']) {
      world.delivery = state;
      const { action, missing } = await world.step();
      assert.deepEqual([action, missing], [null, ['approvals']], state);
    }
    world.there = [];
    assert.deepEqual(await world.of(), [], 'with no answer at all there is nothing to judge');
  });

  test('those who ask together share one fetch, and a yes asks again', async () => {
    const world = approvalsWorld();
    world.add({ answer: 'no' });
    await Promise.all([world.of(), world.of(), world.of()]);
    assert.equal(world.fetched, 1);
    await world.approve();
    assert.equal(world.fetched, 3, 'before the dialog and after it');
  });
});

describe('a withdrawal', () => {
  test('takes a reason and a dialog, is one more file, and brings the task back', async () => {
    const world = approvalsWorld();
    await world.approve();
    await assert.rejects(world.withdraw(' '), /approval-reason/);
    await assert.rejects(world.withdraw('a\u202Eb'), /approval-reason-form/);
    assert.deepEqual(await world.withdraw(), { outcome: 'done' });
    assert.deepEqual([world.there.length, last(world).answer, last(world).reason, (await world.step()).lapsed], [2, 'withdrawn', 'I read it wrong', 'withdrawn']);
    assert.deepEqual(await world.withdraw(), { outcome: 'refused', reason: 'no-yes' });
    assert.deepEqual([await world.approve(), (await world.step()).step], [{ outcome: 'done' }, 'in-development'], 'and a new yes can follow');
  });

  test('without a network it holds every step, also after a restart, until it is written', async () => {
    const world = approvalsWorld();
    await world.approve();
    Object.assign(world, { me: null, rules: { state: 'not-fetched' } });
    world.now = new Date('2026-12-25T10:01:00Z');
    assert.equal((await world.look()).canWithdraw, true);
    assert.deepEqual(await world.withdraw(), { outcome: 'waits', reason: 'rules-not-read' });
    world.restart();
    for (const state of [null, 'in_development', 'mergeable', 'merged', 'in_acceptance', 'accepted']) {
      world.delivery = state;
      const { action, lapsed } = await world.step();
      assert.deepEqual([[null, 'analysisApproval'].includes(action), lapsed], [true, 'withdrawn'], `still without a network, ${state}`);
    }
    const [only, ...more] = await world.of();
    assert.deepEqual([only.approval.answer, only.valid, only.written, more], ['withdrawn', true, false, []], 'the other answers were not judged, so they are not given');
    assert.equal((await world.look()).isRead, false, 'and the page says so');
    Object.assign(world, { me: MARTA, rules: approvalsWorld().rules });
    for (const state of [null, 'in_development', 'mergeable', 'merged', 'in_acceptance', 'accepted']) {
      world.delivery = state;
      const { action, lapsed } = await world.step();
      assert.deepEqual([[null, 'analysisApproval'].includes(action), lapsed], [true, 'withdrawn'], String(state));
    }
    world.delivery = null;
    assert.deepEqual([(await world.look()).waits, world.there.length], [{ reason: 'I read it wrong' }, 1], 'the others do not see it');
    assert.equal((await world.approve()).reason, 'withdrawal-waits');
    assert.deepEqual([await world.finish(), world.there.length, (await world.look()).waits], [{ outcome: 'done' }, 2, null]);
  });

  test('without a network and with nothing held, nobody guesses', async () => {
    const world = approvalsWorld();
    await world.approve();
    Object.assign(world, { me: null, rules: { state: 'not-fetched' }, now: new Date('2026-12-25T10:01:00Z') });
    await assert.rejects(world.of(), /approvals-not-read/);
  });

  test('what is proven not to have arrived is taken away here too, and can be given again', async () => {
    const world = approvalsWorld();
    Object.assign(world, { outcome: 'unknown', looked: 'refused' });
    await world.approve();
    assert.equal(world.here.length, 1);
    assert.deepEqual([await world.finish(), world.here], [{ outcome: 'refused', reason: 'did-not-arrive' }, []]);
    world.outcome = 'done';
    assert.deepEqual(await world.approve(), { outcome: 'done' });
    world.outcome = 'unknown';
    await world.withdraw();
    world.outcome = 'done';
    assert.deepEqual([await world.finish(), world.there.length, (await world.look()).waits], [{ outcome: 'done' }, 2, null], 'the withdrawal is written again');
  });

  test('a sending that breaks before anything left leaves nothing here', async () => {
    const world = approvalsWorld();
    world.breaks = true;
    await assert.rejects(world.approve(), /broken/);
    assert.deepEqual(world.here, []);
    world.open = [{ writeId: 'w', task: world.task.id, kind: 'commit', commit: '21'.padStart(40, '0') }];
    assert.deepEqual([await world.approve(), world.here.length], [{ outcome: 'unknown' }, 1], 'when a call is on the disk nobody knows');
  });

  test('it can be dropped as long as nothing was sent; after an answer that nobody knows it is looked for first', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.outcome = 'cancelled';
    assert.deepEqual(await world.withdraw(), { outcome: 'waits', reason: 'cancelled' });
    assert.equal(world.here.length, 1, 'nothing of it is on the branch');
    assert.deepEqual([await world.drop(), (await world.step()).step], [{ outcome: 'done' }, 'in-development']);
    world.outcome = 'unknown';
    assert.deepEqual(await world.withdraw(), { outcome: 'unknown' });
    assert.deepEqual(await world.drop(), { outcome: 'refused', reason: 'look-first' });
    world.looked = 'done';
    assert.deepEqual([await world.finish(), (await world.look()).waits, (await world.of()).length], [{ outcome: 'done' }, null, 2]);
  });

  test('when nobody can read whether one waits, no answer is given at all', async () => {
    const store = createMemoryStore();
    const world = approvalsWorld({ store: { ...store.store, read: async (collection, ...more) => (collection === 'approval-withdrawals' ? { state: 'damaged', content: null, aside: false } : store.store.read(collection, ...more)) } });
    await assert.rejects(world.of(), /approvals-not-read/);
  });
});

test('the question about sending shows the whole file: the version, both fingerprints, who, when and the reason', async () => {
  const world = approvalsWorld();
  await world.approve();
  await world.withdraw('x'.repeat(200));
  assert.equal(world.here.length, 2);
  for (const [i, text] of world.here.entries()) {
    const file = `docs/tasks/70/approvals/${i + 1}.json`;
    const lines = text.trimEnd().split('\n');
    const files = [`diff --git a/${file} b/${file}`, 'new file mode 100644', `index ${'0'.repeat(40)}..${'1'.repeat(40)}`, '--- /dev/null', `+++ b/${file}`, `@@ -0,0 +1,${lines.length} @@`, ...lines.map((line) => `+${line}`)].join('\n');
    const more = [['message', 'Approve'], ['author', 'Marta Riva <marta@example.invalid>'], ['commits', '1'], ['files', files]].map(([name, value]) => ({ name, value }));
    const said = dialogOf({ account: 'marta', change: { kind: 'commit', place: 'example/orders', target: 'analysis/70' }, calls: [{ what: 'commit', before: '2'.repeat(40), after: '3'.repeat(40), more }], done: 0 }).lines;
    assert.ok(said.length <= 20);
    assert.deepEqual(said.filter(([key]) => key.endsWith('.cut')), []);
    assert.ok(said.filter(([key]) => key.endsWith('.line')).map(([, line]) => line.text).join('').endsWith(lines.map((line) => `+${line}`).join('')));
  }
});
