/** What the store of the tasks keeps, and what it says when something is damaged (slice T1). Names and tasks here are invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { commands } from '../../src/parts/tasks/computer.mjs';
import { localTask } from '../../src/parts/tasks/new-task.mjs';
import { NewerFormat } from '../../src/services/records.mjs';
import { createFacts } from '../../src/services/tasks/facts.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { createStandInPlatform, taskFrom } from '../tasks/platform.mjs';

const PROJECT = '/work/orders';
const DRAFT = { title: 'Ask the shops for their hours in August', text: 'They change every year', first: 'Every shop has answered', second: '' };
const local = (key = 'LOCAL-t7kq4m', more = {}) => localTask(key, { ...DRAFT, ...more });

/** The store of one project, with everything that a test can damage. `at` opens another project. */
function opened({ memory = createMemoryStore(), folder = PROJECT } = {}) {
  let open = folder;
  const project = {
    folder: () => open, left: () => new AbortController().signal,
    need() { if (!open) throw new CommandError('no-project'); return open; },
    seen(request) { if (request?.project !== open) throw new CommandError('other-project'); return open; }, changing: (act) => act,
  };
  const digest = createDigest();
  const store = createStore({ dataStore: memory.store, project, digest });
  const facts = createFacts({ tasks: { store }, digest, runOf: async () => null, latestOf: async () => 'ok', approvalsOf: async () => null });
  return { memory, project, store, facts, at: (next) => { open = next; }, given: { project, tasks: { store, facts } } };
}
/** Where the store keeps things, as the disk sees it. */
const placesOf = async (memory, ids) => {
  const written = [];
  const stop = memory.store.subscribe((change) => written.push(change));
  await ids();
  stop();
  return written;
};

test('what is saved is read again, in its own project only', async () => {
  const { store, at } = opened();
  await store.save([local(), taskFrom({ sourceId: '70' })]);
  assert.deepEqual((await store.entries()).tasks.map(({ key }) => key), ['LOCAL-t7kq4m', '70']);
  assert.equal((await store.read('local:#LOCAL-t7kq4m')).fields.title.read, DRAFT.title);
  assert.equal(await store.read('local:#LOCAL-t22222'), null);
  at('/work/other');
  assert.deepEqual(await store.entries(), { tasks: [], whole: true });
  assert.equal(await store.read('local:#LOCAL-t7kq4m'), null);
  at(null);
  assert.equal(await store.read('local:#LOCAL-t7kq4m'), null, 'without a project there is no task');
  await assert.rejects(store.save([local()]), /no-project/);
});

test('a second reading replaces the first, makes no copy and leaves nothing beside it', async () => {
  const { store, memory } = opened();
  await store.save([taskFrom({ sourceId: '70', title: 'Before' })]);
  const again = opened({ memory }).store;
  await again.save([taskFrom({ sourceId: '70', title: 'After' })]);
  assert.equal((await again.entries()).tasks.length, 1);
  assert.equal((await again.read('github:example/orders#70')).fields.title.read, 'After');
  assert.deepEqual(await memory.aside(), []);
});

test('while the new record cannot be written the old one stays, in the list too', async () => {
  const { store, memory } = opened();
  const old = local();
  await store.save([old]);
  const { write } = memory.store;
  memory.store.write = async (collection, ...rest) => { if (collection.startsWith('tasks-')) throw new Error('ENOSPC'); return write(collection, ...rest); };
  await assert.rejects(store.save([taskFrom({ sourceId: '74' })], { without: [old.id] }), /ENOSPC/);
  memory.store.write = write;
  assert.deepEqual([(await store.entries()).tasks.map(({ id }) => id), (await store.read(old.id))?.id], [[old.id], old.id]);
});

test('a platform that names a task twice in one reading gives one task, as it was the last time', async () => {
  const { store } = opened();
  await store.save([taskFrom({ sourceId: '70', title: 'Before' }), taskFrom({ sourceId: '71' }), taskFrom({ sourceId: '70', title: 'After' })]);
  assert.deepEqual((await store.entries()).tasks.map(({ key }) => key), ['70', '71']);
  assert.equal((await store.read('github:example/orders#70')).fields.title.read, 'After');
});

test('a record that is not whole is refused alone and by name, and the others are written', async () => {
  const { store } = opened();
  await store.save([taskFrom({ sourceId: '71', title: 'Before' })]);
  const bad = { ...taskFrom({ sourceId: '71', title: 'After' }), readAt: 'yesterday' };
  const { repaired, refused } = await store.save([local(), { ...local('LOCAL-t22222'), key: 'LOCAL-1' }, bad, null]);
  assert.deepEqual([repaired, refused.map(({ id, key, problems }) => [id, key, ...problems])], [[], [['local:#LOCAL-t22222', 'LOCAL-1', 'key'], ['github:example/orders#71', '71', 'readAt'], [null, null, 'task']]]);
  assert.deepEqual((await store.entries()).tasks.map(({ key }) => key), ['71', 'LOCAL-t7kq4m']);
  assert.equal((await store.read('github:example/orders#71')).fields.title.read, 'Before', 'the last good one stays');
  assert.deepEqual(await store.save([taskFrom({ sourceId: '72' })]), { repaired: [], refused: [] });
});

test('a name that is of nobody in the task goes away and is told, and nothing else of the save is lost', async () => {
  const { store } = opened();
  const platform = createStandInPlatform({ tasks: [taskFrom({ sourceId: '70', assignees: ['1', '2'], names: { 1: 'Maria Bianchi', 2: 'Marta Riva' } }), taskFrom({ sourceId: '71' })] });
  // Somebody leaves the task, and the platform still gives the name.
  platform.change('github:example/orders#70', { assignees: { read: ['1'] } });
  const { value: moved } = await platform.read('github:example/orders#70');
  assert.deepEqual(await store.save([moved, taskFrom({ sourceId: '71' })]), { repaired: ['github:example/orders#70'], refused: [] });
  assert.deepEqual((await store.read(moved.id)).names, { 1: 'Maria Bianchi' });
  assert.equal((await store.entries()).tasks.length, 2);
  for (const names of [{ 1: '' }, { 1: null }, null, ['x'], { 9: 'Nobody here' }]) {
    assert.deepEqual((await store.save([{ ...moved, names }])).repaired, [moved.id], JSON.stringify(names));
    assert.equal(Object.hasOwn(await store.read(moved.id), 'names'), false, 'no name is left, so there is no list of them');
  }
});

test('two saves at the same time both stay in the list', async () => {
  const { store } = opened();
  const keys = ['LOCAL-t22222', 'LOCAL-t33333', 'LOCAL-t44444', 'LOCAL-t55555'];
  await Promise.all(keys.map((key) => store.save([local(key)])));
  assert.deepEqual((await store.entries()).tasks.map(({ key }) => key), keys);
});

test('a task that could not be written is not in the list, and those before it are', async () => {
  const memory = createMemoryStore();
  const { write } = memory.store;
  let full = false;
  memory.store.write = async (collection, id, ...rest) => { if (full && id === 'local:#LOCAL-t33333') throw new Error('ENOSPC'); return write(collection, id, ...rest); };
  const { store } = opened({ memory });
  await store.save([local('LOCAL-t22222')]);
  full = true;
  await assert.rejects(store.save([local('LOCAL-t33333')]), /ENOSPC/);
  assert.deepEqual((await store.entries()).tasks.map(({ key }) => key), ['LOCAL-t22222']);
});

test('one that was never written is not called damaged, also when the disk was full to the end or the app was stopped', async () => {
  const memory = createMemoryStore();
  const { write } = memory.store;
  const { store } = opened({ memory });
  await store.save([local('LOCAL-t22222')]);
  let left = 1;
  memory.store.write = async (...given) => { if (left === 0) throw new Error('ENOSPC'); left -= 1; return write(...given); };
  await assert.rejects(store.save([local('LOCAL-t33333')]), /ENOSPC/);
  memory.store.write = write;
  const after = opened({ memory });
  assert.deepEqual((await after.store.entries()).tasks.map(({ key }) => key), ['LOCAL-t22222']);
  assert.equal(await after.store.read('local:#LOCAL-t33333'), null);
  const { rows, broken } = await commands(after.given)['tasks.read']({ project: PROJECT });
  assert.deepEqual([rows.length, broken], [1, []]);
  // Stopped after some of them: those that are there are shown, and the next save forgets the others.
  let written = 0;
  memory.store.write = (collection, id, ...rest) => { written += 1; return written > 21 ? new Promise(() => {}) : write(collection, id, ...rest); };
  const many = Array.from({ length: 60 }, (_, i) => taskFrom({ sourceId: String(i + 1) }));
  after.store.save(many);
  await new Promise((go) => { setTimeout(go, 50); });
  assert.equal((await after.store.entries()).tasks.length, 21, 'while it goes on, those that are not there yet are not damaged');
  memory.store.write = write;
  const next = opened({ memory });
  assert.equal((await next.store.entries()).tasks.length, 21);
  await next.store.save([local('LOCAL-t44444')]);
  assert.deepEqual([(await next.store.entries()).tasks.length, (await commands(next.given)['tasks.read']({ project: PROJECT })).broken], [22, []]);
});

test('one that was written and then lost is damaged, and one written when the list could not be closed is there', async () => {
  const memory = createMemoryStore();
  const { write } = memory.store;
  const { store } = opened({ memory });
  let left = 2;
  memory.store.write = async (...given) => { if (left === 0) throw new Error('ENOSPC'); left -= 1; return write(...given); };
  await store.save([local('LOCAL-t22222')]);
  memory.store.write = write;
  const after = opened({ memory });
  assert.equal((await after.store.read('local:#LOCAL-t22222')).key, 'LOCAL-t22222');
  const places = await placesOf(memory, () => after.store.save([local('LOCAL-t33333')]));
  const { collection } = places.find(({ id }) => id === 'local:#LOCAL-t33333');
  for (const key of ['LOCAL-t22222', 'LOCAL-t33333']) await memory.lose(collection, `local:#${key}`);
  assert.deepEqual((await commands(after.given)['tasks.read']({ project: PROJECT })).broken.map(({ key }) => key), ['LOCAL-t22222', 'LOCAL-t33333']);
});

test('saving the same ones again closes a list that was left open, so one that is lost later is named', async () => {
  const memory = createMemoryStore();
  const { write } = memory.store;
  let left = 3;
  memory.store.write = async (...given) => { if (left === 0) throw new Error('ENOSPC'); left -= 1; return write(...given); };
  const both = ['70', '71'].map((sourceId) => taskFrom({ sourceId }));
  await opened({ memory }).store.save(both);
  memory.store.write = write;
  const after = opened({ memory });
  const places = await placesOf(memory, () => after.store.save(both));
  await memory.lose(places.find(({ id }) => id === both[0].id).collection, both[0].id);
  const { rows, broken } = await commands(after.given)['tasks.read']({ project: PROJECT });
  assert.deepEqual([rows.map(({ key }) => key), broken], [['71'], [{ key: '70', newer: false }]]);
});

test('a page of an import looks at the folder once for each batch, and writes the list twice', async () => {
  const memory = createMemoryStore();
  const { store } = opened({ memory });
  const count = { read: 0, readAll: 0, lists: 0 };
  for (const name of ['read', 'readAll']) { const real = memory.store[name]; memory.store[name] = (...given) => { if (given[0] !== 'task-lists') count[name] += 1; return real(...given); }; }
  memory.store.subscribe(({ collection }) => { if (collection === 'task-lists') count.lists += 1; });
  await store.save(Array.from({ length: 100 }, (_, i) => taskFrom({ sourceId: String(i + 1) })));
  assert.deepEqual(count, { read: 0, readAll: 2, lists: 2 });
  await store.save(Array.from({ length: 100 }, (_, i) => taskFrom({ sourceId: String(i + 1), title: 'Again' })));
  assert.deepEqual(count, { read: 0, readAll: 4, lists: 2 }, 'the names are the same');
});

test('a damaged record hides only itself and is named', async () => {
  const one = opened();
  const written = await placesOf(one.memory, () => one.store.save([local('LOCAL-t22222'), local('LOCAL-t33333'), local('LOCAL-t44444'), local('LOCAL-t55555'), local('LOCAL-t66666')]));
  const { collection } = written.find(({ id }) => id === 'local:#LOCAL-t22222');
  assert.match(collection, /^[a-z0-9-]+$/, 'a name that every disk takes');
  await one.memory.plant(collection, 'local:#LOCAL-t22222', '{ "format": 1, "value": { "id": ');
  await one.memory.plant(collection, 'local:#LOCAL-t33333', JSON.stringify({ format: 1, id: 'x', value: { ...local('LOCAL-t33333'), key: 'LOCAL-1' } }));
  await one.memory.plant(collection, 'local:#LOCAL-t44444', JSON.stringify({ format: 9, id: 'x', value: {} }));
  await one.memory.lose(collection, 'local:#LOCAL-t55555');
  await assert.rejects(one.store.read('local:#LOCAL-t22222'), /task-damaged/);
  await assert.rejects(one.store.read('local:#LOCAL-t44444'), NewerFormat);
  const { rows, broken, whole } = await commands(one.given)['tasks.read']({ project: PROJECT });
  assert.deepEqual(rows.map(({ key }) => key), ['LOCAL-t66666']);
  assert.deepEqual(broken, [{ key: 'LOCAL-t22222', newer: false }, { key: 'LOCAL-t33333', newer: false }, { key: 'LOCAL-t44444', newer: true }, { key: 'LOCAL-t55555', newer: false }]);
  assert.equal(whole, true);
});

test('when the list of names itself is damaged, what can be read is there and the page says that more may be missing', async () => {
  const one = opened();
  const written = await placesOf(one.memory, () => one.store.save([local('LOCAL-t22222'), local('LOCAL-t33333')]));
  const index = written.find(({ id }) => id === PROJECT);
  await one.memory.plant(index.collection, PROJECT, 'not a list');
  const again = opened({ memory: one.memory });
  const found = await again.store.entries();
  assert.deepEqual([found.tasks.map(({ key }) => key).sort(), found.whole], [['LOCAL-t22222', 'LOCAL-t33333'], false]);
  await again.store.save([local('LOCAL-t44444')]);
  const { tasks, whole } = await opened({ memory: one.memory }).store.entries();
  assert.deepEqual([tasks.length, whole], [3, false], 'saving another one does not make it sure again');
});

test('the copy of a project can be deleted, with what was left beside it, and the other projects keep theirs', async () => {
  const { store, memory, at } = opened();
  await store.save([local('LOCAL-t22222'), taskFrom({ sourceId: '70' })]);
  at('/work/other');
  await store.save([local('LOCAL-t33333')]);
  at(PROJECT);
  await store.forget();
  assert.deepEqual(await store.entries(), { tasks: [], whole: true });
  assert.equal(await store.read('github:example/orders#70'), null);
  assert.deepEqual(await memory.aside(), []);
  at('/work/other');
  assert.equal((await store.entries()).tasks.length, 1);
});
