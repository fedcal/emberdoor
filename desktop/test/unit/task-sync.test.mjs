/** Reading one task again, choosing, and sending (slice W4), over the real store, history and writes, with stand-ins of the platform. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isGithubChange } from '../../src/core/tasks/github-write-paths.mjs';
import { written } from '../../src/core/tasks/merge-fields.mjs';
import { canBeSent, changesOf } from '../../src/parts/taskSync/changes.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { opened, START } from '../tasks/sync-app.mjs';
import { TASK } from '../tasks/writes-app.mjs';

describe('reading again', () => {
  test('nothing changed: it says so, makes no copy, and keeps the time of the reading', async () => {
    const it = await opened();
    const view = await it.call('read');
    assert.deepEqual([view.state, view.last.state, view.last.changed, view.conflicts, view.toSend, view.silentSince], ['read', 'ok', [], [], [], null]);
    assert.equal(view.readAt, '2026-12-25T08:00:00Z');
    assert.equal((await it.store.entries()).tasks.length, 1);
    assert.deepEqual(it.told, ['task']);
  });

  test('changes to different fields are both kept, and nothing asks', async () => {
    const it = await opened();
    await it.here('title', 'B');
    it.there('text', 'y');
    const view = await it.call('read');
    assert.deepEqual([view.conflicts, view.toSend.map(({ name, mine }) => [name, mine]), view.last.changed], [[], [['title', 'B']], [{ name: 'text', before: 'x', now: 'y' }]]);
  });

  test('the same field on both sides gives three values, and neither of the two is chosen', async () => {
    const it = await opened();
    await it.here('title', 'B');
    it.there('title', 'C');
    const { conflicts: [one], toSend } = await it.call('read');
    assert.deepEqual([one.name, one.base, one.mine, one.read, toSend], ['title', 'A', 'B', 'C', []]);
    assert.deepEqual(await it.field('title'), { read: 'C', base: 'A', mine: 'B' });
    assert.deepEqual(it.writer.asked, [], 'nobody spoke of writing');
  });

  test('a task that is not found stays, as it was read last, and is never said to be deleted', async () => {
    const it = await opened();
    const before = await it.store.read(TASK);
    it.net.on = true;
    const gone = await opened({ tasks: [taskFrom(START)] });
    await gone.store.save([taskFrom({ ...START, sourceId: '99' })]);
    const view = await gone.call('read', { id: 'github:example/orders#99' });
    assert.deepEqual([view.state, view.last.state, view.last.reason, view.readAt], ['read', 'not-read', 'not-found-or-no-right', before.readAt]);
    assert.equal((await gone.store.entries()).tasks.length, 2);
  });

  test('what an import changed while the platform was asked is not lost', async () => {
    const it = await opened();
    it.net.during = async () => { it.net.during = () => {}; await it.here('text', 'mine'); };
    await it.call('read');
    assert.deepEqual(await it.field('text'), { read: 'x', base: 'x', mine: 'mine' });
  });

  test('a project that was closed meanwhile gets nothing', async () => {
    const it = await opened();
    it.net.during = () => it.close();
    await assert.rejects(it.call('read'), /other-project/);
    assert.deepEqual((await it.store.entries()).tasks, []);
  });

  test('a task that is only here, one of a platform that nobody reads yet, and one that is not here', async () => {
    const it = await opened({ tasks: [taskFrom(START), taskFrom({ provider: 'jira', place: 'example.atlassian.net/PRE', sourceId: 'PRE-70' })] });
    assert.equal((await it.call('state', { id: 'local:#LOCAL-t22222' })).state, 'gone');
    assert.equal((await it.call('state', { id: 'jira:example.atlassian.net/PRE#PRE-70' })).state, 'no-way');
    await assert.rejects(it.call('read', { id: 'jira:example.atlassian.net/PRE#PRE-70' }), /unexpected/);
    await assert.rejects(it.call('state', { project: '/work/other' }), /other-project/);
  });
});

describe('without a network', () => {
  test('the copy stays with its time, the app says since when, and asks again by itself only to read', async () => {
    const it = await opened();
    await it.here('title', 'B');
    it.net.on = false;
    const view = await it.call('read');
    assert.deepEqual([view.last.reason, view.silentSince, view.readAt, view.toSend.length], ['no-network', '2026-12-25T11:50:00Z', '2026-12-25T08:00:00Z', 1]);
    await it.minute();
    assert.deepEqual([it.net.reads, (await it.call('state')).silentSince, it.waiting.length], [2, '2026-12-25T11:50:00Z', 1], 'since the first silence, not the last');
  });

  test('when it comes back nothing is sent and nobody is asked: the change waits', async () => {
    const it = await opened();
    await it.here('title', 'B');
    it.net.on = false;
    await it.call('read');
    it.net.on = true;
    await it.minute();
    const view = await it.call('state');
    assert.deepEqual([view.silentSince, view.last.isBack, view.toSend.map(({ mine }) => mine)], [null, true, ['B']]);
    assert.deepEqual([it.writer.asked, it.writer.sent, it.said.dialogs, it.waiting.length], [[], [], [], 0]);
    assert.ok(it.told.includes('taskSync'));
  });

  test('another project ends the asking', async () => {
    const it = await opened();
    it.net.on = false;
    await it.call('read');
    it.close();
    await it.minute();
    assert.deepEqual([it.net.reads, it.waiting.length], [1, 0]);
  });

  test('a choice is not kept, because nobody can say that the value is still the same', async () => {
    const it = await opened();
    await it.here('title', 'B');
    it.there('title', 'C');
    const view = await it.call('read');
    it.net.on = false;
    assert.deepEqual(await it.call('choose', { choices: it.pick(view, { title: { keep: 'mine' } }) }), { state: 'not-read', reason: 'no-network' });
    assert.deepEqual(await it.field('title'), { read: 'C', base: 'A', mine: 'B' });
  });
});

describe('choosing', () => {
  const both = async () => {
    const it = await opened();
    await it.here('title', 'B');
    await it.here('text', 'y');
    it.there('title', 'C');
    it.there('text', 'z');
    return { it, view: await it.call('read') };
  };

  test('each field on its own, and the text that was not chosen is in the history before anything changes', async () => {
    const { it, view } = await both();
    const answer = await it.call('choose', { choices: it.pick(view, { title: { keep: 'mine' }, text: { keep: 'theirs' } }) });
    assert.deepEqual(answer, { state: 'chosen', toSend: true });
    assert.deepEqual([await it.field('title'), await it.field('text')], [{ read: 'C', base: 'C', mine: 'B' }, { read: 'z' }]);
    const { entries } = await it.history.read(TASK);
    assert.deepEqual(entries.map(({ what, field, mine, theirs, chosen }) => [what, field, mine, theirs, chosen]), [['choice', 'title', 'B', 'C', 'B'], ['choice', 'text', 'y', 'z', 'z']]);
    assert.deepEqual(it.writer.sent, [], 'choosing sends nothing');
  });

  test('one without a choice stops all of them', async () => {
    const { it, view } = await both();
    const [first] = it.pick(view, { title: { keep: 'mine' }, text: { keep: 'mine' } });
    assert.deepEqual(await it.call('choose', { choices: [first] }), { state: 'missing', names: ['text'] });
    assert.deepEqual((await it.history.read(TASK)).entries, []);
  });

  test('a platform that changed again is seen: nothing is chosen, and the new value is there to look at', async () => {
    const { it, view } = await both();
    it.there('title', 'D');
    const choices = it.pick(view, { title: { keep: 'mine' }, text: { keep: 'theirs' } });
    assert.deepEqual(await it.call('choose', { choices }), { state: 'changed', names: ['title'] });
    assert.deepEqual([await it.field('title'), await it.field('text')], [{ read: 'D', base: 'A', mine: 'B' }, { read: 'z', base: 'x', mine: 'y' }]);
    assert.deepEqual((await it.history.read(TASK)).entries, []);
  });

  test('when the history cannot be written nothing changes, and a record that cannot be written says so', async () => {
    const { it, view } = await both();
    const choices = it.pick(view, { title: { keep: 'theirs' }, text: { keep: 'theirs' } });
    const { write } = it.memory.store;
    it.memory.store.write = async (collection, ...rest) => { if (collection === 'task-history') throw new Error('ENOSPC'); return write(collection, ...rest); };
    await assert.rejects(it.call('choose', { choices }), /sync-not-kept/);
    assert.equal((await it.field('title')).mine, 'B');
    let left = 3;
    it.memory.store.write = async (collection, ...rest) => { if (collection.startsWith('tasks-') && (left -= 1) < 2) throw new Error('ENOSPC'); return write(collection, ...rest); };
    await assert.rejects(it.call('choose', { choices }), /sync-not-kept/);
    it.memory.store.write = write;
    assert.equal((await it.call('choose', { choices })).state, 'chosen');
    assert.equal((await it.history.read(TASK)).entries.length, 2, 'the second try writes the same lines');
  });

  test('what is not a choice is refused', async () => {
    const { it, view: { conflicts: [{ seen }] } } = await both();
    for (const choices of [undefined, 'x', [null], [{ name: 'title' }], [{ name: 'title', keep: 'mine', seen: 7 }], [{ name: 'title', keep: 'own', own: ['x'], seen }], [{ name: 'nothing', keep: 'mine', seen }]]) await assert.rejects(it.call('choose', { choices }), /unexpected/);
  });

  test('a change is thrown away only after a yes, as it was seen, and its text is in the history', async () => {
    const it = await opened({ answer: false });
    await it.here('title', 'B');
    const { toSend: [{ seen }] } = await it.call('state');
    assert.deepEqual(await it.call('drop', { name: 'title', seen }), { state: 'cancelled' });
    assert.equal((await it.field('title')).mine, 'B');
    it.said.answer = true;
    assert.deepEqual(await it.call('drop', { name: 'title', seen: 'sha256:other' }), { state: 'changed' });
    assert.deepEqual(await it.call('drop', { name: 'title', seen }), { state: 'dropped' });
    assert.deepEqual(await it.field('title'), { read: 'A' });
    assert.equal((await it.history.read(TASK)).entries[0].mine, 'B');
    assert.deepEqual(it.said.dialogs[0].lines[0], ['confirm.taskSync.field.title', { mine: 'B' }]);
  });

  test('a change that became another one while the question was there is not thrown away', async () => {
    const it = await opened();
    await it.here('title', 'B');
    const { toSend: [{ seen }] } = await it.call('state');
    it.said.whileAsking = () => it.here('title', 'Better');
    assert.deepEqual(await it.call('drop', { name: 'title', seen }), { state: 'changed' });
    assert.deepEqual([(await it.field('title')).mine, (await it.history.read(TASK)).entries], ['Better', []]);
  });

  test('a record that the store refuses is never said to be saved', async () => {
    const it = await opened();
    await it.here('title', 'B');
    it.there('title', 'C');
    const { conflicts: [{ name, seen }] } = await it.call('read');
    it.said.refuses = true;
    await assert.rejects(it.call('choose', { choices: [{ name, seen, keep: 'mine' }] }), /sync-not-kept/);
    await assert.rejects(it.call('read'), /sync-not-kept/);
    assert.deepEqual(await it.field('title'), { read: 'C', base: 'A', mine: 'B' });
  });
});

describe('sending', () => {
  test('what is shown is sent after a press and a yes, and what arrived is no longer to be sent', async () => {
    const it = await opened();
    await it.here('title', 'B');
    const { state, preview } = await it.call('prepare');
    assert.deepEqual([state, preview.calls, it.writer.sent], ['ready', [{ what: 'title', before: 'A', after: 'B' }], []]);
    const result = await it.call('send', { preview: preview.id });
    assert.deepEqual([result.outcome, result.isNoted, it.said.dialogs.length, it.writer.sent], ['done', true, 1, [['title', 'B']]]);
    assert.deepEqual(await it.field('title'), { read: 'B' });
    assert.deepEqual((await it.call('state')).writes, []);
  });

  test('a no sends nothing, and another preview than the last one shown is refused', async () => {
    const it = await opened({ answer: false });
    await it.here('title', 'B');
    const first = await it.call('prepare');
    const second = await it.call('prepare');
    await assert.rejects(it.call('send', { preview: first.preview.id }), /unexpected/);
    assert.equal((await it.call('send', { preview: second.preview.id })).outcome, 'cancelled');
    assert.deepEqual([it.writer.sent, (await it.field('title')).mine], [[], 'B']);
  });

  test('a write that nobody heard the end of keeps the change, and a look finds out without sending', async () => {
    const it = await opened({ goes: { title: 'arrives' } });
    await it.here('title', 'B');
    const { preview } = await it.call('prepare');
    assert.equal((await it.call('send', { preview: preview.id })).outcome, 'unknown');
    const { writes: [open], toSend } = await it.call('state');
    assert.deepEqual([open.isUnknown, toSend.length, (await it.call('prepare')).detail], [true, 1, 'one-is-unknown']);
    it.there('title', 'B');
    assert.equal((await it.call('look', { write: open.writeId })).outcome, 'done');
    assert.deepEqual([it.writer.sent.length, await it.field('title'), (await it.call('state')).writes], [1, { read: 'B' }, []]);
    await assert.rejects(it.call('look', { write: open.writeId }), /unexpected/);
    await assert.rejects(it.call('letGo', { write: 'w-of-another-task' }), /unexpected/);
  });

  test('of two that go together one can fail: only the other is noted, and the rest can go on', async () => {
    const it = await opened({ steps: [{ what: 'title', after: 'B' }, { what: 'text', after: 'y' }], values: { title: 'A', text: 'x' }, goes: { text: ['refused', 'done'] } });
    await it.here('title', 'B');
    await it.here('text', 'y');
    const { preview } = await it.call('prepare');
    assert.equal((await it.call('send', { preview: preview.id })).outcome, 'partly');
    assert.deepEqual([await it.field('title'), (await it.field('text')).mine], [{ read: 'B' }, 'y']);
    const { writes: [open] } = await it.call('state');
    assert.equal(open.isUnknown, false);
    const rest = await it.call('prepare', { write: open.writeId });
    assert.deepEqual([rest.preview.done, rest.preview.calls.map(({ what }) => what)], [1, ['text']]);
    it.there('title', 'B');
    it.there('text', 'y');
    assert.equal((await it.call('send', { preview: rest.preview.id })).outcome, 'done');
    assert.deepEqual(await it.field('text'), { read: 'y' });
  });

  test('a conflict is never among what is sent, and what GitHub has no place for stays here', async () => {
    const it = await opened();
    await it.here('title', 'B');
    it.there('title', 'C');
    await it.call('read');
    await assert.rejects(it.call('prepare'), /unexpected/);
    await it.here('conditions', ['One line']);
    const { toSend } = await it.call('state');
    assert.deepEqual(toSend.map(({ name, canBeSent }) => [name, canBeSent]), [], 'nobody could read what the platform has there');
  });
});

test('each field goes with the change of its kind, from the value that was read to that of the person', () => {
  const start = taskFrom({ title: 'A', state: 'open', assignees: ['1'], labels: ['a'], priority: 'High' });
  const of = (task) => changesOf(task).map(({ change, values }) => { assert.ok(isGithubChange(change), `the service would refuse ${change.kind}`); return [change.kind, change.with, values]; });
  const all = [['title', 'B'], ['labels', ['a', 'b']], ['assignees', []], ['state', 'closed:not_planned'], ['priority', 'Low']].reduce((task, [name, value]) => written(task, name, value), start);
  assert.deepEqual(of(all), [
    ['fields', { title: { from: 'A', to: 'B' }, labels: { from: ['a'], to: ['a', 'b'] } }, { title: 'B', labels: ['a', 'b'] }],
    ['assignee', { from: ['1'], to: [] }, { assignees: [] }],
    ['close', { reason: 'not_planned' }, { state: 'closed:not_planned' }],
  ]);
  const board = { ...taskFrom({ state: 'Todo' }), source: { ...start.source, projectItem: 'PVTI_1' } };
  assert.deepEqual(of(written(board, 'state', 'Done')), [['state', { item: 'PVTI_1', from: 'Todo', to: 'Done' }, { state: 'Done' }]]);
  assert.deepEqual(of(written(taskFrom({ state: 'closed:completed' }), 'state', 'open')), [['state', { item: null, from: 'closed', to: 'open' }, { state: 'open' }]]);
  assert.deepEqual(of(written(taskFrom({ state: 'closed:completed' }), 'state', 'closed:not_planned')), [], 'only the reason is another one: no change carries it');
  assert.deepEqual(changesOf(start), []);
});

test('a value that the service would refuse waits here and says so, and the others go without it', async () => {
  const start = taskFrom({ title: 'A', text: 'x', state: 'open', assignees: ['1'], labels: ['a'] });
  for (const [name, value] of [['title', null], ['title', ''], ['text', null], ['labels', null], ['assignees', null], ['state', null]]) {
    const other = name === 'text' ? 'title' : 'text';
    const task = written(written(start, name, value), other, 'mine');
    assert.deepEqual([canBeSent(task, name), canBeSent(task, other)], [false, true], `${name}: ${JSON.stringify(value)}`);
    assert.deepEqual(changesOf(task).map(({ change, values }) => [isGithubChange(change), values]), [[true, { [other]: 'mine' }]], name);
  }
  assert.deepEqual(changesOf(written(start, 'text', '')).map(({ values }) => values), [{ text: '' }], 'a text can be emptied');
  const it = await opened();
  await it.here('state', null);
  await it.here('title', 'B');
  it.there('title', 'C');
  const { toSend, conflicts: [{ seen }] } = await it.call('read');
  assert.deepEqual(toSend.map(({ name, canBeSent: can }) => [name, can]), [['state', false]]);
  assert.deepEqual((({ state, toSend: goes }) => [state, goes])(await it.call('choose', { choices: [{ name: 'title', keep: 'theirs', seen }] })), ['chosen', false], 'what was kept is never answered with an error');
});
