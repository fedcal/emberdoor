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
  const w = { now: Date.parse(AT), told: [], asked: [], changesAsked: [], folder: '/work' };
  const next = (list, seen) => { const said = list[Math.min(seen, list.length - 1)]; if (said instanceof Error) throw said; return said; };
  const facts = createFacts({ tasks: { store: { read: async (id) => tasks.find((task) => task.id === id) ?? null } }, digest: { sha256: () => 'x' }, runOf: () => null, latestOf: async () => 'ok', approvalsOf: async () => [] });
  facts.give('mapped', async () => mapped);
  facts.give('me', async () => ({ provider: 'github', accountId: '1' }));
  const deliveryRecord = {
    read: async (folder) => { w.asked.push(folder); return next(readings, w.asked.length - 1); },
    change: async (folder, repository, key) => { w.changesAsked.push([folder, repository, key]); return next(changes, w.changesAsked.length - 1); },
  };
  const record = createRecord({ deliveryRecord, project: { folder: () => w.folder }, now: () => new Date(w.now), tell: (name) => w.told.push(name), tasks: { facts } });
  /** What a page shows: it does not wait, and is told to read again when the answer is there. */
  const page = (id = '70') => facts.read(id);
  return Object.assign(w, { facts, record, page, read: async (options, id = '70') => { if (!options?.fresh) { await page(id); await arrived(); } return facts.read(id, options); } });
}
/** Every answer that is on its way and needs no clock. */
const arrived = () => new Promise((resolve) => { setImmediate(resolve); });
/** An answer that comes when the test says so. */
const later = () => { let come; const answer = new Promise((resolve) => { come = resolve; }); return { answer, come }; };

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

describe('a page never waits for the network', () => {
  const NONE = { state: 'not-read', reason: 'not-fetched' };
  const shownOf = ({ delivery, deliveryRead, unread }) => [delivery?.state ?? null, deliveryRead.reason, unread];
  const READING = [null, 'reading', ['delivery']];

  test('it says "not read" at once, and is told when the answer is there', async () => {
    const { answer, come } = later();
    const w = world({ readings: [answer] });
    assert.deepEqual([shownOf(await w.page()), w.told], [READING, []]);
    assert.deepEqual([shownOf(await w.page()), w.asked.length], [READING, 1], 'who asks again meanwhile starts no other reading');
    come(recorded(one('merged')));
    await arrived();
    assert.deepEqual([w.told, shownOf(await w.page()), w.asked.length], [['task'], ['merged', null, []], 1]);
  });
  test('the list of forty tasks starts one reading, also when it fails, and nothing after it for ten seconds', async () => {
    const many = Array.from({ length: 40 }, (_, i) => taskOf(String(i + 1)));
    const w = world({ readings: [NONE], tasks: many });
    for (let i = 0; i < 40; i += 16) await Promise.all(many.slice(i, i + 16).map(({ id }) => w.page(id)));
    await arrived();
    for (const { id } of many) assert.deepEqual(shownOf(await w.page(id)), [null, 'not-fetched', ['delivery']]);
    w.now += 10_000;
    await w.page('1');
    assert.equal(w.asked.length, 1);
    w.now += 1;
    await w.page('1');
    assert.equal(w.asked.length, 2, 'then it is tried again');
  });
  test('the ten seconds count from the answer: a slow one is not old when it comes, so no page asks for ever', async () => {
    const { answer, come } = later();
    const w = world({ readings: [answer] });
    await w.page();
    w.now += 45_000;
    come(NONE);
    await arrived();
    await w.page();
    assert.deepEqual([w.asked.length, w.told], [1, ['task']]);
  });
  test('a clock that was set back does not keep an answer for ever', async () => {
    const w = world({ readings: [recorded(one('merged'))] });
    await w.read();
    w.now -= 3_600_000;
    assert.deepEqual([shownOf(await w.page()), w.asked.length], [READING, 2]);
  });
  test('nobody is told of an answer that says what the page has', async () => {
    const w = world({ readings: [NONE] });
    await w.read();
    w.now += 10_001;
    await w.page();
    await arrived();
    assert.deepEqual([w.asked.length, w.told], [2, ['task']]);
  });
  test('while it is read again the last answer stays for a minute, and an older one is not shown as if it were true', async () => {
    const w = world({ readings: [recorded(one('merged')), later().answer] });
    await w.read();
    w.now += 60_000;
    assert.equal((await w.page()).delivery.state, 'merged');
    w.now += 1;
    assert.deepEqual([shownOf(await w.page()), w.asked.length], [READING, 2]);
  });
  test('a failure takes the place of what was read before', async () => {
    const w = world({ readings: [recorded(one('merged')), NONE] });
    await w.read();
    w.now += 10_001;
    await w.page();
    await arrived();
    assert.deepEqual([shownOf(await w.page()), w.told], [[null, 'not-fetched', ['delivery']], ['task', 'task']]);
  });
  test('an error of the app is kept as "not read" too, and nothing is thrown at nobody', async () => {
    const w = world({ readings: [new Error('a mistake')] });
    assert.deepEqual(shownOf(await w.read()), [null, 'failed', ['delivery']]);
  });
  test('another project does not get the record of this one', async () => {
    const w = world({ readings: [recorded(one('merged'))] });
    await w.read();
    w.folder = '/other';
    assert.deepEqual([shownOf(await w.page()), w.asked], [READING, ['/work', '/other']]);
  });
  test('an answer about a project that is no longer open tells nobody', async () => {
    const { answer, come } = later();
    const w = world({ readings: [answer] });
    await w.page();
    w.folder = '/other';
    come(recorded(one('merged')));
    await arrived();
    assert.deepEqual(w.told, []);
  });
});

describe('work in the background', () => {
  test('waits for the same answer that the pages get, and starts no other', async () => {
    const { answer, come } = later();
    const w = world({ readings: [answer] });
    await w.page();
    const [seat, file] = [w.facts.read('70', { waits: true }), w.record.read({ waits: true })];
    come(recorded(one('merged')));
    assert.deepEqual([(await seat).delivery.state, (await file).state, (await w.facts.read('70', { waits: true })).delivery.state, w.asked.length], ['merged', 'read', 'merged', 1]);
  });
  test('gets "not read" when the app itself failed', async () => {
    assert.equal((await world({ readings: [new Error('a mistake')] }).record.read({ waits: true })).reason, 'failed');
  });
});

describe('read now', () => {
  test('always asks again and waits, whatever is kept or on its way', async () => {
    const slow = later();
    const w = world({ readings: [slow.answer, recorded(one('merged'))], changes: [printed('merged')] });
    await w.page();
    assert.deepEqual([isConfirmed(await w.read({ fresh: true })), w.asked.length], [true, 2]);
    await w.read({ fresh: true });
    assert.equal(w.asked.length, 3);
  });
  test('an older answer that comes later does not take its place, and the page hears of the newer one', async () => {
    const slow = later();
    const w = world({ readings: [slow.answer, recorded(one('merged'))], changes: [printed('merged')] });
    await w.page();
    await w.read({ fresh: true });
    slow.come(recorded(one('planned')));
    await arrived();
    assert.deepEqual([(await w.page()).delivery.state, w.told], ['merged', ['task']]);
  });
  test('an error of the app is not a word of the record', async () => {
    const found = await world({ readings: [new Error('a mistake')] }).read({ fresh: true });
    assert.deepEqual([found.delivery, found.deliveryRead, found.unread], [null, null, ['delivery']]);
  });
  test('a key that is no number of an issue never reaches the program', async () => {
    const w = world({ readings: [recorded(one('mergeable', '--json'))], tasks: [taskOf('x', { key: '--json' })] });
    assert.deepEqual([(await w.read({ fresh: true }, 'x')).deliveryRead.confirmed, w.changesAsked], [false, []]);
  });
});

describe('a second kind of file on the same branch', () => {
  test('comes out of the same reading, damaged steps or not', async () => {
    const others = { withdrawals: [{ path: 'withdrawals/70/1.json', state: 'read', text: '{}' }] };
    const w = world({ readings: [{ ...recorded(one('merged')), problems: [{ path: 'tasks/71/1.json', message: 'not JSON' }], others }] });
    const reading = await w.record.read({ fresh: true });
    assert.deepEqual([(await w.page()).deliveryRead.answer, reading.state, reading.others, w.asked.length], ['damaged', 'read', others, 1]);
  });
  test('is "not read" for both alike, also before the first answer and when the app itself failed', async () => {
    const off = world({ readings: [{ state: 'not-read', reason: 'timeout' }] });
    assert.equal((await off.record.read()).reason, 'reading');
    const { state, reason } = await off.record.read({ fresh: true });
    assert.deepEqual([state, reason], ['not-read', 'timeout']);
    await assert.rejects(world({ readings: [new Error('a mistake')] }).record.read({ fresh: true }), /a mistake/);
  });
});

test('where nothing reads the record, no fact is given and nothing fails', async () => {
  const facts = createFacts({ tasks: { store: { read: async () => taskOf('70') } }, digest: { sha256: () => 'x' }, runOf: () => null, latestOf: async () => 'ok', approvalsOf: async () => [] });
  assert.equal(createRecord({ tasks: { facts } }), null);
  const found = await facts.read('70');
  assert.deepEqual([found.delivery, found.unread, 'deliveryRead' in found], [null, [], false]);
});
