/** The list of the tasks, and those that are only on this computer (slice T1). Names and tasks here are invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { columnsOf, inOrder, isFiltered, matching, namesIn, NO_FILTER, peopleIn, readingsOf, rowOf } from '../../src/core/tasks/order.mjs';
import { callsOf } from '../../src/core/tasks/people.mjs';
import { stepOf } from '../../src/core/tasks/step-of.mjs';
import { STEPS } from '../../src/core/tasks/steps.mjs';
import { isLocalKey, problemsOf } from '../../src/core/tasks/task.mjs';
import { commands } from '../../src/parts/tasks/computer.mjs';
import { localTask, problemsIn } from '../../src/parts/tasks/new-task.mjs';
import { NewerFormat } from '../../src/services/records.mjs';
import { createFacts } from '../../src/services/tasks/facts.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const ME = { provider: 'github', accountId: '583231' };
const PROJECT = '/work/orders';
const DRAFT = { title: 'Ask the shops for their hours in August', text: 'They change every year', first: 'Every shop has answered', second: '' };
const local = (key = 'LOCAL-t7kq4m', more = {}) => localTask(key, { ...DRAFT, ...more });
const rowFor = (task, more = {}) => {
  const facts = { task, taskNow: 'x', mapped: null, analysis: null, delivery: null, me: ME, approvals: null, run: null, unread: [], ...more };
  return rowOf(facts, stepOf(facts));
};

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
  const facts = createFacts({ tasks: { store }, digest, runOf: async () => null, approvalsOf: async () => null });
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

test('a task whose step cannot be worked out is never shown as one that is to do', () => {
  const stranger = rowFor(taskFrom({ state: 'Boh' }));
  assert.deepEqual([stranger.place, stranger.native, stranger.waitsFor], ['not-recognised', 'Boh', 'not-known']);
  assert.equal(rowFor(taskFrom({ state: 'Doing' }), { mapped: ['planned', 'made_up'] }).place, 'not-recognised');
  assert.equal(rowFor(taskFrom({ state: null })).place, 'not-known');
  assert.equal(rowFor(taskFrom({ state: 'Todo' }), { mapped: ['planned'] }).place, 'to-do');
  assert.equal(rowFor(local()).place, 'to-do', 'one that is only here has no platform to ask');
  const columns = columnsOf([stranger, rowFor(taskFrom({ sourceId: '71', state: null }))]);
  assert.deepEqual(columns.map(({ id }) => id), [...STEPS, 'not-recognised', 'not-known']);
  assert.deepEqual(columns.filter(({ rows }) => rows.length > 0).map(({ id }) => id), ['not-recognised', 'not-known']);
  assert.deepEqual(columnsOf([]).map(({ id }) => id), [...STEPS], 'an empty step stays in sight, and nothing unknown is announced');
});

test('what waits for me is first, then my work that others have in hand, then what nobody knows', () => {
  const task = (sourceId, more) => taskFrom({ sourceId, state: 'x', ...more });
  const rows = [
    rowFor(task('1', { assignees: ['9'] }), { mapped: ['delivered'] }),
    rowFor(task('2', { assignees: ['9'] }), { mapped: ['in_development'] }),
    rowFor(task('3', { state: 'Boh' })),
    rowFor(task('4', { assignees: [ME.accountId] }), { mapped: ['in_verification'] }),
    rowFor(task('10'), { mapped: ['planned'] }),
    rowFor(task('9'), { mapped: ['planned'] }),
    rowFor(local()),
    rowFor(task('5', { assignees: [ME.accountId] }), { mapped: ['in_development'] }),
    rowFor(task('6', { assignees: [ME.accountId] }), { mapped: ['blocked'] }),
  ];
  const before = JSON.stringify(rows);
  assert.deepEqual(inOrder(rows).map(({ key }) => key), ['6', '5', 'LOCAL-t7kq4m', '9', '10', '4', '3', '2', '1']);
  assert.equal(JSON.stringify(rows), before, 'the list that was given stays as it was');
});

test('the order holds with 5,000 tasks, whatever order they come in', () => {
  const states = ['planned', 'in_analysis', 'in_development', 'in_verification', 'mergeable', 'blocked', 'delivered'];
  const all = Array.from({ length: 5000 }, (_, i) => rowFor(taskFrom({ sourceId: String(i + 1), title: `Task ${i + 1}`, state: 'x', assignees: [[], [ME.accountId], ['9']][i % 3] }), { mapped: [states[i % states.length]] }));
  const sorted = inOrder(all);
  assert.equal(sorted.length, 5000);
  const mine = sorted.findIndex(({ waitsFor }) => waitsFor !== 'me');
  assert.ok(mine > 0 && sorted.slice(mine).every(({ waitsFor }) => waitsFor !== 'me'));
  // A step that has no common divisor with 5,000 goes through all of them in another order.
  const mixed = all.map((_, i) => all[(i * 1237) % 5000]);
  assert.deepEqual(inOrder(mixed).map(({ id }) => id), sorted.map(({ id }) => id));
  assert.equal(columnsOf(sorted).reduce((sum, { rows }) => sum + rows.length, 0), 5000);
});

test('the window gets them in that order too: 5,000 that are saved in another one, and the one that waits for me last', async () => {
  const { given, store } = opened();
  await store.save([...Array.from({ length: 5000 }, (_, i) => taskFrom({ sourceId: String(5000 - i), state: 'Boh' })), local()]);
  const { rows, broken } = await commands(given)['tasks.read']({ project: PROJECT });
  assert.equal(rows.length, 5001);
  assert.deepEqual(broken, []);
  assert.equal(rows[0].key, 'LOCAL-t7kq4m');
  assert.deepEqual(rows, inOrder(rows));
  assert.deepEqual(rows.slice(1, 4).map(({ key }) => key), inOrder(['1', '2', '3'].map((sourceId) => rowFor(taskFrom({ sourceId, state: 'Boh' })))).map(({ key }) => key));
});

test('a filter finds words of the title and numbers, without accents and capitals, and never changes the list', () => {
  const rows = [
    rowFor(taskFrom({ sourceId: '70', title: 'Perché il càlendario è lento', assignees: ['9'] })), rowFor(taskFrom({ sourceId: '71', title: 'Print the list', assignees: [] })),
    rowFor(taskFrom({ sourceId: '72', provider: 'jira', place: 'example.atlassian.net/PRE', title: 'Print the bill', assignees: null })), rowFor(local()),
  ];
  const keys = (filter) => matching(rows, { ...NO_FILTER, ...filter }).map(({ key }) => key);
  assert.deepEqual(keys({}), ['70', '71', '72', 'LOCAL-t7kq4m']);
  assert.deepEqual(keys({ text: ' LENTO  perche ' }), ['70']);
  assert.deepEqual(keys({ text: '71' }), ['71']);
  assert.deepEqual(keys({ text: 'print 72' }), ['72']);
  assert.deepEqual(keys({ from: 'local' }), ['LOCAL-t7kq4m']);
  assert.deepEqual(keys({ who: 'person 9' }), ['70']);
  assert.deepEqual(keys({ who: 'nobody' }), ['71'], 'who was not read is not nobody');
  assert.deepEqual(keys({ who: 'me' }), ['LOCAL-t7kq4m']);
  assert.deepEqual(keys({ who: 'me', from: 'jira' }), []);
  assert.deepEqual(peopleIn(rows), ['9']);
  assert.equal(isFiltered(NO_FILTER), false);
  assert.equal(isFiltered({ ...NO_FILTER, text: '  ' }), false);
  assert.equal(isFiltered({ ...NO_FILTER, who: 'me' }), true);
});

test('a name is only shown: who has a task, whose turn it is and the filter go by the account', () => {
  // Somebody else took the number of this person as a name.
  const named = taskFrom({ state: 'x', assignees: ['1002'], names: { 1002: ME.accountId } });
  const row = rowFor(named, { mapped: ['in_development'] });
  assert.deepEqual([row.mine, row.others, row.names], [false, ['1002'], { 1002: ME.accountId }]);
  const { names: _, ...unnamed } = named;
  assert.deepEqual({ ...rowFor(unnamed, { mapped: ['in_development'] }), names: row.names }, row, 'without the name everything else is the same');
  const mine = rowFor(taskFrom({ assignees: [ME.accountId], names: { [ME.accountId]: 'Ann' } }));
  assert.deepEqual([mine.mine, mine.names], [true, {}], 'the row has only the names of the others');
  assert.deepEqual(matching([row], { ...NO_FILTER, who: 'person 1002' }), [row]);
  assert.deepEqual(matching([row], { ...NO_FILTER, who: `person ${ME.accountId}` }), []);
  const long = rowFor(taskFrom({ assignees: ['9'], names: { 9: `a\u202E${'x'.repeat(5000)}` } })).names[9];
  assert.ok(long.length <= 300 && !long.includes('\u202E'));
});

test('an account has one name in the whole list, the one that was read last', () => {
  const of = (sourceId, readAt, names) => rowFor({ ...taskFrom({ sourceId, assignees: ['9'], names }), readAt });
  const rows = [of('1', '2026-12-25T08:00:00Z', { 9: 'Ann New' }), of('2', '2026-12-24T08:00:00Z', { 9: 'Ann Old' }), of('3', '2026-12-26T08:00:00Z')];
  assert.deepEqual(namesIn(rows), { 9: 'Ann New' });
  assert.deepEqual(namesIn(rows.toReversed()), { 9: 'Ann New' });
});

test('the account stands beside a name that does not say who it is, and alone where there is no name', () => {
  assert.deepEqual(callsOf(['1', '2'], { 1: 'Ann', 2: 'Bob' }), { 1: 'name', 2: 'name' });
  assert.deepEqual(callsOf(['1', '2', '3'], { 1: 'Ann', 2: ' \uFF21nn' }), { 1: 'both', 2: 'both', 3: 'account' }, 'two that read the same');
  assert.deepEqual(callsOf(['1', '2'], { 1: 'You', 2: '583231' }, ['You']), { 1: 'both', 2: 'both' }, 'a word of the app, and a number');
  assert.deepEqual(callsOf(['', 'constructor'], {}), { '': 'nobody', constructor: 'account' });
});

test('a row says that a change was not sent, and when each platform was read', () => {
  const task = taskFrom({ sourceId: '70' });
  const changed = { ...task, fields: { ...task.fields, state: { read: 'Todo', base: 'Todo', mine: 'Done' } } };
  assert.equal(rowFor(changed).toSend, true);
  assert.equal(rowFor(task).toSend, false);
  const at = (sourceId, readAt) => rowFor({ ...taskFrom({ sourceId }), readAt });
  assert.deepEqual(readingsOf([at('1', '2026-12-25T08:00:00Z'), at('2', '2026-12-24T08:00:00Z'), rowFor(local())]), [{ provider: 'github', from: '2026-12-24T08:00:00Z', to: '2026-12-25T08:00:00Z' }]);
  assert.ok(rowFor(taskFrom({ title: 'x'.repeat(100_000) })).title.length <= 300, 'the whole text of 5,000 tasks never goes to the window');
  assert.equal(rowFor(taskFrom({ title: null })).title, null);
});

test('a task that is only here has the record of the interface, and says what is wrong before anything is written', () => {
  const task = local('LOCAL-t7kq4m', { second: ' The hours are in the calendar ' });
  assert.deepEqual(problemsOf(task), []);
  assert.deepEqual(task.source, { provider: 'local', place: '', sourceId: 'LOCAL-t7kq4m', projectItem: null, url: null });
  assert.deepEqual(task.fields.conditions.read, ['Every shop has answered', 'The hours are in the calendar']);
  assert.deepEqual(problemsIn(DRAFT), {});
  assert.deepEqual(problemsIn({ ...DRAFT, title: '  ', first: '' }), { title: 'missing', first: 'missing' });
  assert.deepEqual(problemsIn({ ...DRAFT, title: 'Pay\u202Eme', second: 'a\u0007' }), { title: 'hidden', second: 'hidden' });
  assert.deepEqual(problemsIn({ ...DRAFT, text: 'They change every year.\n\nAsk in July.' }), {}, 'why it is needed has lines');
  assert.deepEqual(problemsIn({ ...DRAFT, title: 'Two\nlines', text: 'a\n\u200Bb' }), { title: 'hidden', text: 'hidden' });
});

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

test('a platform that names a task twice in one reading gives one task, as it was the last time', async () => {
  const { store } = opened();
  await store.save([taskFrom({ sourceId: '70', title: 'Before' }), taskFrom({ sourceId: '71' }), taskFrom({ sourceId: '70', title: 'After' })]);
  assert.deepEqual((await store.entries()).tasks.map(({ key }) => key), ['70', '71']);
  assert.equal((await store.read('github:example/orders#70')).fields.title.read, 'After');
});

test('a record that is not whole is refused, and nothing of the others is written', async () => {
  const { store } = opened();
  await assert.rejects(store.save([local(), { ...local('LOCAL-t22222'), key: 'LOCAL-1' }]), /key/);
  assert.deepEqual((await store.entries()).tasks, []);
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

test('creating one writes it, with a key drawn at random and drawn again when it is taken', async (t) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'tasks-list-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  await mkdir(path.join(folder, 'docs', 'tasks', 'local-T33333'), { recursive: true });
  const { given, store } = opened({ folder });
  await store.save([local('LOCAL-t22222')]);
  const draws = ['22222', '33333', '44444'];
  const { 'tasks.create': create } = commands({ ...given, draw: () => draws.shift() });
  assert.deepEqual(await create({ project: folder, draft: DRAFT }), { key: 'LOCAL-t44444' }, 'one is among its own, one is a folder of an analysis');
  assert.equal((await store.read('local:#LOCAL-t44444')).fields.title.read, DRAFT.title);
  const { 'tasks.create': lines } = commands({ ...given, draw: () => '55555' });
  await lines({ project: folder, draft: { ...DRAFT, text: 'They change.\nAsk in July.' } });
  assert.equal((await store.read('local:#LOCAL-t55555')).fields.text.read, 'They change.\nAsk in July.');
  const { 'tasks.create': stuck } = commands({ ...given, draw: () => '22222' });
  await assert.rejects(stuck({ project: folder, draft: DRAFT }), /no free key/);
  const { 'tasks.create': real } = commands(given);
  const keys = await Promise.all(Array.from({ length: 30 }, () => real({ project: folder, draft: DRAFT })));
  assert.ok(keys.every(({ key }) => isLocalKey(key)));
  assert.equal(new Set(keys.map(({ key }) => key)).size, 30);
  await assert.rejects(real({ project: folder, draft: DRAFT }), /too-often/, 'a page that asks without end does not fill the disk');
});

test('nothing is created from a request that is not a draft, for another project, under the example, or when the disk says no', async () => {
  const { given, store } = opened();
  const { 'tasks.create': create } = commands(given);
  for (const draft of [undefined, null, 'x', {}, { ...DRAFT, title: ' ' }, { ...DRAFT, first: '' }, { ...DRAFT, title: 7 }, { ...DRAFT, text: ['x'] }, { ...DRAFT, second: 'a\u200Bb' }]) await assert.rejects(create({ project: PROJECT, draft }), /unexpected/, JSON.stringify(draft));
  await assert.rejects(create({ project: '/work/other', draft: DRAFT }), /other-project/);
  const shut = commands({ ...given, project: { ...given.project, changing: () => async () => { throw new CommandError('example-open'); } } });
  await assert.rejects(shut['tasks.create']({ project: PROJECT, draft: DRAFT }), /example-open/);
  const full = commands({ ...given, tasks: { ...given.tasks, store: { ...store, save: async () => { throw new Error('ENOSPC'); } } } });
  await assert.rejects(full['tasks.create']({ project: PROJECT, draft: DRAFT }), (error) => error instanceof CommandError && error.message === 'task-not-written');
  assert.deepEqual((await store.entries()).tasks, []);
});

test('a project opened while a task is being created never gets the task of the one before', async () => {
  const { given, store, at } = opened();
  const { 'tasks.create': create } = commands({ ...given, draw: () => { at('/work/other'); return '22222'; } });
  await assert.rejects(create({ project: PROJECT, draft: DRAFT }), /other-project/);
  assert.deepEqual((await store.entries()).tasks, []);
});

test('the list is read a few at a time, and stops when another project is opened', async () => {
  const { given, store } = opened();
  const { tasks: { facts } } = given;
  await store.save(Array.from({ length: 60 }, (_, i) => taskFrom({ sourceId: String(i + 1) })));
  let going = 0;
  let most = 0;
  let asked = 0;
  const left = new AbortController();
  const slow = (stopAt) => ({ read: async (id) => { asked += 1; if (asked === stopAt) left.abort(); going += 1; most = Math.max(most, going); await new Promise(setImmediate); going -= 1; return facts.read(id); } });
  const { rows } = await commands({ ...given, tasks: { store, facts: slow(0) } })['tasks.read']({ project: PROJECT });
  assert.equal(rows.length, 60);
  assert.ok(most > 1 && most <= 16, String(most));
  asked = 0;
  const stopped = commands({ ...given, project: { ...given.project, left: () => left.signal }, tasks: { store, facts: slow(20) } });
  await assert.rejects(stopped['tasks.read']({ project: PROJECT }), /other-project/);
  assert.ok(asked < 60, String(asked));
});
