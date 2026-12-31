/** The seats of the assembled side of the engine, over the real service that reads the delivery record: when a task is over its desk is freed. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEngineSide } from '../../src/main/engine.mjs';
import { createFacts } from '../../src/services/tasks/facts.mjs';
import { createRecord } from '../../src/services/tasks/record.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const ID = 'github:example/orders#70';
const FILE = JSON.stringify({ forge: { provider: 'github', repository: 'example/orders' } });
const TASK = { id: ID, key: '70', source: { provider: 'github', place: 'example/orders', url: null }, fields: { title: { read: 'Invented' }, text: { read: '' }, state: { read: 'In Progress' }, assignees: { read: [] } }, comments: [], unread: [] };
const saying = (state) => ({ state: 'read', file: FILE, rewritten: false, tip: 'a', problems: [], tasks: [{ id: '70', state, since: '2026-12-31T08:00:00Z', by: null }], releases: [], others: {} });
const NOT_READ = { state: 'not-read', reason: 'timeout' };
/** Longer than everything here that needs no clock. */
const settled = async () => { for (let i = 0; i < 40; i += 1) await new Promise((resolve) => { setImmediate(resolve); }); };

async function side(first) {
  const w = { now: Date.parse('2026-12-31T09:00:00Z'), answer: first, asked: 0, how: [], seats: [] };
  const facts = createFacts({ tasks: { store: { read: async () => TASK } }, digest: { sha256: () => 'x' }, runOf: (id) => w.side?.runs.of(id) ?? null, latestOf: async () => 'ok', approvalsOf: async () => [] });
  const deliveryRecord = { read: async () => { w.asked += 1; return w.answer; } };
  const record = createRecord({ deliveryRecord, project: { folder: () => '/work' }, now: () => new Date(w.now), tasks: { facts } });
  const { store: dataStore } = createMemoryStore();
  w.side = await createEngineSide({
    electron: { app: { getPath: () => '/nowhere' } }, dataStore, workbench: { describe: async () => ({}) }, about: {}, askToConfirm: async () => false,
    settings: { get: () => ({ language: 'en' }) }, onQuit: () => {}, tasks: { facts: { ...facts, read: (id, how) => { w.how.push(how); return facts.read(id, how); } }, record, history: {}, approvals: null },
  });
  w.side.runs.seats(({ kind, taskId, because }) => w.seats.push([kind, taskId, because]));
  w.page = async () => { await facts.read(ID); await settled(); };
  w.touch = async () => { await dataStore.write('task-history', ID, { at: w.now }); await settled(); };
  return w;
}
const FREED = [['seat-freed', ID, 'task-ended']];

test('a seat waits for the record, which a page does not', async () => {
  let come;
  const w = await side(new Promise((resolve) => { come = resolve; }));
  w.side.runs.of(ID);
  await settled();
  come(saying('in_development'));
  await settled();
  w.now += 11_000;
  w.answer = new Promise((resolve) => { come = resolve; });
  await w.touch();
  come(saying('delivered'));
  await settled();
  assert.deepEqual([w.seats, w.asked], [FREED, 2]);
  assert.ok(w.how.length > 0 && w.how.every((how) => how?.waits === true), 'each reading for a seat waits');
});

test('a task that ended while an older answer was kept frees its seat with the next answer, whoever asked for it', async () => {
  const w = await side(saying('in_development'));
  await w.page();
  w.answer = saying('delivered');
  await w.touch();
  assert.deepEqual([w.seats, w.asked], [[], 1], 'the answer of a moment ago still counts');
  w.now += 11_000;
  await w.page();
  assert.deepEqual(w.seats, FREED);
  w.now += 11_000;
  await w.page();
  assert.deepEqual(w.seats, FREED, 'and only once');
});

test('a reading that failed does not keep the seat taken for good', async () => {
  const w = await side(saying('in_development'));
  await w.page();
  w.now += 11_000;
  w.answer = NOT_READ;
  await w.touch();
  assert.deepEqual(w.seats, [], 'what was not read frees nobody');
  w.answer = saying('delivered');
  w.now += 11_000;
  await w.page();
  assert.deepEqual(w.seats, FREED);
});
