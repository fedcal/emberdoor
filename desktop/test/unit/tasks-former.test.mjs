/** A project whose folder was renamed or moved: its tasks come over only after a yes, and nothing is lost on the way. Everything here is invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { diskOf, identityIn, isGone } from '../../src/computer/tasks/folder-identity.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { fateOf, signBetween } from '../../src/core/tasks/former.mjs';
import { createAskToConfirm } from '../../src/main/confirm.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { commands } from '../../src/parts/tasks/computer.mjs';
import { localTask } from '../../src/parts/tasks/new-task.mjs';
import tasksPart from '../../src/parts/tasks/part.mjs';
import { createDrafts } from '../../src/services/tasks/drafts.mjs';
import { createFacts } from '../../src/services/tasks/facts.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const local = (key, title = `Task ${key}`) => localTask(key, { title, text: '', first: 'It is done', second: '' });
const changed = (task, mine = 'Mine') => ({ ...task, fields: { ...task.fields, title: { read: 'Before', base: 'Before', mine } } });

/** An app that was just started, on the disk of `memory`. */
function start({ memory, folder, answer = () => true, repository = null, language = 'en' }) {
  let open = folder;
  const project = {
    folder: () => open, need: () => open, left: () => new AbortController().signal,
    seen(request) { if (request?.project !== open) throw new CommandError('other-project'); return open; }, changing: (act) => act,
  };
  const digest = createDigest();
  const store = createStore({ dataStore: memory.store, project, digest });
  const facts = createFacts({ tasks: { store }, digest, runOf: async () => null, latestOf: async () => 'ok', approvalsOf: async () => null });
  const dialogs = [];
  const translate = () => (key, values = {}) => (({ ...TEXTS[language], ...tasksPart.words[language] })[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  const dialog = { showMessageBox: async (_, shown) => { dialogs.push(shown); return { response: await answer() ? 1 : 0 }; } };
  const made = commands({ project, dataStore: memory.store, delivery: { read: async () => ({ state: repository ? 'found' : 'absent', repository }) }, askToConfirm: createAskToConfirm({ dialog, window: () => null, translate }), tell: () => {}, tasks: { store, facts, drafts: createDrafts({ dataStore: memory.store, project }) } });
  const ask = (name, more) => made[name]({ project: open, ...more });
  return {
    store, dialogs, at: (next) => { open = next; }, former: () => ask('tasks.former'), bring: (from) => ask('tasks.bring', { from }), refuse: (from) => ask('tasks.refuse', { from }),
    keys: async () => (await store.entries()).tasks.map(({ key }) => key), rows: () => ask('tasks.read'),
  };
}

/** A folder `orders`, opened once, with the tasks that are given. */
async function before(t, tasks, { name = 'orders' } = {}) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'tasks-former-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const memory = createMemoryStore();
  const old = path.join(root, name);
  await mkdir(old);
  // The folder was changed after it was made, as every project is. Linux stamps a file with a clock that moves every few
  // milliseconds: a change at once would carry the very time the folder was made, and the disk would say nothing of it.
  await setTimeout(20);
  await writeFile(path.join(old, 'a'), '');
  assert.notEqual(await diskOf(old), null, 'the disk of this computer tells a folder from another');
  const app = start({ memory, folder: old });
  assert.equal(await app.former(), null);
  await app.store.save(tasks);
  return { root, memory, old, folder: (...names) => path.join(root, ...names) };
}

test('a renamed folder is asked about, with what is known, and only a yes brings the tasks over', async (t) => {
  const { memory, old, folder } = await before(t, [local('LOCAL-t22222'), taskFrom({ sourceId: '70' }), local('LOCAL-t33333')]);
  const now = folder('shop');
  await rename(old, now);
  const no = start({ memory, folder: now, answer: () => false });
  assert.deepEqual(await no.former(), { folder: old, sign: 'disk', count: 3, local: 2, own: 0, both: 0 });
  assert.deepEqual(await no.keys(), [], 'nothing moves by itself');
  assert.deepEqual(await no.bring(old), { outcome: 'cancelled' });
  assert.deepEqual(await no.keys(), []);
  const [{ title, detail, defaultId }] = no.dialogs;
  assert.equal(title, 'Is it the same project as before?');
  assert.ok(detail.includes(old) && detail.includes(now) && /Tasks of the folder of before: 3/.test(detail) && defaultId === 0);
  const yes = start({ memory, folder: now });
  assert.equal((await yes.former()).folder, old, 'no answer is not a no');
  assert.deepEqual(await yes.bring(old), { outcome: 'brought', count: 3, stays: [] });
  assert.deepEqual(await yes.keys(), ['LOCAL-t22222', '70', 'LOCAL-t33333']);
  assert.equal(await yes.former(), null);
  yes.at(old);
  assert.deepEqual(await yes.store.entries(), { tasks: [], whole: true });
  // The way back is a move like the first one.
  await rename(now, old);
  assert.equal((await start({ memory, folder: old }).former()).folder, now);
});

test('the question is asked in Italian too', async (t) => {
  const { memory, old, folder } = await before(t, [local('LOCAL-t22222')]);
  await rename(old, folder('shop'));
  const one = start({ memory, folder: folder('shop'), language: 'it', answer: () => false });
  await one.bring(old);
  assert.equal(one.dialogs[0].title, 'È lo stesso progetto di prima?');
});

test('nothing is asked while the folder of before is there, or without a sign', async (t) => {
  const { memory, old, folder } = await before(t, [local('LOCAL-t22222')]);
  await mkdir(folder('copies', 'orders'), { recursive: true });
  assert.equal(await start({ memory, folder: folder('copies', 'orders') }).former(), null, 'the same name, and both are there');
  await mkdir(folder('shop'));
  await rm(old, { recursive: true });
  const other = start({ memory, folder: folder('shop') });
  assert.equal(await other.former(), null, 'another name, another folder');
  await assert.rejects(other.bring(old), /tasks-former-changed/, 'the window cannot ask for one that was not offered');
  await assert.rejects(other.refuse(old), /tasks-former-changed/);
});

test('it is asked of a folder opened for the first time, not of one that was known when the other went away', async (t) => {
  const { memory, old, folder } = await before(t, [local('LOCAL-t22222')]);
  await mkdir(folder('copies', 'orders'), { recursive: true });
  await start({ memory, folder: folder('copies', 'orders') }).former();
  await rm(old, { recursive: true });
  assert.equal(await start({ memory, folder: folder('copies', 'orders') }).former(), null);
  await mkdir(folder('new', 'orders'), { recursive: true });
  assert.equal((await start({ memory, folder: folder('new', 'orders') }).former()).sign, 'name');
});

test('the signs: the same folder of the disk, the repository of the tasks, and last the name', async (t) => {
  const tasks = [`github:example/orders#70`];
  assert.equal(signBetween({ folder: '/b/x', disk: '1-2', repository: 'Example/Orders' }, { folder: '/a/orders', disk: '1-2', ids: tasks }), 'disk');
  assert.equal(signBetween({ folder: '/b/x', disk: '1-2', repository: 'Example/Orders' }, { folder: '/a/orders', disk: '1-3', ids: tasks }), 'repository');
  assert.equal(signBetween({ folder: '/b/x', disk: null, repository: 'example/orders-2' }, { folder: '/a/orders', disk: null, ids: tasks }), null, 'two things not known are not the same');
  assert.equal(signBetween({ folder: 'C:\\new\\orders', disk: null, repository: null }, { folder: 'C:\\old\\orders', disk: null, ids: [] }), 'name');
  const { memory, old, folder } = await before(t, [taskFrom({ sourceId: '70' })]);
  await cp(old, folder('cloned-again'), { recursive: true });
  await rm(old, { recursive: true });
  assert.equal((await start({ memory, folder: folder('cloned-again'), repository: 'example/orders' }).former()).sign, 'repository');
  assert.equal(await isGone(folder('nowhere')), true);
  assert.equal(await isGone(folder('cloned-again')), false);
  assert.equal(await diskOf(folder('nowhere')), null);
  const known = { ino: 7n, birthtimeNs: 5n, ctimeNs: 9n };
  assert.equal(identityIn(known), '7-5');
  for (const missing of [{ ino: 0n }, { birthtimeNs: 0n }, { birthtimeNs: 9n }]) assert.equal(identityIn({ ...known, ...missing }), null, 'the number alone is given again to another folder');
});

test('a no is remembered, also after a restart, and the tasks are there again when the folder is', async (t) => {
  const { memory, old, folder } = await before(t, [local('LOCAL-t22222')]);
  await rename(old, folder('shop'));
  const unsure = start({ memory, folder: folder('shop'), answer: () => false });
  assert.deepEqual(await unsure.refuse(old), { outcome: 'cancelled' });
  assert.ok(await unsure.former());
  const sure = start({ memory, folder: folder('shop') });
  assert.deepEqual(await sure.refuse(old), { outcome: 'refused' });
  assert.ok(sure.dialogs[0].detail.includes(old));
  assert.equal(await sure.former(), null);
  assert.equal(await start({ memory, folder: folder('shop') }).former(), null);
  assert.deepEqual(await start({ memory, folder: old }).keys(), ['LOCAL-t22222']);
});

test('a folder that has tasks of its own says so, keeps them, and has them as the newest', async (t) => {
  const { memory, old, folder } = await before(t, [local('LOCAL-t22222'), local('LOCAL-t33333')]);
  await rename(old, folder('shop'));
  const one = start({ memory, folder: folder('shop') });
  await one.store.save([local('LOCAL-t44444')]);
  assert.equal((await one.former()).own, 1);
  await one.bring(old);
  assert.match(one.dialogs[0].detail, /already has tasks of its own: 1\./);
  assert.deepEqual((await one.rows()).rows.map(({ key }) => key), ['LOCAL-t44444', 'LOCAL-t33333', 'LOCAL-t22222']);
});

test('of a task that is in both, no change that was not sent is lost', async (t) => {
  const [read, mine, both, same] = ['70', '71', '72', '73'].map((sourceId) => taskFrom({ sourceId }));
  assert.equal(fateOf(local('LOCAL-t22222'), local('LOCAL-t22222', 'Other')), 'stays');
  const { memory, old, folder } = await before(t, [read, changed(mine), changed(both, 'Old'), same]);
  await rename(old, folder('shop'));
  const one = start({ memory, folder: folder('shop') });
  await one.store.save([taskFrom({ sourceId: '70', title: 'Newer' }), mine, changed(both, 'New'), same]);
  const { own, both: shared } = await one.former();
  assert.deepEqual([own, shared], [4, 4]);
  assert.deepEqual(await one.bring(old), { outcome: 'brought', count: 1, stays: ['72'] });
  assert.match(one.dialogs[0].detail, /tasks of its own: 4\.[\s\S]*In both folders: 4\. The one of this folder stays, unless only the other one/);
  const titles = async (app) => Promise.all([read, mine, both].map(async ({ id }) => { const task = await app.store.read(id); const field = task?.fields.title; return field && (field.mine ?? field.read); }));
  assert.deepEqual(await titles(one), ['Newer', 'Mine', 'New']);
  assert.deepEqual(await titles(start({ memory, folder: old })), [undefined, undefined, 'Old'], 'the one that could not come is where it was');
  assert.equal(await one.former(), null, 'and it is not asked again');
});

test('one that cannot be read stays where it is and is named', async (t) => {
  const { memory, old, folder } = await before(t, [local('LOCAL-t22222'), local('LOCAL-t33333')]);
  const places = [];
  const stop = memory.store.subscribe((change) => places.push(change));
  await start({ memory, folder: old }).store.save([local('LOCAL-t22222')]);
  stop();
  await memory.plant(places[0].collection, 'local:#LOCAL-t22222', '{');
  await rename(old, folder('shop'));
  const one = start({ memory, folder: folder('shop') });
  assert.deepEqual(await one.bring(old), { outcome: 'brought', count: 1, stays: ['LOCAL-t22222'] });
  const left = start({ memory, folder: old });
  assert.deepEqual([await left.keys(), (await left.rows()).broken], [['LOCAL-t22222'], [{ key: 'LOCAL-t22222', newer: false }]]);
});

test('stopped at any moment nothing is lost, and what was begun with a yes is ended without a second copy', async (t) => {
  const tasks = [local('LOCAL-t22222'), local('LOCAL-t33333'), taskFrom({ sourceId: '70' })];
  let ended = false;
  for (let steps = 0; !ended; steps += 1) {
    assert.ok(steps < 60);
    const { memory, old, folder } = await before(t, tasks);
    const now = folder('shop');
    await rename(old, now);
    await start({ memory, folder: now }).former();
    const real = { ...memory.store };
    let left = steps;
    const cut = (act) => async (...given) => { if (left === 0) throw new Error('stopped'); left -= 1; return act(...given); };
    Object.assign(memory.store, { write: cut(real.write), remove: cut(real.remove) });
    const outcome = await start({ memory, folder: now }).bring(old).then(({ outcome: said }) => said, (error) => error.message);
    ended = left > 0;
    Object.assign(memory.store, real);
    const [there, here] = await Promise.all([old, now].map((one) => start({ memory, folder: one }).keys()));
    assert.deepEqual([...new Set([...there, ...here])].sort(), ['70', 'LOCAL-t22222', 'LOCAL-t33333'], `after ${steps}: ${outcome}`);
    if (outcome === 'brought') assert.equal(here.length, 3, `it said that they are here, after ${steps}`);
    const again = start({ memory, folder: now });
    const asked = await again.former();
    if (outcome === 'brought') assert.equal(asked, null); else await again.bring(old);
    const { rows, broken } = await again.rows();
    assert.deepEqual([rows.length, broken], [3, []], `after ${steps}`);
    assert.deepEqual(await start({ memory, folder: old }).store.entries(), { tasks: [], whole: true }, `after ${steps}`);
  }
});

test('when the folder of before is back while the question is there, nothing moves', async (t) => {
  const { memory, old, folder } = await before(t, [local('LOCAL-t22222')]);
  await rename(old, folder('shop'));
  const one = start({ memory, folder: folder('shop'), answer: async () => { await mkdir(old); return true; } });
  await assert.rejects(one.bring(old), /tasks-former-changed/);
  assert.deepEqual(await one.keys(), []);
});
