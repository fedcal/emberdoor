/** A task is never made twice on GitHub, whatever went wrong here after the first time (W3-1 of the review). GitHub is invented. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARD, DRAFT, issues, MINE, PROJECT, setup } from '../tasks/create-app.mjs';
import { app, endsOf, MAKE } from '../tasks/writes-app.mjs';

const withMine = async () => { const s = setup(); await s.store.save([MINE]); return s; };
/** Not one more is on GitHub, and what the page is told is the number of the only one. */
async function isOnce(s, answer, label) {
  assert.deepEqual([issues(s).length, answer.already], [1, '74'], label);
}

describe('GitHub made it, and the person asks again', () => {
  test('the app could not note it here because another project was opened: it is not made again, and takes its number', async () => {
    const s = await withMine();
    const { preview } = await s.run('prepare', { id: MINE.id });
    s.said.during = () => { s.said.during = () => {}; s.openOther(); };
    await s.run('send', { previewId: preview.id, project: PROJECT });
    const later = s.again();
    assert.deepEqual(await later.keys(), ['LOCAL-t7kq4m']);
    const answer = await later.press({ id: MINE.id });
    await isOnce(later, answer);
    assert.deepEqual([answer.state, answer.detail, answer.provider, answer.placed?.key, await later.keys(), later.said.dialogs], ['no', 'made-already', 'github', '74', ['74'], 0]);
  });

  test('its file can never be written: every new try gives the number and makes nothing', async () => {
    const s = await withMine();
    const { preview } = await s.run('prepare', { id: MINE.id });
    const free = s.fullDisk('tasks-', 'task-lists');
    const first = await s.run('send', { previewId: preview.id });
    assert.deepEqual([first.result.outcome, first.placed, first.notKept], ['done', null, { key: '74' }]);
    for (const time of [1, 2]) {
      const answer = await s.press({ id: MINE.id });
      await isOnce(s, answer, `try ${time}`);
      assert.deepEqual([answer.placed, answer.notKept], [null, { key: '74' }]);
    }
    free();
    assert.equal((await s.press({ id: MINE.id })).placed.key, '74');
    assert.deepEqual(await s.keys(), ['74']);
  });

  test('the history could not be written either: the list of the open writes has the number', async () => {
    const s = await withMine();
    const { preview } = await s.run('prepare', { id: MINE.id });
    const free = s.fullDisk('task-history', 'tasks-');
    await s.run('send', { previewId: preview.id });
    free();
    assert.deepEqual((await s.history.read(MINE.id)).entries, []);
    const answer = await s.press({ id: MINE.id });
    await isOnce(s, answer);
    assert.deepEqual([answer.placed.key, await s.keys()], ['74', ['74']]);
  });

  test('one that is all done is listed only while its task has no place under its number', async () => {
    const s = await withMine();
    const { preview } = await s.run('prepare', { id: MINE.id });
    // The history cannot be told, so the write stays in the open list although all of it is done.
    const free = s.fullDisk('task-history', 'tasks-');
    await s.run('send', { previewId: preview.id });
    assert.deepEqual((await s.run('open')).writes.map(({ key, outcome }) => [key, outcome]), [['LOCAL-t7kq4m', 'done']]);
    free();
    const { placed, writes } = await s.run('open');
    assert.deepEqual([placed.map(({ key }) => key), writes], [['74'], []]);
  });

  test('a preview from before the task took its number sends nothing, and says which one it is', async () => {
    const s = await withMine();
    const first = await s.run('prepare', { id: MINE.id });
    const old = await s.run('prepare', { id: MINE.id, board: BOARD });
    const free = s.fullDisk('tasks-', 'task-lists');
    await s.run('send', { previewId: first.preview.id });
    free();
    assert.deepEqual((await s.run('open')).placed.map(({ key }) => key), ['74']);
    const answer = await s.run('send', { previewId: old.preview.id });
    await isOnce(s, answer);
    assert.deepEqual([answer.result.outcome, answer.placed.key, await s.keys(), s.said.dialogs], ['refused', '74', ['74'], 1], 'and nobody is asked');
    assert.equal(s.github.items.some(({ number }) => number === 74), false, 'nor is it put on a board that was not agreed to');
  });

  test('two previews of one task, both sent, one after the other and together', async () => {
    for (const isTogether of [false, true]) {
      const s = await withMine();
      const [one, two] = [await s.run('prepare', { id: MINE.id }), await s.run('prepare', { id: MINE.id })];
      const send = ({ preview }) => s.run('send', { previewId: preview.id });
      if (isTogether) await Promise.all([send(one), send(two)]); else { await send(one); await isOnce(s, await send(two)); }
      assert.deepEqual([issues(s).length, await s.keys()], [1, ['74']], String(isTogether));
    }
  });

  test('its page is still about the old key: the number is said, and not that something broke', async () => {
    const s = await withMine();
    await s.press({ id: MINE.id });
    const answer = await s.run('prepare', { id: MINE.id });
    await isOnce(s, answer);
    assert.deepEqual([answer.state, answer.placed.key], ['no', '74']);
    await assert.rejects(s.run('prepare', { id: answer.placed.id }), /unexpected/);
  });

  test('the press comes back after an error that came once GitHub had made it: the task is not thrown away', async () => {
    const s = setup();
    const { preview } = await s.run('prepare', { draft: DRAFT });
    const { send } = s.writes;
    s.writes.send = async (id) => { s.writes.send = send; await send(id); throw new Error('later'); };
    await assert.rejects(s.run('send', { previewId: preview.id }), /later/);
    const answer = await s.run('send', { previewId: preview.id });
    assert.deepEqual([issues(s).length, answer.placed.key, await s.keys()], [1, '74', ['74']]);
  });

  test('nor is it when the writes say then that it was made before', async () => {
    const s = setup();
    const { preview } = await s.run('prepare', { draft: DRAFT });
    const { send } = s.writes;
    s.writes.send = async (id) => {
      const { calls, ...result } = await send(id);
      s.writes.send = async () => ({ ...result, outcome: 'refused', calls: calls.map(({ what, after }) => ({ what, after, before: null, outcome: 'not-sent', reason: 'not-allowed', detail: 'made-already' })) });
      throw new Error('later');
    };
    await assert.rejects(s.run('send', { previewId: preview.id }), /later/);
    const answer = await s.run('send', { previewId: preview.id });
    await isOnce(s, answer);
    assert.deepEqual([answer.placed.key, await s.keys()], ['74', ['74']]);
  });
});

describe('while a task takes its place', () => {
  test('another project that is opened at the last moment gets nothing of it', async () => {
    const s = await withMine();
    const { preview } = await s.run('prepare', { id: MINE.id });
    const { write } = s.memory.store;
    let isOther = false;
    s.memory.store.write = async (collection, ...rest) => {
      if (!isOther && collection.startsWith('task-history') && JSON.stringify(rest).includes('"moved"')) { isOther = true; s.openOther(); }
      return write(collection, ...rest);
    };
    await s.run('send', { previewId: preview.id, project: PROJECT });
    assert.deepEqual([isOther, await s.keys()], [true, []], 'the store writes in the project that is open');
    const later = s.again();
    assert.deepEqual([await later.keys(), (await later.run('open')).placed.map(({ key }) => key)], [['LOCAL-t7kq4m'], ['74']]);
  });

  test('a page that asks what is open does not move a task that is on its way', async () => {
    const s = await withMine();
    const { preview } = await s.run('prepare', { id: MINE.id });
    let asked = null;
    s.said.whileReading = async () => { s.said.whileReading = async () => {}; asked = await s.run('open'); };
    const { placed } = await s.run('send', { previewId: preview.id });
    assert.deepEqual([asked.placed, asked.writes, placed.key, await s.keys()], [[], [], '74', ['74']]);
  });
});

describe('the one path for writing', () => {
  const steps = [{ what: 'issue', after: 'Export', makes: '74' }];
  const LOCAL = { task: 'local:#LOCAL-t7kq4m' };

  test('a task of this computer that has a number is not made again, in any place', async () => {
    const s = app({ steps });
    const old = await s.writes.prepare(MAKE, LOCAL);
    assert.equal((await s.press(MAKE, LOCAL)).outcome, 'done');
    s.writer.set('issue', null);
    for (const change of [MAKE, { ...MAKE, place: 'example/other' }, { ...MAKE, with: { ...MAKE.with, title: 'Another title' } }]) {
      const { state, detail } = await s.writes.prepare(change, LOCAL);
      assert.deepEqual([state, detail], ['no', 'made-already'], change.place);
    }
    const again = await s.writes.send(old.preview.id);
    assert.deepEqual([...endsOf(again), again.calls[0].detail, s.writer.sent.length, s.said.dialogs.length], ['refused', 'not-sent', 'made-already', 1, 1]);
    assert.equal((await s.writes.prepare(MAKE, { task: 'local:#LOCAL-aaaaaa' })).state, 'ready', 'another task can be made');
    assert.equal((await s.writes.prepare(MAKE)).state, 'ready', 'and one that is of no task here');
  });

  test('a history that cannot be read may have a number, so nothing is made', async () => {
    const s = app({ steps });
    await s.memory.plant('task-history', LOCAL.task, '{');
    assert.equal((await s.writes.prepare(MAKE, LOCAL)).detail, 'made-not-known');
    s.history.read = async () => { throw new Error('EIO'); };
    assert.equal((await s.writes.prepare(MAKE, LOCAL)).detail, 'made-not-known');
  });

  test('the rest of a write that made it goes on', async () => {
    const s = app({ steps: [...steps, { what: 'project', after: 'Orders' }], goes: { project: ['refused', 'done'] } });
    const { writeId, outcome } = await s.press(MAKE, LOCAL);
    const { preview } = await s.writes.resume(writeId);
    assert.deepEqual([outcome, preview.calls.length, (await s.writes.send(preview.id)).outcome], ['partly', 1, 'done']);
  });

  test('and also when the history cannot be read: the write itself says that it made it', async () => {
    const s = app({ steps: [...steps, { what: 'project', after: 'Orders' }], goes: { project: ['refused', 'done'] } });
    const { writeId } = await s.press(MAKE, LOCAL);
    await s.memory.plant('task-history', LOCAL.task, '{');
    assert.equal((await s.writes.resume(writeId)).state, 'ready');
  });

  test('a task of the platform can have more than one that is made for it', async () => {
    const s = app({ steps });
    const about = { task: `github:${MAKE.place}#70` };
    assert.equal((await s.press(MAKE, about)).outcome, 'done');
    s.writer.set('issue', null);
    assert.equal((await s.writes.prepare(MAKE, about)).state, 'ready');
  });

  test('one that a person let go, and that has no number, can be made', async () => {
    const s = app({ steps, goes: { issue: ['lost', 'done'] } });
    const { writeId } = await s.press(MAKE, LOCAL);
    s.clock.at += 10 * 60_000;
    assert.equal(await s.writes.letGo(writeId), 'let-go');
    assert.equal((await s.press(MAKE, LOCAL)).outcome, 'done');
  });

  test('what comes after the sending cannot make the same preview go twice', async () => {
    const s = app();
    s.writes.giveRules(async () => ({ how: 'ask', ended: async () => { throw new Error('ENOSPC'); } }));
    const { preview } = await s.writes.prepare({ kind: 'state', place: MAKE.place, target: `github:${MAKE.place}#70`, with: { item: 'x', from: 'Todo', to: 'Done' }, because: 'taking' });
    assert.equal((await s.writes.send(preview.id)).outcome, 'done');
    await s.writes.send(preview.id);
    assert.equal(s.writer.sent.length, 1);
  });
});
