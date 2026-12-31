/** A history that lost something says so for as long as the task is there, so no task is made twice (M1 of the review of W3). In real files too. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { moved, named, newSplit } from '../../src/core/tasks/split.mjs';
import { createHistory, HISTORY } from '../../src/services/tasks/history.mjs';
import { createFilesIn } from '../files-store.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { issues, MINE, setup } from '../tasks/create-app.mjs';

const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-history-'));
after(() => rm(root, { recursive: true, force: true }));
let made = 0;
const STORES = { 'files': () => { made += 1; return createFilesIn(path.join(root, String(made))); }, 'memory': createMemoryStore };
const SPLIT = moved(named(named(newSplit(2), 0, 'Show it'), 1, 'Search it'), 1, 1);
const EARLIER = JSON.stringify({ format: 1, id: MINE.id, value: [{ at: '2026-12-25T09:00:00Z', what: 'over-limit', why: 'urgent' }] });

/** What can happen to the file that has the number. */
const WAYS = {
  'it is not JSON': ({ plant }) => plant(HISTORY, MINE.id, '{'),
  'it is something else than a list': ({ plant }) => plant(HISTORY, MINE.id, JSON.stringify({ format: 1, id: MINE.id, value: { lines: [] } })),
  'it is gone, and an older copy lies beside it': async ({ store, plant, lose }) => {
    await plant(HISTORY, MINE.id, EARLIER);
    await store.write(HISTORY, MINE.id, JSON.parse(EARLIER), { keep: true });
    await lose(HISTORY, MINE.id);
  },
  'it is gone, and the copy beside it is not JSON': async ({ store, plant, lose }) => {
    await plant(HISTORY, MINE.id, '{');
    await store.write(HISTORY, MINE.id, JSON.parse(EARLIER), { keep: true });
    await lose(HISTORY, MINE.id);
  },
};

for (const [kind, create] of Object.entries(STORES)) {
  describe(`GitHub made the task, the app could not note it, and its history was lost, in ${kind}`, () => {
    for (const [way, hurt] of Object.entries(WAYS)) {
      test(`${way}: whatever is added to it, only one is made`, async () => {
        const s = setup({ memory: create() });
        await s.store.save([MINE]);
        const { preview } = await s.run('prepare', { id: MINE.id });
        const free = s.fullDisk('tasks-', 'task-lists');
        await s.run('send', { previewId: preview.id });
        free();
        await hurt(s.memory);
        const app = s.again();
        assert.equal((await app.press({ id: MINE.id })).detail, 'made-not-known');
        // Two presses that add a line: the task is divided here, and it is taken over the limit.
        await app.run('keepParts', { id: MINE.id, split: SPLIT });
        await app.history.add(MINE.id, { what: 'over-limit', why: 'urgent' });
        const later = app.again();
        assert.equal((await later.history.read(MINE.id)).state, 'damaged');
        assert.equal((await later.press({ id: MINE.id })).detail, 'made-not-known');
        assert.deepEqual([issues(later).length, later.said.dialogs], [1, 0]);
      });
    }
  });

  test(`what is added to a history that lost something is there, and one that is new or whole is not said to be damaged, in ${kind}`, async () => {
    const memory = create();
    const history = createHistory({ dataStore: memory.store });
    assert.equal((await history.read(MINE.id)).state, 'absent');
    await history.add(MINE.id, { what: 'split', id: 'a' });
    assert.equal((await history.read(MINE.id)).state, 'found');
    await WAYS['it is gone, and an older copy lies beside it'](memory);
    for (const id of ['b', 'c', 'c']) await history.add(MINE.id, { what: 'split', id });
    const { state, entries } = await history.read(MINE.id);
    assert.deepEqual([state, entries.map((one) => one.id ?? one.why)], ['damaged', ['urgent', 'b', 'c']]);
    await history.forget(MINE.id);
    assert.equal((await history.read(MINE.id)).state, 'absent', 'forgotten with what lay beside it');
  });
}
