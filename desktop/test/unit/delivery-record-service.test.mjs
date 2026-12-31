/** The service that reads the delivery record for all the tasks at once, and gives the fact `delivery` to the step. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isConfirmed } from '../../src/core/tasks/delivery-answer.mjs';
import { stepOf } from '../../src/core/tasks/step-of.mjs';
import { createFacts } from '../../src/services/tasks/facts.mjs';
import { createRecord } from '../../src/services/tasks/record.mjs';

const AT = '2026-12-31T09:00:00Z';
const FILE = JSON.stringify({ forge: { provider: 'github', repository: 'example/orders' } });
const JIRA = JSON.stringify({ forge: { provider: 'github', repository: 'example/orders' }, tracker: { provider: 'jira', site: 'https://example.atlassian.net', project: 'PRE' } });
const field = (read) => ({ read });
const taskOf = (id, { key = id, provider = 'github', place = 'example/orders', state = 'Open', holder = ['1'] } = {}) => ({ id, key, source: { provider, place, sourceId: key, projectItem: null, url: null }, fields: { title: field('Export'), text: field('By hand'), state: field(state), assignees: field(holder) }, comments: [], unread: [] });
const one = (state, id = '70', by = null) => ({ id, state, since: AT, by });
const recorded = (...tasks) => ({ state: 'read', file: FILE, rewritten: false, tip: 'a'.repeat(40), problems: [], tasks, releases: [], others: {} });
const printed = (value) => ({ code: 0, stdout: JSON.stringify({ command: 'read', format: 1, verdict: 'shown', exitCode: 0, gaps: [], tasks: [{ id: '70', facts: [{ fact: 'change', status: value === 'none' ? 'none' : 'known', value: value === 'none' ? null : value, reason: null }] }] }) });

/** `readings` and `changes` are what is answered, one after the other; the last one stays. */
function world({ readings = [recorded(one('mergeable'))], changes = [printed('open')], tasks = [taskOf('70')], mapped = null } = {}) {
  const w = { now: Date.parse(AT), asked: [], changesAsked: [], folder: '/work' };
  const next = (list, seen) => { const said = list[Math.min(seen, list.length - 1)]; if (said instanceof Error) throw said; return said; };
  const facts = createFacts({ tasks: { store: { read: async (id) => tasks.find((task) => task.id === id) ?? null } }, digest: { sha256: () => 'x' }, runOf: () => null, approvalsOf: async () => [] });
  facts.give('mapped', async () => mapped);
  facts.give('me', async () => ({ provider: 'github', accountId: '1' }));
  const deliveryRecord = {
    read: async (folder) => { w.asked.push(folder); return next(readings, w.asked.length - 1); },
    change: async (folder, repository, key) => { w.changesAsked.push([folder, repository, key]); return next(changes, w.changesAsked.length - 1); },
  };
  const record = createRecord({ deliveryRecord, project: { folder: () => w.folder }, now: () => new Date(w.now), tasks: { facts } });
  return Object.assign(w, { facts, record, read: (options, id = '70') => facts.read(id, options) });
}

describe('the fact that the step gets', () => {
  test('from the record alone it is there, and nobody confirmed it: GitHub is not asked to draw a page', async () => {
    const w = world();
    const found = await w.read();
    assert.deepEqual([found.delivery, found.unread, found.deliveryRead.confirmed, found.deliveryRead.readAt, w.changesAsked], [{ state: 'mergeable', since: AT }, [], null, '2026-12-31T09:00:00.000Z', []]);
    assert.equal(stepOf(found).action, 'taskMerge', 'the button opens the panel, which reads now');
  });
  test('read now, GitHub is asked about this task, and the answer says that it was confirmed', async () => {
    const w = world();
    const found = await w.read({ fresh: true });
    assert.deepEqual([isConfirmed(found), w.changesAsked], [true, [['/work', 'example/orders', '70']]]);
    assert.equal(stepOf(found).action, 'taskMerge');
  });
  test('what GitHub does not confirm stays a word of the record, and offers no merge', async () => {
    const found = await world({ changes: [{ refused: 'timeout' }] }).read({ fresh: true });
    assert.deepEqual([found.delivery.state, isConfirmed(found), stepOf(found).action, stepOf(found).why[0]], ['mergeable', false, null, 'task.why.record-only']);
  });
  test('nothing recorded is null and was read; not read and damaged are null and say so', async () => {
    const rows = [
      [recorded(), 'no-record', []], [{ state: 'not-used' }, 'not-used', []],
      [{ state: 'not-read', reason: 'not-fetched' }, 'not-read', ['delivery']], [{ ...recorded(one('merged')), problems: [{ path: 'tasks/71/1.json', message: 'not JSON' }] }, 'damaged', ['delivery']],
    ];
    for (const [reading, answer, unread] of rows) for (const fresh of [false, true]) {
      const w = world({ readings: [reading], mapped: ['planned'] });
      const found = await w.read({ fresh });
      assert.deepEqual([found.delivery, found.deliveryRead.answer, found.unread, isConfirmed(found), stepOf(found).action, w.changesAsked], [null, answer, unread, false, 'analysis', []], `${answer} ${fresh}`);
      const later = world({ readings: [reading], mapped: ['mergeable'] });
      assert.equal(stepOf(await later.read({ fresh })).action, null, `${answer}: no merge`);
    }
  });
  test('an error of the app is "not read" too, and never "no record"', async () => {
    const found = await world({ readings: [new Error('a mistake')] }).read();
    assert.deepEqual([found.delivery, found.deliveryRead, found.unread], [null, null, ['delivery']]);
  });
  test('a task that is only on this computer asks nobody', async () => {
    const w = world({ tasks: [taskOf('L-1', { provider: 'local', place: null })] });
    const found = await w.read({ fresh: true }, 'L-1');
    assert.deepEqual([found.delivery, found.deliveryRead.answer, found.unread, w.asked], [null, 'not-of-this-project', [], []]);
  });
  test('a task of Jira has its record, and nobody can confirm it', async () => {
    const w = world({ readings: [{ ...recorded(one('merged', 'PRE-7')), file: JIRA }], tasks: [taskOf('PRE-7', { provider: 'jira', place: 'example.atlassian.net/PRE' })] });
    const found = await w.read({ fresh: true }, 'PRE-7');
    assert.deepEqual([found.delivery.state, found.deliveryRead.confirmed, w.changesAsked], ['merged', false, []]);
  });
  test('without an open project there is nothing to read', async () => {
    const w = world();
    w.folder = null;
    const found = await w.read();
    assert.deepEqual([found.delivery, found.unread, w.asked], [null, ['delivery'], []]);
  });
});

describe('the record and GitHub that say different things', () => {
  test('both are read once more: a merge between the two questions is no contradiction', async () => {
    const w = world({ readings: [recorded(one('mergeable')), recorded(one('merged'))], changes: [printed('merged')] });
    const found = await w.read({ fresh: true });
    assert.deepEqual([found.delivery.state, isConfirmed(found), w.asked.length, w.changesAsked.length], ['merged', true, 2, 2]);
  });
  test('when they still do, nobody wins, and both words are kept', async () => {
    const w = world({ changes: [printed('merged')] });
    const found = await w.read({ fresh: true });
    assert.deepEqual([found.delivery, found.unread, isConfirmed(found), w.asked.length], [null, ['delivery'], false, 2]);
    assert.deepEqual([found.deliveryRead.answer, found.deliveryRead.recorded.state, found.deliveryRead.change], ['contradictory', 'mergeable', 'merged']);
  });
});

describe('one reading for everybody', () => {
  const many = [taskOf('70'), taskOf('71'), taskOf('72')];
  test('the list of the tasks asks once, and again after ten seconds', async () => {
    const w = world({ tasks: many });
    await Promise.all(many.map(({ id }) => w.read({}, id)));
    assert.equal(w.asked.length, 1);
    w.now += 10_001;
    await w.read();
    assert.equal(w.asked.length, 2);
  });
  test('what was not read is not kept, and another project does not get the record of this one', async () => {
    const w = world({ readings: [{ state: 'not-read', reason: 'not-fetched' }, recorded(one('merged'))] });
    assert.deepEqual([(await w.read()).delivery, (await w.read()).delivery.state], [null, 'merged']);
    w.folder = '/other';
    await w.read();
    assert.deepEqual(w.asked, ['/work', '/work', '/other']);
  });
  test('whoever reads now never gets an older answer', async () => {
    const w = world();
    await w.read();
    await w.read({ fresh: true });
    assert.equal(w.asked.length, 2);
  });
  test('a second kind of file of the branch comes out of the same reading, damaged steps or not', async () => {
    const others = { withdrawals: [{ path: 'withdrawals/70/1.json', state: 'read', text: '{}' }] };
    const w = world({ readings: [{ ...recorded(one('merged')), problems: [{ path: 'tasks/71/1.json', message: 'not JSON' }], others }] });
    const [found, reading] = await Promise.all([w.read(), w.record.read()]);
    assert.deepEqual([found.deliveryRead.answer, reading.state, reading.others, w.asked.length], ['damaged', 'read', others, 1]);
    await w.record.read({ fresh: true });
    assert.equal(w.asked.length, 2);
  });
  test('that reading is "not read" for both alike, also when the app itself failed', async () => {
    const off = world({ readings: [{ state: 'not-read', reason: 'timeout' }] });
    assert.deepEqual([(await off.record.read()).state, (await off.record.read()).reason], ['not-read', 'timeout']);
    await assert.rejects(world({ readings: [new Error('a mistake')] }).record.read(), /a mistake/);
  });
});

test('where nothing reads the record, no fact is given and nothing fails', async () => {
  const facts = createFacts({ tasks: { store: { read: async () => taskOf('70') } }, digest: { sha256: () => 'x' }, runOf: () => null, approvalsOf: async () => [] });
  assert.equal(createRecord({ tasks: { facts } }), null);
  const found = await facts.read('70');
  assert.deepEqual([found.delivery, found.unread, 'deliveryRead' in found], [null, [], false]);
});
