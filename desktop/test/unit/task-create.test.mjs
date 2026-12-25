/** A new task and a divided one, without a window and a disk (slice W3): what is missing, what GitHub gets, what the task becomes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { freeKeys } from '../../src/computer/tasks/local-key.mjs';
import { bodyOf, carriedLines, createChange, isDraft, localTask, movedLine, numberOf, placedBy, placedRecord, problemsIn } from '../../src/core/tasks/create.mjs';
import { conditionsFor, fitted, isSplit, MOST_PARTS, moved, named, newSplit, partsOf, problemsOfSplit, withoutPart, withPart } from '../../src/core/tasks/split.mjs';
import { isGithubChange } from '../../src/core/tasks/github-write-paths.mjs';
import { allKept, problemsOf } from '../../src/core/tasks/task.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const AT = '2026-12-25T10:00:00Z';
const PLACE = 'example/orders';
const DRAFT = { title: 'Mark who did not come', text: 'Today it is on paper.', first: 'The day shows it', second: 'It can be searched' };
const LOCAL = localTask('LOCAL-t7kq4m', DRAFT);
const WORDS = { conditions: 'It is done when', partOf: null };
const call = (what, after, outcome = 'done', more = {}) => ({ what, before: null, after, outcome, ...more });
const MADE = [call('issue', DRAFT.title, 'done', { made: '72' })];

test('a draft says what is missing, and only what can go to GitHub is one', () => {
  assert.deepEqual(problemsIn(DRAFT), {});
  assert.deepEqual(problemsIn({ title: ' ', text: 'a\nb', first: '', second: 'x\u202e' }), { title: 'missing', first: 'missing', second: 'hidden' });
  assert.deepEqual(problemsIn({ ...DRAFT, title: 'x'.repeat(257) }), { title: 'long' });
  assert.ok(isDraft({ ...DRAFT, kind: 'bug' }) && isDraft({ ...DRAFT, kind: null }));
  for (const wrong of [null, { ...DRAFT, first: 7 }, { ...DRAFT, kind: 'Epic' }, { ...DRAFT, title: 'a\nb' }]) assert.equal(isDraft(wrong), false);
  assert.deepEqual(problemsOf(localTask('LOCAL-t7kq4m', { ...DRAFT, kind: 'story' })), []);
});

test('the conditions go to GitHub as a list with boxes under the text, and what is empty leaves nothing', () => {
  assert.equal(bodyOf({ text: 'Why', conditions: ['One', 'Two'] }, { ...WORDS, partOf: 'Part of #68' }), 'Why\n\n## It is done when\n\n- [ ] One\n- [ ] Two\n\nPart of #68');
  assert.equal(bodyOf({ text: '', conditions: ['One'] }, WORDS), '## It is done when\n\n- [ ] One');
  const change = createChange(LOCAL, { place: PLACE, board: { id: 'PVT_1', status: 'To do' }, kind: 'Bug', assignee: '11' }, WORDS);
  assert.ok(isGithubChange(change));
  assert.deepEqual([change.target, change.with.title, change.with.kind, change.with.assignee], [null, DRAFT.title, 'Bug', '11']);
  for (const name of ['kind', 'assignee']) assert.ok(!Object.hasOwn(createChange(LOCAL, { place: PLACE }, WORDS).with, name), 'what nobody chose is not a word of ours');
});

test('a task that was sent has the number of GitHub, keeps its conditions, and is a whole record', () => {
  const read = taskFrom({ sourceId: '72', title: DRAFT.title, text: 'As it is there' });
  const about = { place: PLACE, number: '72', at: AT };
  const calls = [...MADE, call('project', 'Orders', 'done', { made: 'PVTI_72' }), call('status', 'To do')];
  const task = placedRecord(LOCAL, { ...about, calls, read });
  assert.deepEqual(problemsOf(task), []);
  assert.deepEqual([task.id, task.key, task.source.projectItem, task.fields.state.read, task.fields.text.read], ['github:example/orders#72', '72', 'PVTI_72', 'To do', 'As it is there']);
  assert.deepEqual(task.fields.conditions.read, ['The day shows it', 'It can be searched']);
  const half = placedRecord(LOCAL, { ...about, calls: [...MADE, call('project', 'Orders', 'refused'), call('status', 'To do', 'not-sent')], read });
  assert.deepEqual([half.source.projectItem, half.fields.state.read], [read.source.projectItem, read.fields.state.read], 'only what was done is said');
});

test('when GitHub cannot be read again, what is not proven is not known', () => {
  const about = { place: PLACE, number: '72', at: AT };
  const task = placedRecord(LOCAL, { ...about, calls: MADE });
  assert.deepEqual(problemsOf(task), []);
  assert.deepEqual([task.fields.title.read, task.fields.text.read, task.fields.state.read, task.fields.assignees.read], [DRAFT.title, null, null, null]);
  assert.equal(placedRecord(LOCAL, { ...about, calls: [{ ...MADE[0], outcome: 'unknown' }] }).fields.title.read, null);
  const before = taskFrom({ sourceId: '72', title: 'Imported meanwhile' });
  const mine = { ...before, fields: { ...before.fields, title: { read: 'Imported meanwhile', base: 'Imported meanwhile', mine: 'Typed here' } } };
  assert.equal(placedRecord(LOCAL, { ...about, calls: MADE, read: before, before: mine }).fields.title.mine, 'Typed here', 'nothing a person wrote is lost');
});

test('the history says which task it was, and carrying it twice puts no line there twice', () => {
  assert.deepEqual(movedLine(LOCAL), { what: 'moved', id: `moved:${LOCAL.id}`, from: { id: LOCAL.id, key: 'LOCAL-t7kq4m', title: DRAFT.title, text: DRAFT.text, conditions: [DRAFT.first, DRAFT.second] } });
  const write = (made, kind = 'create') => ({ at: AT, what: 'write', id: `w-${made}`, write: { kind, place: PLACE, calls: [call('issue', 'x', 'done', made ? { made } : {})] } });
  assert.deepEqual(carriedLines([{ at: AT, what: 'a' }, write('72')], LOCAL).map(({ id }) => id), [`${LOCAL.id}/0`, 'w-72']);
  assert.equal(placedBy([write(undefined), write('72'), { at: AT, what: 'a' }]).writeId, 'w-72');
  assert.equal(placedBy([write(undefined), write('72', 'state')]), null);
  for (const wrong of [undefined, { calls: [] }, { calls: [call('project', 'x', 'done', { made: '72' })] }, { calls: [call('issue', 'x', 'done', { made: 'PRE-7' })] }]) assert.equal(numberOf(wrong), null);
});

test('in a divided task every condition is in one part: none is lost and none is there twice', () => {
  const conditions = ['A', 'B', 'C', 'D'];
  let split = named(named(newSplit(4), 0, 'First'), 1, 'Second');
  assert.deepEqual(problemsOfSplit(split), [{ part: 1, why: 'empty' }]);
  split = moved(moved(split, 1, 1), 3, 1);
  assert.deepEqual(partsOf(split, conditions), [{ title: 'First', conditions: ['A', 'C'] }, { title: 'Second', conditions: ['B', 'D'] }]);
  assert.ok(isSplit(split, conditions));
  const three = moved(named(withPart(split), 2, 'Third'), 0, 2);
  for (const gone of [0, 1, 2]) assert.deepEqual(partsOf(withoutPart(three, gone), conditions).flatMap((part) => part.conditions).toSorted(), conditions, `without part ${gone}`);
  assert.equal(withoutPart(split, 0), split, 'two parts are the fewest');
  assert.equal(Array.from({ length: 20 }).reduce((now) => withPart(now), split).parts.length, MOST_PARTS);
  assert.deepEqual(fitted(split, 2).put, [0, 1]);
});

test('two parts with one title are refused, and so is a split that the window made up', () => {
  const conditions = ['A', 'B'];
  const split = moved(named(named(newSplit(2), 0, 'First'), 1, ' FIRST '), 1, 1);
  assert.deepEqual(problemsOfSplit(split), [{ part: 1, why: 'same' }]);
  const good = named(split, 1, 'Second');
  assert.ok(isSplit(good, conditions));
  for (const wrong of [null, {}, { ...good, put: [0] }, { ...good, put: [0, 2] }, { ...good, put: [0, '1'] }, { ...good, parts: [good.parts[0]] }, { ...good, parts: [good.parts[0], {}] }, { ...good, parts: [good.parts[0], { title: '' }] }]) assert.equal(isSplit(wrong, conditions), false, JSON.stringify(wrong));
  assert.equal(isSplit({ ...good, put: [1] }, ['A']), false, 'one condition cannot be divided');
  // Both parts have a condition here, so only the place of the third is wrong.
  for (const lost of [2, -1, 0.5, null, '1', undefined]) assert.equal(isSplit({ ...good, put: [0, 1, lost] }, ['A', 'B', 'C']), false, `a condition in no part: ${lost}`);
  assert.deepEqual(conditionsFor(LOCAL, 'not used'), [DRAFT.first, DRAFT.second]);
  assert.deepEqual(conditionsFor(taskFrom({}), ' one \n\ntwo'), ['one', 'two']);
});

test('several free keys are different from each other and from the folders of the project', async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'keys-'));
  try {
    await mkdir(path.join(folder, 'docs', 'tasks', 'LOCAL-t22222'), { recursive: true });
    const draws = ['22222', '33333', '33333', 'aaaaa', '44444', '55555'];
    const store = { entries: async () => ({ tasks: [{ id: 'local:#LOCAL-t44444', key: 'LOCAL-t44444' }] }) };
    assert.deepEqual(await freeKeys(folder, store, { count: 2, draw: () => draws.shift() }), ['LOCAL-t33333', 'LOCAL-t55555']);
    await assert.rejects(freeKeys(folder, store, { draw: () => '22222' }), /no free key/);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('a task that moved takes the place of its old self: the list has one of them, also when the disk fails', async () => {
  const memory = createMemoryStore();
  const project = { folder: () => '/work/orders', need: () => '/work/orders' };
  const store = createStore({ dataStore: memory.store, project, digest: createDigest() });
  const other = localTask('LOCAL-t33333', DRAFT);
  await store.save([LOCAL, other]);
  const there = placedRecord(LOCAL, { place: PLACE, number: '72', calls: MADE, at: AT });
  await store.save([there], { without: [LOCAL.id] });
  assert.deepEqual((await store.entries()).tasks.map(({ key }) => key).toSorted(), ['72', 'LOCAL-t33333']);
  assert.equal(await store.read(LOCAL.id), null);
  assert.equal((await store.read(there.id)).key, '72');
  await assert.rejects(store.save([], { without: [there.id] }), /only a task of this computer/);
  assert.equal((await store.save([{ ...there, key: '' }], { without: [other.id] })).refused.length, 1);
  assert.ok(await store.read(other.id), 'when the new one is refused the old one stays');
  await store.save([], { without: [other.id, 'local:#LOCAL-tzzzzz'] });
  assert.deepEqual((await store.entries()).tasks.map(({ key }) => key), ['72']);
});

test('when the record of the moved task is refused, its old self stays', async () => {
  const project = { folder: () => '/work/orders', need: () => '/work/orders' };
  const store = createStore({ dataStore: createMemoryStore().store, project, digest: createDigest() });
  await store.save([LOCAL]);
  const wrong = { ...placedRecord(LOCAL, { place: PLACE, number: '72', calls: MADE, at: AT }), title: 7 };
  const answer = await store.save([wrong], { without: [LOCAL.id] });
  assert.equal(answer.refused.length, 1);
  assert.throws(() => allKept(answer), /not the record of a task/);
  assert.deepEqual((await store.entries()).tasks.map(({ key }) => key), [LOCAL.key]);
});
