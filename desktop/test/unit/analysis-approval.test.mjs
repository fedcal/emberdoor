/** The service that judges the answers to an analysis and gives them. Their files are in approval-files.test.mjs. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { dialogOf } from '../../src/core/tasks/write-dialog.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { createApproved } from '../../src/services/engine/approved.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { approvalsWorld, LUCA, MARTA, NOW, withTable } from '../tasks/approvals.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const FOLDER = 'docs/tasks/70/approvals';

const last = (world) => JSON.parse(world.there.at(-1));
const keysOf = ({ title, lines, button }) => [title, ...lines, button].map(([key]) => key.replace('confirm.analysisApproval.', ''));
const ANNA = { provider: 'github', accountId: '77' };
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
    const holds = (approval, documents = [digest.sha256(world.versions[0].text)]) => createApproved(world.facts, async () => ({ documents, approval: answer }), (id) => world.services().approvals.latest(id))({ taskId: world.task.id, folder: '/w', approval });
    assert.deepEqual([await holds(file), await holds(`${FOLDER}/2.json`), await holds(file, [digest.sha256('another')])], [true, false, false]);
    // A valid yes to something else after it does not take its place.
    world.add({ subject: { kind: 'trial', id: '0.3.6', version: 1, commit: 'a'.repeat(40) } });
    assert.equal(await holds(file), true);
    await world.withdraw();
    assert.equal(await holds(file), false);
  });

  test('that a colleague took back on the platform stops the next phase, although this computer had not heard of it', async () => {
    const world = approvalsWorld();
    await world.approve();
    const [digest, yes] = [createDigest(), world.there.at(-1)];
    const start = () => createApproved(world.facts, async () => ({ documents: [digest.sha256(world.versions[0].text)], approval: yes }), (id) => world.services().approvals.latest(id))({ taskId: world.task.id, folder: '/w', approval: `${FOLDER}/1.json` });
    assert.equal(await start(), true);
    let asked = 0;
    world.onLatest = () => { asked += 1; if (asked === 1) world.add({ ...JSON.parse(yes), answer: 'withdrawn', reason: 'Not yet' }); };
    assert.equal((await world.step()).step, 'in-development', 'nobody has asked yet');
    assert.deepEqual([await start(), asked, (await world.step()).step], [false, 1, 'analysis-ready']);
  });

  test('nothing is written without the dialog, nor when something changed under it', async () => {
    const changes = [['no', (w) => { w.agreed = false; }, 'cancelled'], ['another version', (w) => { w.onAsk = () => w.save(whole({ risks: 'Newer.' })); }, 'changed'],
      ['a list without them', (w) => { w.onAsk = () => { w.rules = { ...w.rules, text: w.rules.text.replace(/"analysis":\[.*?\]/, '"analysis":[]') }; }; }, 'nobody'],
      ['a list that is not there any more', (w) => { w.onAsk = () => { w.rules = { state: 'not-fetched' }; }; }, 'rules-not-read'], ['another text on the platform', (w) => { w.onAsk = () => { w.platformTask = taskFrom({ text: 'Another.' }); }; }, 'task-changed'], ['another account', (w) => { w.onAsk = () => { w.me = LUCA; }; }, 'not-on-the-list'], ['another account that may too', (w) => { w.onAsk = () => { w.me = ANNA; }; }, 'changed']];
    for (const [what, change, reason] of changes) {
      const world = approvalsWorld({ approvers: [MARTA, ANNA] });
      change(world);
      const said = await world.approve();
      assert.equal(said.reason ?? said.outcome, reason, what);
      assert.deepEqual([world.dialogs.length, world.here, world.there], [1, [], []], what);
    }
  });

  test('to a task whose conditions are only in the record is about all of its words, and the platform is asked for its own', async () => {
    const task = taskFrom({ conditions: ['The old time is gone'] });
    const world = approvalsWorld({ task, unread: { platformTask: taskFrom() } });
    assert.deepEqual([(await world.look()).stop, await world.approve()], [null, { outcome: 'done' }]);
    assert.equal(last(world).subject.task, (await world.facts()).taskNow, 'the conditions are in what was approved');
    assert.equal((await world.step()).step, 'in-development');
    for (const platformTask of [taskFrom({ text: 'Another.' }), taskFrom({ title: 'Another' }), taskFrom({ conditions: ['Another'] })]) {
      const other = approvalsWorld({ task, unread: { platformTask } });
      assert.deepEqual([await other.approve(), other.dialogs.length], [{ outcome: 'refused', reason: 'task-changed' }, 0]);
    }
  });

  test('is not asked for when something stops it', async () => {
    const rows = [
      ['a question that is open', { text: whole({ questions: '- [ ] And then?' }) }, {}, 'open-question'], ['a document that can be read in two ways', { text: whole({ risks: 'See [the old time][x].\n\n[x]: #goal\n[x]: #risks' }) }, {}, 'not-certain'], ['a part that is missing', { text: whole({ risks: null }) }, {}, 'incomplete'],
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
    for (const other of [{ version: 2 }, { document: `sha256:${'0'.repeat(64)}` }, { taskNow: `sha256:${'0'.repeat(64)}` }]) {
      const world = approvalsWorld();
      assert.deepEqual([await world.approve(other), world.dialogs.length], [{ outcome: 'refused', reason: 'changed' }, 0], 'it is not even asked');
    }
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

  test('for a task that is only here, a branch that is open in a folder is named, and what was taken back still holds', async () => {
    const world = approvalsWorld({ task: LOCAL(), members: [], writer: 'marta@example.invalid' });
    world.openIn = '/work/beside';
    assert.deepEqual([await world.approve(), world.here], [{ outcome: 'refused', reason: 'branch-in-use', folder: '/work/beside' }, []]);
    world.openIn = null;
    await world.approve();
    world.openIn = '/work/beside';
    assert.deepEqual([await world.withdraw(), (await world.step()).lapsed], [{ outcome: 'waits', reason: 'branch-in-use', folder: '/work/beside' }, 'withdrawn']);
    world.openIn = null;
    assert.deepEqual([await world.finish(), world.here.length], [{ outcome: 'done' }, 2]);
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
    assert.deepEqual([await world.finish(), (await world.step()).step, world.there.length], [{ outcome: 'done' }, 'in-development', 1]);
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

  test('one that arrived without this clone hearing of it is found on the platform, and not written twice', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.outcome = 'cancelled';
    await world.withdraw();
    const [, mine] = [...world.made.values()];
    world.outcome = 'done';
    world.onLatest = () => { world.there = [world.there[0], mine]; };
    assert.deepEqual([await world.finish(), world.there.length, (await world.look()).waits, world.dialogs.length], [{ outcome: 'done' }, 2, null, 2]);
  });

  test('without a network and with nothing held, nobody guesses', async () => {
    const world = approvalsWorld();
    await world.approve();
    Object.assign(world, { me: null, rules: { state: 'not-fetched' }, now: new Date('2026-12-25T10:01:00Z') });
    await assert.rejects(world.of(), /approvals-not-read/);
  });

  test('what is proven not to have arrived is nowhere, and can be given again', async () => {
    const world = approvalsWorld();
    Object.assign(world, { outcome: 'unknown', looked: 'refused' });
    await world.approve();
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
    world.open = [{ writeId: 'w', task: world.task.id, kind: 'commit', target: 'analysis/70', commit: '21'.padStart(40, '0') }];
    assert.deepEqual([await world.approve(), world.here.length], [{ outcome: 'unknown' }, 0], 'when a call is on the disk nobody knows');
  });

  test('when the platform lost an answer nobody can say yes until it is written there again, after a dialog', async () => {
    const world = approvalsWorld();
    await world.approve();
    await world.withdraw();
    const look = await world.look();
    world.latest = 'gone';
    assert.deepEqual(await world.approve({ version: look.version, document: look.document, taskNow: look.taskNow }), { outcome: 'refused', reason: 'answers-gone' });
    world.agreed = false;
    assert.deepEqual([await world.restore(), world.latest], [{ outcome: 'cancelled' }, 'gone']);
    world.agreed = true;
    world.dialogs = [];
    assert.deepEqual([await world.restore(), world.latest, world.dialogs.length], [{ outcome: 'done' }, 'ok', 1]);
    assert.deepEqual([world.change.kind, world.change.target, world.change.with.expected, world.change.with.base], ['commit', 'analysis/70', null, world.again.main]);
    assert.equal((await world.step()).step, 'analysis-ready', 'the yes that was taken back does not count again');
    assert.equal((await world.approve()).outcome, 'done');
  });

  test('a branch that comes back as it was is one call for the branch, and what stops it is said', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.latest = 'gone';
    world.again = { ...world.again, isWhole: true };
    assert.equal((await world.restore()).outcome, 'done');
    assert.deepEqual([world.change.kind, world.change.with], ['branch', { commit: world.again.commit }]);
    for (const [detail, answer] of [['ok', { outcome: 'done' }], ['not-fetched', { outcome: 'refused', reason: 'no-network' }], ['not-read', { outcome: 'refused', reason: 'approvals-not-read' }]]) {
      world.again = { ok: false, reason: 'changed', detail };
      assert.deepEqual(await world.restore(), answer, detail);
    }
  });

  test('one that is taken back while the platform lost others waits, and says why', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.latest = 'gone';
    assert.deepEqual(await world.withdraw(), { outcome: 'waits', reason: 'answers-gone' });
    assert.deepEqual(await world.finish(), { outcome: 'waits', reason: 'answers-gone' });
    await world.restore();
    assert.deepEqual([await world.finish(), (await world.step()).step], [{ outcome: 'done' }, 'analysis-ready']);
  });

  test('it can be dropped as long as nothing was sent; after an answer that nobody knows it is looked for first', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.outcome = 'cancelled';
    assert.deepEqual(await world.withdraw(), { outcome: 'waits', reason: 'cancelled' });
    assert.deepEqual([world.there.length, world.here], [1, []], 'nothing of it is on the branch');
    assert.deepEqual([await world.drop(), (await world.step()).step], [{ outcome: 'done' }, 'in-development']);
    world.outcome = 'unknown';
    assert.deepEqual(await world.withdraw(), { outcome: 'unknown' });
    const asked = world.dialogs.length;
    assert.deepEqual([await world.drop(), world.dialogs.length], [{ outcome: 'refused', reason: 'look-first' }, asked]);
    world.looked = 'done';
    assert.deepEqual([await world.finish(), (await world.look()).waits, (await world.of()).length], [{ outcome: 'done' }, null, 2]);
  });

  test('one that begins to leave while the person is asked is not dropped', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.outcome = 'cancelled';
    await world.withdraw();
    world.onAsk = () => { world.open = [{ writeId: 'w', task: world.task.id, kind: 'commit', target: 'analysis/70', commit: '22'.padStart(40, '0') }]; };
    assert.deepEqual([await world.drop(), (await world.look()).waits !== null], [{ outcome: 'refused', reason: 'look-first' }, true]);
  });

  test('a yes that is not the last answer any more is not there to be taken back', async () => {
    const world = approvalsWorld({ approvers: [MARTA, ANNA] });
    await world.approve();
    world.add({ by: ANNA, answer: 'no' });
    assert.deepEqual([(await world.look()).canWithdraw, await world.withdraw()], [false, { outcome: 'refused', reason: 'no-yes' }]);
    Object.assign(world, { me: null, rules: { state: 'not-fetched' }, now: new Date('2026-12-25T10:01:00Z') });
    assert.deepEqual([(await world.look()).canWithdraw, await world.withdraw()], [false, { outcome: 'refused', reason: 'no-yes' }], 'also when nobody can judge the two');
    // Their yes came after the no, and does not count since they are off the list: what holds is the no.
    const off = approvalsWorld({ approvers: [MARTA, ANNA] });
    off.add({ by: ANNA, answer: 'no' });
    await off.approve();
    off.rules = { ...off.rules, text: off.rules.text.replace(JSON.stringify(MARTA), JSON.stringify(LUCA)) };
    off.now = new Date('2026-12-25T10:01:00Z');
    assert.equal((await off.withdraw()).reason, 'no-yes');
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
  assert.equal(world.there.length, 2);
  for (const [i, text] of world.there.entries()) {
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
