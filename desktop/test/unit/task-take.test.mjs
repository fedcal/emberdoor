/** Taking a task (screen E-09): what changes, and what is sent through the one path for writing. Everything is invented. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { sortItem } from '../../src/core/tasks/github-task.mjs';
import { isGithubChange } from '../../src/core/tasks/github-write-paths.mjs';
import { mapsOf } from '../../src/core/tasks/state-map.mjs';
import { problemsOf } from '../../src/core/tasks/task.mjs';
import { isOpenWork, overLimit, takeOf } from '../../src/core/tasks/take.mjs';
import { commands } from '../../src/parts/taskTake/computer.mjs';

const ME = { provider: 'github', accountId: '7' };
const maps = mapsOf({ found: { state: 'read', text: JSON.stringify({ stepStates: { 'in-analysis': 'In Progress' } }) }, delivery: null });
const task = ({ key = '1', state = 'Todo', assignees = [], projectItem = 'PVTI_a' } = {}) => ({
  id: `github:example/orders#${key}`, key,
  source: { provider: 'github', place: 'example/orders', sourceId: key, projectItem, url: `https://github.com/example/orders/issues/${key}` },
  fields: { title: { read: `Task ${key}` }, state: { read: state }, assignees: { read: assignees } }, comments: [],
});
const local = (state = null) => ({ id: 'local:#LOCAL-t2222b', key: 'LOCAL-t2222b', source: { provider: 'local', projectItem: null }, fields: { title: { read: 'Mine' }, state: { read: state }, assignees: { read: [] } }, comments: [] });

describe('what taking a task changes', () => {
  test('the person first, then the state of the board', () => {
    const plan = takeOf({ task: task(), me: ME, maps });
    assert.deepEqual([plan.state, plan.changes.map(({ kind }) => kind)], ['ready', ['assignee', 'state']]);
    assert.deepEqual(plan.changes[0], { kind: 'assignee', place: 'example/orders', target: 'github:example/orders#1', with: { from: [], to: ['7'] } });
    assert.deepEqual(plan.changes[1].with, { item: 'PVTI_a', from: 'Todo', to: 'In Progress' });
  });
  test('each change has the closed form that the one path for writing asks for', () => {
    for (const change of takeOf({ task: task({ assignees: ['9'] }), me: ME, maps, takeOver: true }).changes) assert.ok(isGithubChange(change), change.kind);
  });
  test('an item without a status had none before, and an issue outside a board keeps its state', () => {
    assert.equal(takeOf({ task: task({ state: 'open' }), me: ME, maps }).changes[1].with.from, null);
    assert.deepEqual(takeOf({ task: task({ state: 'open', projectItem: null }), me: ME, maps: mapsOf({ found: { state: 'absent' }, delivery: null }) }).changes.map(({ kind }) => kind), ['assignee']);
  });
  test('what is there already is not written again', () => {
    assert.deepEqual(takeOf({ task: task({ assignees: ['7'] }), me: ME, maps }).changes.map(({ kind }) => kind), ['state']);
    assert.equal(takeOf({ task: task({ assignees: ['7'], state: 'In Progress' }), me: ME, maps }).state, 'mine');
  });
  test('of somebody else it is taken only when the person chose so', () => {
    const plan = takeOf({ task: task({ assignees: ['9'] }), me: ME, maps });
    assert.deepEqual([plan.state, plan.holders, plan.changes], ['taken', ['9'], []]);
    assert.deepEqual(takeOf({ task: task({ assignees: ['9'] }), me: ME, maps, takeOver: true }).changes[0].with, { from: ['9'], to: ['7'] });
  });
  test('without a state for "in analysis", or without an account, nothing is planned', () => {
    const none = mapsOf({ found: { state: 'absent' }, delivery: null });
    assert.equal(takeOf({ task: task(), me: ME, maps: none }).state, 'no-map');
    assert.equal(takeOf({ task: task(), me: ME, maps: { state: 'unreadable' } }).state, 'map-unread');
    assert.equal(takeOf({ task: task(), me: null, maps }).state, 'no-me');
    assert.equal(takeOf({ task: { ...task(), fields: { ...task().fields, assignees: { read: null } } }, me: ME, maps }).state, 'holder-unread');
  });
  test('a task of this computer sends nothing', () => {
    assert.deepEqual([takeOf({ task: local(), me: null, maps }).state, takeOf({ task: local(), me: null, maps }).changes], ['local', []]);
    assert.equal(takeOf({ task: local('in_analysis'), me: null, maps }).state, 'mine');
  });
  test('open work is what was begun and is not over, and the limit warns from the next one', () => {
    assert.deepEqual(['to-do', 'in-analysis', 'ready-to-merge', 'stopped', 'done', 'cancelled'].map(isOpenWork), [false, true, true, false, false, false]);
    assert.deepEqual([overLimit(1, 2), overLimit(2, 2), overLimit(9, null)], [false, true, false]);
  });
  /**
   * The shape of an item as https://docs.github.com/en/rest/projects/items gives it: `id` a number, `node_id` a string. The
   * write takes "the node ID of the item" (docs, using the API to manage Projects), whose example is the one used here.
   */
  test('the item of a board is kept by the node id, which is what the write of a state names', () => {
    const item = { id: 17, node_id: 'PVTI_lADOANN5s84ACbL0zgBVd94', content_type: 'Issue', content: { number: 1, repository_url: 'https://api.github.com/repos/example/orders' } };
    const { projectItem } = sortItem(item, { repository: 'example/orders' });
    assert.equal(projectItem, item.node_id);
    const [, state] = takeOf({ task: task({ projectItem }), me: ME, maps }).changes;
    assert.equal(state.with.item, item.node_id);
    assert.ok(isGithubChange(state));
  });
});

const PROJECT = { seen: () => '/work/orders', folder: () => '/work/orders' };
function app({ tasks = [task()], fresh, card, limit = null, results = {}, prepared = {}, me = ME, refuses = false, disk = false } = {}) {
  const records = new Map(tasks.map((one) => [one.id, structuredClone(one)]));
  const [log, givers] = [{ prepared: [], sent: [], history: [], told: [] }, new Map()];
  const writes = {
    prepare: async (change) => {
      if (prepared[change.kind]) return prepared[change.kind];
      log.prepared.push(change);
      return { state: 'ready', preview: { id: change.kind, account: 'octocat', calls: [{ what: change.kind, before: 'before', after: 'after' }] } };
    },
    send: async (id) => { log.sent.push(id); return results[id] ?? { outcome: 'done', writeId: `w-${id}` }; },
    look: async (writeId) => ({ outcome: 'done', writeId }),
  };
  const given = {
    project: PROJECT, tell: (name) => log.told.push(name),
    tasks: {
      writes,
      history: { add: async (id, entry) => log.history.push([id, entry]) },
      facts: {
        give: (name, read) => givers.set(name, read),
        read: async (id) => records.get(id) && { task: records.get(id), mapped: records.get(id).fields.state.read === 'In Progress' ? ['in_analysis'] : null, analysis: null, approvals: null, delivery: null, run: null, me, taskNow: null, unread: [] },
      },
      store: {
        entries: async () => ({ tasks: [...records.values()].map(({ id, key }) => ({ id, key })), whole: true }),
        read: async (id) => records.get(id) ?? null,
        save: async (some) => {
          if (disk) throw new Error('ENOSPC');
          if (refuses) return { repaired: [], refused: some.map(({ id, key }) => ({ id, key, problems: ['title'] })) };
          some.forEach((one) => records.set(one.id, one));
          return { repaired: [], refused: [] };
        },
      },
    },
  };
  const adapters = {
    githubRead: {
      abilities: async () => (me ? { state: 'ok', value: { account: me } } : { state: 'not-read', reason: 'not-signed-in' }),
      read: async (id) => (fresh ? fresh(id) : { state: 'ok', value: structuredClone(records.get(id)) }),
    },
    mainBranchFile: {
      read: async (folder, name) => ({ state: 'read', text: JSON.stringify(name === 'tracker.json' ? { stepStates: { 'in-analysis': 'In Progress' } } : {}) }),
    },
    card: async (one) => (card ? card(one) : { ok: true, value: records.get(one.id).fields.state.read }),
    rulesOf: () => ({ wasRead: true, limits: { openTasksEach: limit } }),
    delivery: { text: async () => null },
  };
  const all = commands(given, adapters);
  const run = (name, input = {}) => all[`taskTake.${name}`]({ id: tasks[0].id, ...input });
  return { run, log, records, givers };
}

describe('taking a task in the app', () => {
  test('shows the calls first, and sends the person and then the state', async () => {
    const host = app();
    const view = await host.run('read');
    assert.deepEqual([view.state, view.rows.map(({ what }) => what), host.log.sent], ['ready', ['assignee', 'state'], []]);
    assert.equal((await host.run('take')).outcome, 'done');
    assert.deepEqual(host.log.sent, ['assignee', 'state']);
    const kept = host.records.get(task().id);
    assert.deepEqual([kept.fields.assignees.read, kept.fields.state.read], [['7'], 'In Progress']);
    assert.ok(host.log.told.includes('tasks'));
  });
  test('each change names the rule of taking, and what went by itself is told', async () => {
    const byRule = (id) => ({ outcome: 'done', writeId: `w-${id}`, by: 'rule' });
    const host = app({ results: { state: byRule('state') } });
    await host.run('read');
    assert.deepEqual(host.log.prepared.map(({ because }) => because), ['taking', 'taking']);
    assert.deepEqual(await host.run('take'), { outcome: 'done', done: ['assignee', 'state'], alone: ['state'] });
    const half = app({ results: { assignee: byRule('assignee'), state: { outcome: 'refused', writeId: 'w', calls: [{ what: 'state', outcome: 'refused', reason: 'no-right' }] } } });
    await half.run('read');
    const answer = await half.run('take');
    assert.deepEqual([answer.outcome, answer.done, answer.alone], ['refused', ['assignee'], ['assignee']]);
    const pressed = app();
    await pressed.run('read');
    assert.deepEqual((await pressed.run('take')).alone, []);
  });
  const left = (id, outcome, call = outcome) => ({ outcome, writeId: `w-${id}`, by: 'rule', calls: [{ what: id, outcome: call }] });
  test('what a rule sent is told also when it did not end well', async () => {
    for (const outcome of ['unknown', 'refused']) {
      const host = app({ results: { assignee: left('assignee', outcome) } });
      await host.run('read');
      assert.deepEqual((await host.run('take')).alone, ['assignee'], outcome);
    }
    const both = app({ results: { assignee: left('assignee', 'done'), state: left('state', 'unknown') } });
    await both.run('read');
    assert.deepEqual((await both.run('take')).alone, ['assignee', 'state']);
    const stayed = app({ results: { assignee: left('assignee', 'not-done', 'not-sent') } });
    await stayed.run('read');
    assert.deepEqual((await stayed.run('take')).alone, [], 'what never left is not said to have gone');
  });
  test('what a rule sent is told also when it could not be kept here, and nothing else is sent', async () => {
    for (const failing of [{ refuses: true }, { disk: true }]) {
      const host = app({ ...failing, results: { assignee: left('assignee', 'done') } });
      await host.run('read');
      assert.deepEqual(await host.run('take'), { outcome: 'not-kept', done: ['assignee'], alone: ['assignee'], left: ['state'] });
      assert.deepEqual(host.log.sent, ['assignee']);
    }
  });
  test('who has it is read again from the platform before anything is planned', async () => {
    const host = app({ fresh: () => ({ state: 'ok', value: task({ assignees: ['9'] }) }) });
    assert.deepEqual([(await host.run('read')).state, host.log.prepared], ['taken', []]);
  });
  test('when who has it cannot be read, it is not taken', async () => {
    const host = app({ fresh: () => ({ state: 'not-read', reason: 'no-network' }) });
    const view = await host.run('read');
    assert.deepEqual([view.state, view.reason, (await host.run('take')).outcome], ['unread', 'no-network', 'stale']);
  });
  test('taken by another between the preview and the yes: the next call is not sent', async () => {
    const host = app({ results: { assignee: { outcome: 'refused', writeId: 'w', calls: [{ what: 'assignee', outcome: 'not-sent', reason: 'changed', detail: 'changed-by-another' }] } } });
    await host.run('read');
    const answer = await host.run('take');
    assert.deepEqual([answer.outcome, answer.failed, answer.done, host.log.sent], ['refused', 'assignee', [], ['assignee']]);
    assert.deepEqual(host.records.get(task().id).fields.assignees.read, []);
  });
  test('one call of two fails: the next reading offers only that one', async () => {
    const host = app({ results: { state: { outcome: 'refused', writeId: 'w', calls: [{ what: 'state', outcome: 'refused', reason: 'no-right' }] } } });
    await host.run('read');
    assert.deepEqual((await host.run('take')).done, ['assignee']);
    assert.deepEqual((await host.run('read')).rows.map(({ what }) => what), ['state']);
  });
  test('an answer that never came is said as not known, and can be looked at', async () => {
    const host = app({ results: { assignee: { outcome: 'unknown', writeId: 'w-1', calls: [] } } });
    await host.run('read');
    const answer = await host.run('take');
    assert.deepEqual([answer.outcome, answer.writeId, host.log.sent], ['unknown', 'w-1', ['assignee']]);
    assert.equal((await host.run('look', { writeId: 'w-1' })).outcome, 'done');
  });
  test('the limit warns and does not forbid: with a reason it goes, and the reason is kept', async () => {
    const other = task({ key: '2', state: 'In Progress', assignees: ['7'] });
    const host = app({ tasks: [task(), other], limit: 1 });
    const view = await host.run('read');
    assert.deepEqual([view.limit, view.open.map(({ key }) => key), view.over], [1, ['2'], true]);
    assert.equal((await host.run('take')).outcome, 'why');
    assert.deepEqual(host.log.sent, []);
    assert.equal((await host.run('take', { why: 'it is urgent' })).outcome, 'done');
    assert.deepEqual(host.log.history.map(([, entry]) => [entry.what, entry.why]), [['over-limit', 'it is urgent']]);
  });
  test('who has it is said by name, and after taking it over the record is still whole', async () => {
    const theirs = { ...task({ assignees: ['9'] }), comments: [], unread: [], readAt: '2026-01-01T00:00:00Z', names: { 9: 'bob' } };
    theirs.fields.text = { read: '' };
    assert.deepEqual(problemsOf(theirs), []);
    const host = app({ tasks: [theirs] });
    assert.deepEqual((await host.run('read')).holders, ['bob']);
    await host.run('read', { takeOver: true });
    await host.run('take');
    assert.deepEqual(problemsOf(host.records.get(theirs.id)), []);
  });
  test('a card moved since the import is read again, shown, and planned from', async () => {
    const host = app({ card: () => ({ ok: true, value: 'Review' }) });
    const view = await host.run('read');
    assert.deepEqual([view.state, view.moved, host.log.prepared[1].with.from], ['ready', { from: 'Todo', to: 'Review' }, 'Review']);
  });
  test('a card kept by its number, as an earlier import did, asks for a new import and reads nothing', async () => {
    let asked = 0;
    const host = app({ tasks: [task({ projectItem: '17' })], card: () => { asked += 1; return { ok: true, value: 'Todo' }; } });
    assert.deepEqual([(await host.run('read')).state, asked, host.log.prepared], ['old-card', 0, []]);
  });
  test('when the platform already has everything that was planned, the task is mine and nothing is offered', async () => {
    const no = { state: 'refused', reason: 'already-so' };
    const host = app({ prepared: { assignee: no, state: no } });
    const view = await host.run('read');
    assert.deepEqual([view.state, view.rows, (await host.run('take')).outcome], ['mine', undefined, 'stale']);
  });
  test('a card that cannot be read stops the take, and nothing is planned', async () => {
    const host = app({ card: () => ({ ok: false, reason: 'no-network' }) });
    const view = await host.run('read');
    assert.deepEqual([view.state, view.reason, host.log.prepared], ['unread', 'no-network', []]);
  });
  test('when only the state is left, who has it is read again, and a change stops it', async () => {
    let holder = '7';
    const host = app({ fresh: () => ({ state: 'ok', value: task({ assignees: [holder] }) }), tasks: [task({ assignees: ['7'] })] });
    assert.deepEqual((await host.run('read')).rows.map(({ what }) => what), ['state']);
    holder = '9';
    const answer = await host.run('take');
    assert.deepEqual([answer.outcome, answer.detail, answer.left, host.log.sent], ['refused', 'changed-by-another', ['state'], []]);
  });
  test('when who has it cannot be read again, the state is not written', async () => {
    let down = false;
    const host = app({ fresh: () => (down ? { state: 'not-read', reason: 'no-network' } : { state: 'ok', value: task({ assignees: ['7'] }) }), tasks: [task({ assignees: ['7'] })] });
    await host.run('read');
    down = true;
    assert.deepEqual([(await host.run('take')).reason, host.log.sent], ['no-network', []]);
  });
  /** Who has the task is `after` from the moment that the state was sent. */
  const passing = (after, more = {}) => {
    const mine = { ...task({ assignees: ['7'] }), comments: [], unread: [], readAt: '2026-01-01T00:00:00Z' };
    mine.fields.text = { read: '' };
    const host = app({ tasks: [mine], fresh: () => (host.log.sent.includes('state') ? after() : { state: 'ok', value: task({ assignees: ['7'] }) }), ...more });
    return host;
  };
  test('somebody else has it by the time the state was written: it is said, and noted', async () => {
    const host = passing(() => ({ state: 'ok', value: { ...task({ assignees: ['9'] }), names: { 9: 'bob' } } }));
    await host.run('read');
    assert.deepEqual(await host.run('take'), { outcome: 'done', done: ['state'], alone: [], holders: ['bob'] });
    const kept = host.records.get(task().id);
    assert.deepEqual([kept.fields.state.read, kept.fields.assignees.read, kept.names, problemsOf(kept)], ['In Progress', ['9'], { 9: 'bob' }, []]);
    const beside = passing(() => ({ state: 'ok', value: task({ assignees: ['7', '9'] }) }));
    await beside.run('read');
    assert.deepEqual((await beside.run('take')).holders, ['7', '9'], 'somebody beside the person counts too');
    // Jira says so of a task with more comments than it gives: who has the task is known all the same.
    const inPart = (assignees) => passing(() => ({ state: 'partial', reason: 'too-large', value: { ...task({ assignees }), names: { 9: 'bob' } } }));
    const other = inPart(['9']);
    await other.run('read');
    assert.deepEqual([(await other.run('take')).holders, other.records.get(task().id).fields.assignees.read], [['bob'], ['9']], 'a reading in part has the people');
    const same = inPart(['7']);
    await same.run('read');
    assert.deepEqual(await same.run('take'), { outcome: 'done', done: ['state'], alone: [] }, 'nothing changed, and nothing is said');
    const nobody = passing(() => ({ state: 'ok', value: task({ assignees: [] }) }));
    await nobody.run('read');
    assert.deepEqual((await nobody.run('take')).holders, []);
  });
  test('a state that a rule let go, on a task that somebody else has by then: the answer says both', async () => {
    const byRule = { outcome: 'done', writeId: 'w', by: 'rule' };
    const host = passing(() => ({ state: 'ok', value: { ...task({ assignees: ['9'] }), names: { 9: 'bob' } } }), { results: { state: byRule } });
    await host.run('read');
    assert.deepEqual(await host.run('take'), { outcome: 'done', done: ['state'], alone: ['state'], holders: ['bob'] });
  });
  test('who has it after the state was written could not be read: it is said, and nothing is noted', async () => {
    const lost = { ...task(), fields: { ...task().fields, assignees: { read: null } } };
    for (const after of [() => ({ state: 'not-read', reason: 'no-network' }), () => ({ state: 'ok', value: lost }), () => { throw new Error('later'); }]) {
      const host = passing(after);
      await host.run('read');
      assert.deepEqual(await host.run('take'), { outcome: 'done', done: ['state'], alone: [], holders: null });
      assert.deepEqual(host.records.get(task().id).fields.assignees.read, ['7']);
    }
    const same = app();
    await same.run('read');
    assert.deepEqual(await same.run('take'), { outcome: 'done', done: ['assignee', 'state'], alone: [] }, 'nothing is said when nothing changed');
  });
  test('a no to the second question tells what was written and what was not', async () => {
    const host = app({ results: { state: { outcome: 'cancelled' } } });
    await host.run('read');
    const answer = await host.run('take');
    assert.deepEqual([answer.outcome, answer.done, answer.left], ['cancelled', ['assignee'], ['state']]);
  });
  test('what was shown is sent once, and only for its own task', async () => {
    const host = app();
    await host.run('read');
    assert.equal((await host.run('take', { id: 'github:example/orders#2' })).outcome, 'stale');
    await host.run('take');
    assert.equal((await host.run('take')).outcome, 'stale');
    assert.equal(host.log.sent.length, 2);
  });
  test('a task of this computer changes only here, counts, and sends nothing', async () => {
    const host = app({ tasks: [local()], me: null });
    assert.equal((await host.run('read')).state, 'local');
    assert.equal((await host.run('take')).outcome, 'done');
    assert.deepEqual([host.records.get(local().id).fields.state.read, host.log.prepared, host.log.sent], ['in_analysis', [], []]);
  });
  test('a record that is refused, or a full disk, is said after the first change, and the second is not sent', async () => {
    for (const failing of [{ refuses: true }, { disk: true }]) {
      const host = app(failing);
      await host.run('read');
      await assert.rejects(host.run('take'), /take-not-kept/);
      assert.deepEqual([host.log.sent, host.log.told], [['assignee'], []]);
    }
  });
  test('a task that was said to be gone, and was found to take it, is not gone any more', async () => {
    const host = app({ tasks: [{ ...task(), notFoundSince: '2026-12-25T10:00:00Z' }] });
    await host.run('read');
    await host.run('take');
    assert.equal(Object.hasOwn(host.records.get(task().id), 'notFoundSince'), false);
  });
  test('a write that cannot be prepared is said, and nothing is sent', async () => {
    const host = app({ prepared: { state: { state: 'no', reason: 'no-right', detail: 'project-scope' } } });
    const view = await host.run('read');
    assert.deepEqual([view.state, view.reason, view.detail, host.log.sent], ['refused', 'no-right', 'project-scope', []]);
  });
  test('gives the account of this computer on the platform of a task', async () => {
    const host = app();
    assert.deepEqual(await host.givers.get('me')(task()), ME);
    assert.equal(await host.givers.get('me')(local()), null);
    await assert.rejects(app({ me: null }).givers.get('me')(task()));
  });
});
