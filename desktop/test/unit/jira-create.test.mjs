/** A new task on Jira, one of this computer that goes there, and the parts of a divided one, against the invented Jira (slice J2). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyOf, createChange, localTask, numberOf, placedRecord, shownKey } from '../../src/core/tasks/create.mjs';
import { isJiraChange } from '../../src/core/tasks/jira-task.mjs';
import { moved, named, newSplit } from '../../src/core/tasks/split.mjs';
import { problemsOf } from '../../src/core/tasks/task.mjs';
import { commands } from '../../src/parts/taskCreate/computer.mjs';
import { answers, issue, JIRA_PLACE, JIRA_TASK, withPages } from '../tasks/jira-pages.mjs';
import { fileOf } from '../tasks/jira.mjs';

const DRAFT = { title: 'Mark who did not come', text: 'On paper.', first: 'The day shows it', second: 'It can be searched' };
const LOCAL = localTask('LOCAL-t7kq4m', { ...DRAFT, text: 'On paper\ttoday.' });
const WORDS = { conditions: 'It is done when', partOf: null };
const HERE = { provider: 'jira', kind: '10001' };
const NO_GITHUB = { read: async () => ({ state: 'no', reason: 'not-signed-in' }) };
let count = 0;
const partOf = (it, more = {}) => {
  const run = it.run(commands({ ...it.given, openListed: async (page) => page, issueWords: (key) => ({ ...WORDS, partOf: key && `Part of ${key}` }) },
    { places: NO_GITHUB, platforms: { jira: it.jira, github: { read: async () => { throw new Error('GitHub is not asked'); } } }, draw: () => `${'23456789bcdf'[(count += 1) % 12]}2222`, ...more }));
  return (name, given) => run(`taskCreate.${name}`, given);
};
const keys = async ({ store }) => (await store.entries()).tasks.map(({ key }) => key).toSorted();

test('what Jira gets of a task: its words and conditions as plain lines, a type, and nothing that Jira would not take', () => {
  assert.equal(bodyOf({ text: 'Why', conditions: ['One', 'Two'] }, { ...WORDS, partOf: 'Part of PRE-70' }, { isPlain: true }), 'Why\n\nIt is done when:\n- One\n- Two\n\nPart of PRE-70');
  const change = createChange(LOCAL, { place: JIRA_PLACE, kind: '10001' }, WORDS);
  assert.deepEqual(change, { kind: 'create', place: JIRA_PLACE, target: null, because: '', with: { type: '10001', title: DRAFT.title, text: 'On paper  today.\n\nIt is done when:\n- The day shows it\n- It can be searched' } });
  assert.equal(isJiraChange(change), true);
  assert.deepEqual([shownKey('74'), shownKey('PRE-70')], ['#74', 'PRE-70']);
});

test('the number that Jira gave is that of a task of Jira, and what is proven without a reading says no more than that', () => {
  const calls = [{ what: 'create', before: null, after: DRAFT.title, outcome: 'done', made: 'PRE-71' }];
  assert.equal(numberOf({ calls }), 'PRE-71');
  for (const made of ['71', 'pre-71', 'PRE-0', '../x', undefined]) assert.equal(numberOf({ calls: [{ ...calls[0], made }] }), null);
  const task = placedRecord(LOCAL, { place: JIRA_PLACE, number: 'PRE-71', calls, at: '2026-12-25T10:00:00Z' });
  assert.deepEqual([task.id, task.source.url, task.fields.state.read, problemsOf(task)], [`jira:${JIRA_PLACE}#PRE-71`, 'https://example.atlassian.net/browse/PRE-71', null, []]);
});

test('where it can go: Jira first when the project keeps its tasks there, and each says by itself why it cannot be read', withPages({ repository: 'example/orders' }, async (it) => {
  const [jira, github, ...more] = (await partOf(it)('ways')).ways;
  assert.deepEqual([jira.provider, jira.state, jira.place, jira.kinds, jira.people], ['jira', 'ok', JIRA_PLACE, { state: 'read', isNeeded: true, all: [{ id: '10001', name: 'Task' }] }, { state: 'later' }]);
  assert.deepEqual([github, more], [{ provider: 'github', place: 'example/orders', state: 'no', reason: 'not-signed-in' }, []]);
  it.site.jira.faults['GET /myself'] = answers({}, 401);
  const [refused] = (await partOf(it)('ways')).ways;
  assert.deepEqual([refused.state, refused.reason, refused.detail], ['no', 'not-signed-in', 'key-refused']);
}));
test('a file that names no project of Jira is said, and nothing is guessed', withPages({ file: fileOf({ project: undefined }) }, async (it) => {
  const [jira] = (await partOf(it)('ways')).ways;
  assert.deepEqual([jira.state, jira.place], ['no-project', null]);
  assert.deepEqual(await partOf(it)('prepare', { ...HERE, draft: DRAFT }), { state: 'no-platform' });
}));

test('it is shown whole, sent once after a yes, read again, and is one task under the key of Jira', withPages({}, async (it) => {
  const run = partOf(it);
  const { preview, provider, key } = await run('prepare', { ...HERE, draft: DRAFT });
  assert.deepEqual([provider, preview.account, preview.calls.length, it.site.writes()], ['jira', 'Mia', 1, 0]);
  assert.deepEqual(preview.calls[0].more.map(({ name }) => name), ['kind', 'text']);
  const { result, placed } = await run('send', { previewId: preview.id });
  assert.deepEqual([result.outcome, placed, it.site.writes()], ['done', { id: `jira:${JIRA_PLACE}#PRE-71`, key: 'PRE-71' }, 1]);
  const body = JSON.stringify(it.site.jira.made[0].fields);
  for (const word of [DRAFT.title, 'It is done when:', 'It can be searched']) assert.ok(body.includes(word), word);
  assert.deepEqual(await keys(it), ['PRE-71']);
  const task = await it.store.read(placed.id);
  assert.deepEqual(task.fields.conditions.read, [DRAFT.first, DRAFT.second]);
  const { entries } = await it.history.read(placed.id);
  assert.equal(entries.find(({ what }) => what === 'moved').from.key, key);
}));

test('without a type, with a type of nowhere, or with what Jira has no place for, nothing is shown to be sent', withPages({}, async (it) => {
  const run = partOf(it);
  assert.deepEqual(await run('prepare', { ...HERE, kind: null, draft: DRAFT }), { state: 'no', reason: 'not-allowed', detail: 'no-kind' });
  assert.equal((await run('prepare', { ...HERE, kind: '7', draft: DRAFT })).detail, 'no-kind');
  await assert.rejects(run('prepare', { ...HERE, assignee: '11', draft: DRAFT }), /unexpected/);
  await assert.rejects(run('prepare', { ...HERE, board: { id: 'PVT_1', status: null }, draft: DRAFT }), /unexpected/);
  await assert.rejects(run('prepare', { ...HERE, provider: 'nobody', draft: DRAFT }), /unexpected/);
  assert.deepEqual([it.site.writes(), await keys(it)], [0, []]);
}));

test('no answer leaves it here as not known, it is never sent again, and a look finds it by its mark', async () => {
  let isLost = true;
  await withPages({ ends: (ended, input) => (isLost && input.do === 'write' ? { ...ended, code: null, stdout: '', reason: 'timeout' } : ended) }, async (it) => {
    const run = partOf(it);
    const { preview, key } = await run('prepare', { ...HERE, draft: DRAFT });
    const { result, placed } = await run('send', { previewId: preview.id });
    assert.deepEqual([result.outcome, placed, await keys(it)], ['unknown', null, [key]]);
    const { writes: [open] } = await run('open');
    assert.deepEqual([open.provider, open.key, open.outcome], ['jira', key, 'unknown']);
    isLost = false;
    const found = await run('look', { writeId: result.writeId });
    assert.deepEqual([found.result.outcome, found.placed.key, await keys(it), it.site.writes()], ['done', 'PRE-71', ['PRE-71'], 1]);
  })();
});

test('the parts of a task of Jira are made there and say of which task they are a part; the address is made here', withPages({}, async (it) => {
  const run = partOf(it);
  it.site.jira.faults['GET /issue/PRE-70'] = answers(issue(70));
  await it.store.save([(await it.jira.read(JIRA_TASK)).value]);
  const split = named(named(moved(newSplit(2), 1, 1), 0, 'One'), 1, 'Two');
  const { state, parts } = await run('prepareParts', { ...HERE, id: JIRA_TASK, split, typed: 'A\nB' });
  assert.deepEqual([state, parts.length], ['ready', 2]);
  assert.match(parts[0].preview.calls[0].more.find(({ name }) => name === 'text').value, /- A\n\nPart of PRE-70$/);
  assert.equal(await run('page', { provider: 'jira', number: 'PRE-70' }), 'https://example.atlassian.net/browse/PRE-70');
  await assert.rejects(run('prepareParts', { provider: 'github', kind: null, id: JIRA_TASK, split, typed: 'A\nB' }).then(({ state: no }) => { if (no === 'no-platform') throw new Error('unexpected'); }), /unexpected/);
}));
