/**
 * The panel of the merge and that of the ways back on one page, over one history: what the first has sent, the second counts,
 * also while the delivery record is behind. GitHub is invented.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGithubCalls } from '../../src/computer/tasks/github-calls.mjs';
import { createGithubMerge } from '../../src/computer/tasks/github-merge.mjs';
import { commands as backCommands } from '../../src/parts/taskBack/computer.mjs';
import { commands as mergeCommands } from '../../src/parts/taskMerge/computer.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createWrites } from '../../src/services/tasks/writes.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { givenOf } from '../tasks/github.mjs';
import { createMergeGithub, HEAD, TASK } from '../tasks/merge-github.mjs';

const RECORD = {
  id: TASK, key: '70', source: { provider: 'github', place: 'example/orders', sourceId: '70', projectItem: 'PVTI_a', url: null },
  fields: { title: { read: 'Invented' }, text: { read: '' }, state: { read: 'In Progress' }, assignees: { read: [] } }, comments: [], unread: [], readAt: '2026-12-25T08:00:00Z',
};
const STATES = { 'to-do': 'Todo', 'ready-to-merge': 'In Progress', done: 'Done', stopped: 'Blocked', cancelled: 'Dropped' };

function page({ press = () => true } = {}) {
  const facts = { task: RECORD, mapped: ['mergeable'], analysis: null, approvals: [], taskNow: `sha256:${'b'.repeat(64)}`, delivery: { state: 'mergeable', since: '2026-12-25T08:00:00Z' }, deliveryRead: { answer: 'known', confirmed: true, change: 'none', released: false }, run: null, me: { provider: 'github', accountId: '583231' }, unread: [] };
  const github = createMergeGithub();
  const asked = [];
  const here = { folder: '/work/orders' };
  github.pull = { ...github.pull, head: { ...github.pull.head, ref: '70' } };
  const now = () => new Date('2026-12-25T10:00:00Z');
  const { store: dataStore } = createMemoryStore();
  const history = createHistory({ dataStore, now });
  const writes = createWrites({ dataStore, askToConfirm: async () => press(), tasks: { history, store: {} }, now, githubMerge: createGithubMerge(givenOf(), { startProgram: github.startProgram, now, wait: async () => {} }) });
  const given = { project: { seen: () => '/work/orders', folder: () => here.folder }, tell: () => {}, delivery: { text: async () => null }, tasks: { store: { read: async () => RECORD }, facts: { read: async (id, how) => { asked.push(how); here.onRead?.(); return { ...facts }; } }, history, writes } };
  const all = {
    ...backCommands(given, { mainBranchFile: { read: async () => ({ state: 'read', text: JSON.stringify({ stepStates: STATES }) }) } }),
    ...mergeCommands(given, { calls: createGithubCalls({ gh: { start: (args, options) => github.startProgram('gh', args, options) }, now }), work: { read: async () => ({ state: 'found', commit: HEAD }) }, files: async () => [] }),
  };
  const back = async () => { const { can, cannot } = await all['taskBack.read']({ id: TASK }); return { can: can.map(({ way }) => way), why: Object.fromEntries(cannot.map(({ way, why }) => [way, why])) }; };
  async function merge() { await all['taskMerge.read']({ id: TASK }); return all['taskMerge.merge']({ id: TASK, head: HEAD }); }
  return { all, back, merge, facts, github, history, writes, asked, here };
}

test('after a merge from this page the task is not cancelled, though the record still says that it can be merged', async () => {
  const s = page();
  assert.deepEqual((await s.back()).can, ['pause', 'cancel']);
  assert.equal((await s.merge()).outcome, 'done');
  assert.equal((await s.all['taskMerge.read']({ id: TASK })).state, 'merged');
  const { can, why } = await s.back();
  assert.deepEqual([can, why.cancel, why.pause], [['revert'], 'merged', 'merged']);
  await assert.rejects(s.all['taskBack.prepare']({ id: TASK, way: 'cancel', reason: 'Nobody needs it' }), /unexpected/);
});

test('a merge whose end nobody knows reads as not known, never as not merged, also when it was let go', async () => {
  const s = page();
  s.github.goes = 'lost';
  const { outcome, writeId } = await s.merge();
  assert.equal(outcome, 'unknown');
  const isNotKnown = async (name) => { const { can, why } = await s.back(); assert.deepEqual([can, why.cancel, why.revert, why.previous], [['pause'], 'merge-unclear', 'merge-unclear', 'merge-unclear'], name); };
  await isNotKnown('unknown');
  const [line] = (await s.history.read(TASK)).entries;
  await s.history.add(TASK, { ...line, letGo: '2026-12-25T10:05:00Z' });
  await isNotKnown('let go');
  s.github.goes = 'done';
  await s.writes.look(writeId);
  assert.equal((await s.back()).why.cancel, 'merged', 'a look has found it');
});

test('a merge that is only in the list of the open writes counts too, and so does a list or a history that cannot be read', async () => {
  const open = (answer) => (s) => { s.writes.open = async () => answer; };
  const cases = {
    'open, of this task': open({ state: 'ok', writes: [{ task: TASK, kind: 'merge', outcome: 'unknown' }] }),
    'a list that cannot be read': open({ state: 'not-read' }),
    'a history with lines that were lost': (s) => { s.history.read = async () => ({ state: 'damaged', entries: [] }); },
    'a history of a later app': (s) => { s.history.read = async () => ({ state: 'newer', entries: [] }); },
  };
  for (const [name, change] of Object.entries(cases)) {
    const s = page();
    change(s);
    const { can, why } = await s.back();
    assert.deepEqual([can, why.cancel], [['pause'], 'merge-unclear'], name);
  }
  const s = page();
  open({ state: 'ok', writes: [{ task: 'github:example/orders#71', kind: 'merge', outcome: 'unknown' }, { task: TASK, kind: 'comment', outcome: 'unknown' }] })(s);
  assert.deepEqual((await s.back()).can, ['pause', 'cancel'], 'those of another task, and other writes, say nothing of it');
});

test('a merge that was refused or not wanted changes nothing', async () => {
  const no = page({ press: () => false });
  assert.equal((await no.merge()).outcome, 'cancelled');
  assert.deepEqual((await no.back()).can, ['pause', 'cancel']);
  const refused = page();
  await refused.history.add(TASK, { what: 'write', id: 'w', write: { writeId: 'w', outcome: 'refused', account: 'octocat', at: '2026-12-25T09:00:00Z', by: 'press', calls: [], kind: 'merge', place: 'example/orders', target: 'pull/118' } });
  assert.deepEqual((await refused.back()).can, ['pause', 'cancel']);
});

test('a record that went on after the merge is not contradicted, and still nothing says that the code is not merged', async () => {
  const s = page();
  await s.merge();
  // A release that was not accepted sends the task back to its development.
  s.facts.delivery = { state: 'in_development', since: '2026-12-25T12:00:00Z' };
  const { can, why } = await s.back();
  assert.deepEqual([can, why.cancel, why.revert], [['pause'], 'merge-unclear', 'merge-unclear']);
  s.facts.delivery = { state: 'delivered', since: '2026-12-25T12:00:00Z' };
  assert.equal((await s.back()).why.cancel, 'merged');
});

test('both panels read what is there now, each time', async () => {
  const s = page();
  await s.back();
  await s.merge();
  await s.all['taskBack.prepare']({ id: TASK, way: 'resume' }).catch(() => {});
  assert.ok(s.asked.length >= 5);
  assert.deepEqual(s.asked.filter((how) => how?.fresh !== true), []);
});

/** What can become true while the question of the system is open, which a person can leave there for an hour. */
const MEANWHILE = {
  'the record says that it is merged': { delivery: { state: 'merged', since: '2026-12-25T09:59:00Z' } },
  'the record and GitHub do not agree any more': { delivery: null, deliveryRead: { answer: 'contradictory', confirmed: null, change: 'merged' }, unread: ['delivery'] },
  'the approvals cannot be read': { approvals: null, unread: ['approvals'] },
  'agents begin to work': { run: { phase: 'code', waiting: 0 } },
};
for (const [name, more] of Object.entries(MEANWHILE)) {
  test(`after the yes everything is read once more, and nothing is merged when ${name}`, async () => {
    const s = page({ press: () => { Object.assign(s.facts, more); return true; } });
    const { outcome, reason, detail } = await s.merge();
    assert.deepEqual([outcome, reason, detail, s.github.sent], ['refused', 'changed', 'changed-since', []]);
  });
}
test('and when it cannot be read again at all, nothing is merged either', async () => {
  const s = page({ press: () => { s.facts.task = null; return true; } });
  assert.deepEqual([(await s.merge()).outcome, s.github.sent], ['refused', []]);
});

test('and when another copy of the same repository was opened, whose facts would let it go, nothing is merged', async () => {
  const s = page({ press: () => { s.here.folder = '/work/orders-too'; return true; } });
  const { outcome, reason, detail } = await s.merge();
  assert.deepEqual([outcome, reason, detail, s.github.sent], ['refused', 'changed', 'changed-since', []]);
});
test('nor when that copy is opened while everything is read again, or was there for a part of it', async () => {
  for (const after of ['/work/orders-too', '/work/orders']) {
    const s = page({ press: () => { s.here.folder = after === '/work/orders' ? '/work/orders-too' : '/work/orders'; s.here.onRead = () => { s.here.folder = after; }; return true; } });
    assert.deepEqual([(await s.merge()).outcome, s.github.sent], ['refused', []], after);
  }
});
