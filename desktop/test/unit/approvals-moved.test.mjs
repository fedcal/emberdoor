/** A project whose folder was renamed: what the person took back goes on holding its task in the new folder, and what they were writing is there. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createFormer } from '../../src/services/tasks/former.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { createDrafts } from '../../src/services/tasks/drafts.mjs';
import { createWaiting } from '../../src/services/tasks/approval-waiting.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const [OLD, NOW] = ['/p/orders', '/p/shop'];
const HELD = 'approval-withdrawals';
const ID = taskFrom({ sourceId: '70' }).id;
const YES = { text: '{"yes":1}', words: { title: 'A', text: 'B', conditions: [] } };
const draftOf = (text) => ({ language: 'en', base: null, text, typing: { field: 'goal', text: 'half a sen' }, place: 'goal' });
const notRead = { message: 'approvals-not-read' };

/** Tasks in the folder of before, with a withdrawal for the first; `breaks(collection)` makes a write fail. */
async function moved({ tasks = [taskFrom({ sourceId: '70' }), taskFrom({ sourceId: '71' })], breaks = () => false } = {}) {
  const memory = createMemoryStore();
  const writes = [];
  const dataStore = { ...memory.store, async write(collection, id, ...more) { if (breaks(collection)) throw new Error('disk'); writes.push([collection, id]); return memory.store.write(collection, id, ...more); } };
  let open = OLD;
  const project = { folder: () => open, need: () => open, left: () => new AbortController().signal, changing: (act) => act };
  const store = createStore({ dataStore: memory.store, project, digest: createDigest() });
  await store.save(tasks);
  open = NOW;
  const waiting = createWaiting({ dataStore: memory.store });
  await waiting.keep(OLD, ID, { text: 'withdrawn' });
  await waiting.keepYes(OLD, ID, YES);
  const drafts = createDrafts({ dataStore, project });
  /** Written as if that folder was open. */
  const draftIn = async (folder, act) => { const before = open; open = folder; try { return await act(drafts); } finally { open = before; } };
  const former = createFormer({ dataStore, drafts, store: { ...store, copyFrom: (...one) => { writes.push('tasks'); return store.copyFrom(...one); } }, diskOf: async () => 'disk', isGone: async (folder) => folder === OLD, repositoryOf: async () => null });
  return { draftIn, readIn: async (folder) => (await draftIn(folder, (all) => all.read(ID))).draft?.text ?? null, memory, store, waiting, writes, bring: () => former.bring(NOW, OLD), look: () => former.look(NOW) };
}

test('a withdrawal and the last yes come over with the task, the withdrawal first', async () => {
  const it = await moved();
  assert.equal((await it.bring()).count, 2);
  assert.deepEqual([await it.waiting.read(NOW, ID), await it.waiting.yes(NOW, ID)], [{ text: 'withdrawn' }, YES]);
  assert.ok(it.writes.findIndex((one) => one[0] === HELD) < it.writes.indexOf('tasks'), 'the task is never here without it');
  assert.deepEqual([await it.waiting.read(OLD, ID), await it.waiting.yes(OLD, ID)], [null, null], 'and nothing stays behind');
  assert.equal(await it.waiting.read(NOW, taskFrom({ sourceId: '71' }).id), null);
});

test('when the withdrawal cannot be written no task comes, and it can be tried again', async () => {
  let broken = true;
  const it = await moved({ breaks: (collection) => broken && collection === HELD });
  await assert.rejects(it.bring());
  assert.deepEqual([(await it.store.entries()).tasks, await it.waiting.read(OLD, ID)], [[], { text: 'withdrawn' }]);
  broken = false;
  assert.equal((await it.bring()).count, 2);
  assert.deepEqual(await it.waiting.read(NOW, ID), { text: 'withdrawn' });
});

test('one that cannot be read goes on holding the task', async () => {
  for (const text of ['{', '{"format":99,"id":"x","value":{"text":"a"}}', '{"format":1,"id":"x","value":{}}']) {
    const it = await moved();
    await it.memory.plant(HELD, JSON.stringify([OLD, ID]), text);
    await it.bring();
    await assert.rejects(it.waiting.read(NOW, ID), notRead, text);
  }
});

test('what is here already is not replaced', async () => {
  const it = await moved();
  await it.waiting.keep(NOW, ID, { text: 'mine' });
  await it.waiting.keepYes(NOW, ID, { ...YES, text: 'mine' });
  await it.bring();
  assert.deepEqual([await it.waiting.read(NOW, ID), (await it.waiting.yes(NOW, ID)).text], [{ text: 'mine' }, 'mine']);
});

test('a task that stays in the folder of before keeps its withdrawal there too', async () => {
  const it = await moved({ tasks: [{ ...taskFrom({ sourceId: '70' }), fields: { ...taskFrom({ sourceId: '70' }).fields, title: { read: 'A', base: 'A', mine: 'One' } } }] });
  await it.store.save([{ ...taskFrom({ sourceId: '70' }), fields: { ...taskFrom({ sourceId: '70' }).fields, title: { read: 'A', base: 'A', mine: 'Two' } } }]);
  assert.equal((await it.bring()).stays.length, 1);
  assert.deepEqual([await it.waiting.read(OLD, ID), await it.waiting.read(NOW, ID)], [{ text: 'withdrawn' }, { text: 'withdrawn' }]);
});

describe('an analysis that was being written', () => {
  const write = (it, folder, text) => it.draftIn(folder, (all) => all.save(ID, draftOf(text)));

  test('is in the new folder, whole, before its task, and not in the one of before', async () => {
    const it = await moved();
    await write(it, OLD, 'Mine');
    const kept = await it.draftIn(OLD, (all) => all.read(ID));
    await it.bring();
    assert.deepEqual([await it.draftIn(NOW, (all) => all.read(ID)), await it.readIn(OLD)], [kept, null]);
    assert.ok(it.writes.findLastIndex((one) => one[0] === 'analysis-drafts') < it.writes.indexOf('tasks'));
  });

  test('never takes the place of one that is here, and then stays where it was', async () => {
    const it = await moved();
    await write(it, OLD, 'Before');
    await write(it, NOW, 'Here');
    await it.bring();
    assert.deepEqual([await it.readIn(NOW), await it.readIn(OLD)], ['Here', 'Before']);
    const damaged = await moved();
    await write(damaged, OLD, 'Before');
    await damaged.memory.plant('analysis-drafts', JSON.stringify([NOW, ID]), '{');
    await damaged.bring();
    assert.deepEqual([await damaged.memory.raw('analysis-drafts', JSON.stringify([NOW, ID])), await damaged.readIn(OLD)], ['{', 'Before'], 'also when that one cannot be read');
  });

  test('that cannot be written here brings no task, and one that cannot be read stays where it was', async () => {
    const full = await moved({ breaks: (collection) => collection === 'analysis-drafts' && full.isFull });
    await write(full, OLD, 'Mine');
    full.isFull = true;
    await assert.rejects(full.bring());
    assert.deepEqual([(await full.store.entries()).tasks, await full.readIn(OLD)], [[], 'Mine']);
    const broken = await moved();
    await broken.memory.plant('analysis-drafts', JSON.stringify([OLD, ID]), '{');
    assert.equal((await broken.bring()).count, 2);
    assert.equal(await broken.memory.raw('analysis-drafts', JSON.stringify([OLD, ID])), '{');
  });
});
