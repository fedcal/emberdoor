/** Sending a new task to GitHub, one of this computer, and the parts of a divided one, against an invented GitHub (slice W3). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localTask } from '../../src/core/tasks/create.mjs';
import { taskOfIssue } from '../../src/core/tasks/github-task.mjs';
import { moved, named, newSplit } from '../../src/core/tasks/split.mjs';
import { problemsOf } from '../../src/core/tasks/task.mjs';
import { BOARD, DRAFT, issues, MINE, PROJECT, setup } from '../tasks/create-app.mjs';
import { PLACE } from '../tasks/github.mjs';

test('a board can take a task without a status, and then none is sent', async () => {
  const s = setup();
  const { preview } = await s.run('prepare', { draft: DRAFT, board: { id: 'PVT_1', status: null } });
  assert.deepEqual(preview.calls.map(({ what }) => what), ['issue', 'project']);
});

test('nothing is sent and nothing is kept before the yes, and a no leaves nothing behind', async () => {
  const s = setup();
  s.said.answers = [false];
  const { preview, key } = await s.run('prepare', { draft: DRAFT, board: BOARD, kind: 'Bug' });
  assert.match(key, /^LOCAL-t/);
  assert.deepEqual(preview.calls.map(({ what, after }) => [what, after]), [['issue', DRAFT.title], ['project', 'Orders'], ['status', 'To do']]);
  assert.deepEqual(preview.calls[0].more, [{ name: 'text', value: 'On paper today.\n\n## It is done when\n\n- [ ] The day shows it\n- [ ] It can be searched' }, { name: 'kind', value: 'Bug' }]);
  assert.deepEqual([await s.keys(), s.github.sent], [[], []]);
  const { result, placed } = await s.run('send', { previewId: preview.id });
  assert.deepEqual([result.outcome, placed, await s.keys(), s.github.sent], ['cancelled', null, [], []]);
});

test('a task that is typed here is on GitHub, on the board and in its state, and in the list once', async () => {
  const s = setup();
  const { result, placed } = await s.press({ board: BOARD, kind: 'Bug', assignee: '11' });
  assert.deepEqual([result.outcome, placed], ['done', { id: `github:${PLACE}#74`, key: '74' }]);
  assert.deepEqual(await s.keys(), ['74']);
  const task = await s.store.read(placed.id);
  assert.deepEqual(problemsOf(task), []);
  assert.deepEqual([task.fields.kind.read, task.fields.state.read, task.source.projectItem, task.fields.assignees.read, task.fields.conditions.read], ['Bug', 'To do', 'PVTI_74', ['11'], ['The day shows it', 'It can be searched']]);
  assert.ok(s.said.told.includes('tasks'));
});

test('one that was only here takes the number of GitHub, and its history has both keys and all that was there', async () => {
  const s = setup();
  await s.store.save([MINE]);
  await s.history.add(MINE.id, { what: 'noted', text: 'before' });
  const { placed } = await s.press({ id: MINE.id, draft: { title: 'what the window says is not used' } });
  assert.deepEqual(await s.keys(), ['74']);
  assert.equal((await s.store.read(placed.id)).fields.title.read, DRAFT.title);
  const { entries } = await s.history.read(placed.id);
  assert.deepEqual(entries.map(({ what }) => what), ['moved', 'noted', 'write']);
  assert.deepEqual([entries[0].from.key, entries[0].from.text], ['LOCAL-t7kq4m', DRAFT.text]);
  assert.equal((await s.history.read(MINE.id)).entries.at(-1).to.key, '74');
  await assert.rejects(s.run('prepare', { id: placed.id }), /unexpected/, 'one that is there is not sent again');
});

test('each of the three calls can fail alone: what is done stays, and only the rest is sent again', async () => {
  for (const [broken, fate, ends] of [['issues', 'refused', ['refused', 'not-sent', 'not-sent']], ['AddToProject', 'refused', ['done', 'refused', 'not-sent']], ['SetStatus', 'refused', ['done', 'done', 'refused']]]) {
    const s = setup();
    await s.store.save([MINE]);
    s.github.before = () => { const next = s.github.sent.length; if (next === ['issues', 'AddToProject', 'SetStatus'].indexOf(broken)) s.github.fate = fate; };
    const { result, placed } = await s.press({ id: MINE.id, board: BOARD });
    assert.deepEqual(result.calls.map(({ outcome }) => outcome), ends, broken);
    if (broken === 'issues') { assert.deepEqual([placed, await s.keys()], [null, ['LOCAL-t7kq4m']], 'it stays here'); continue; }
    assert.deepEqual(await s.keys(), ['74'], broken);
    s.github.before = () => {};
    s.github.fate = null;
    const { state, writes: [left] } = await s.run('open');
    assert.deepEqual([state, left.key, left.title, left.outcome], ['ok', '74', DRAFT.title, 'partly']);
    const { preview } = await s.run('resume', { writeId: left.writeId });
    const again = await s.run('send', { previewId: preview.id });
    assert.deepEqual([again.result.outcome, again.placed.key, issues(s).length], ['done', '74', 1], broken);
    const task = await s.store.read(again.placed.id);
    assert.deepEqual([task.fields.state.read, task.source.projectItem], ['To do', 'PVTI_74']);
    assert.deepEqual((await s.run('open')).writes, []);
    assert.equal((await s.history.read(task.id)).entries.filter(({ what }) => what === 'write').length, 1, 'one line for one write');
  }
});

test('after no answer the task stays only here, the button looks and does not create, and nothing is sent twice', async () => {
  for (const fate of ['lost-after', 'lost-before']) {
    const s = setup();
    s.github.fate = fate;
    const { result, placed } = await s.press();
    assert.deepEqual([result.outcome, placed], ['unknown', null]);
    const [key] = await s.keys();
    assert.match(key, /^LOCAL-t/, 'a task that was typed is not lost');
    s.github.clock.at += 10 * 60_000;
    const later = s.again();
    const { writes: [left] } = await later.run('open');
    assert.deepEqual([left.key, left.outcome], [key, 'unknown']);
    const looked = await later.run('look', { writeId: left.writeId });
    assert.deepEqual([looked.result.outcome, looked.placed, looked.result.calls[0].candidates], ['unknown', null, fate === 'lost-after' ? ['74'] : undefined], 'one that looks the same is shown, and not taken for it');
    assert.equal((await later.run('prepare', { id: left.id })).detail, 'one-is-unknown');
    assert.equal(issues(s).length, 1);
  }
});

test('a person says which one it is: the task takes that number, the rest can go on, and nobody else can take it', async () => {
  const s = setup();
  await s.store.save([MINE]);
  s.github.fate = 'lost-after';
  const lost = await s.press({ id: MINE.id, board: BOARD });
  s.github.fate = null;
  s.github.clock.at += 10 * 60_000;
  const { writeId } = lost.result;
  assert.equal((await s.run('itIsThis', { writeId, number: '70' })).answer, 'gone', 'one that does not look the same');
  s.said.answers = [false];
  assert.equal((await s.run('itIsThis', { writeId, number: '74' })).answer, 'cancelled');
  assert.deepEqual(await s.keys(), ['LOCAL-t7kq4m']);
  const { answer, placed, result } = await s.run('itIsThis', { writeId, number: '74' });
  assert.deepEqual([answer, placed.key, result.outcome, await s.keys()], ['said', '74', 'partly', ['74']]);
  const { entries } = await s.history.read(placed.id);
  assert.deepEqual([entries[0].from.key, entries.at(-1).write.calls[0].saidBy], ['LOCAL-t7kq4m', 'person']);
  const { preview } = await s.run('resume', { writeId });
  assert.deepEqual(preview.calls.map(({ what }) => what), ['project', 'status']);
  const ended = (await s.run('send', { previewId: preview.id })).result;
  assert.deepEqual([ended.outcome, ended.calls[0].saidBy], ['done', 'person'], 'it is still said, and not proven');
  assert.equal(issues(s).length, 1);
  s.github.fate = 'lost-after';
  const second = await s.press();
  s.github.fate = null;
  assert.deepEqual((await s.run('look', { writeId: second.result.writeId })).result.calls[0].candidates.includes('75'), true);
  assert.equal((await s.run('itIsThis', { writeId: second.result.writeId, number: '74' })).answer, 'gone', 'the first is not among those of the second');
});

test('a number that was told and not kept here is put in its place at the next start, without sending', async () => {
  const s = setup();
  await s.store.save([MINE]);
  const { preview } = await s.run('prepare', { id: MINE.id });
  s.said.during = () => { s.said.during = () => {}; s.openOther(); };
  const gone = await s.run('send', { previewId: preview.id, project: PROJECT });
  assert.deepEqual([gone.result.outcome, gone.placed, gone.notKept], ['done', null, { key: '74' }]);
  const later = s.again();
  assert.deepEqual(await later.keys(), ['LOCAL-t7kq4m']);
  assert.deepEqual((await later.run('open')).placed.map(({ key }) => key), ['74']);
  assert.deepEqual([await later.keys(), issues(s).length], [['74'], 1]);
  assert.deepEqual((await later.run('open')).placed, []);
});

test('when GitHub cannot be read afterwards the task has its number, and the rest is not known', async () => {
  const s = setup();
  s.said.cannotRead = true;
  const { placed } = await s.press();
  const task = await s.store.read(placed.id);
  assert.deepEqual([task.key, task.fields.title.read, task.fields.state.read], ['74', DRAFT.title, null]);
});

const split = moved(named(named(newSplit(2), 0, 'Show it'), 1, 'Search it'), 1, 1);
const partsOf = async (s, more = {}) => (await s.run('prepareParts', { id: `github:${PLACE}#70`, split, ...more })).parts;
async function withWhole() {
  const s = setup();
  const issue = { ...s.github.issues.get(70), html_url: `https://github.com/${PLACE}/issues/70`, comments: 0 };
  const whole = taskOfIssue(issue, { repository: PLACE, at: s.github.at() });
  await s.store.save([{ ...whole, fields: { ...whole.fields, conditions: { read: ['A', 'B'] } } }]);
  return s;
}

test('the parts of a divided task are made one by one, each says what it is a part of, and the original is not touched', async () => {
  const s = await withWhole();
  const before = structuredClone(s.github.issues.get(70));
  const parts = await partsOf(s);
  assert.deepEqual(parts.map(({ preview }) => preview.calls[0].more[0].value), ['## It is done when\n\n- [ ] A\n\nPart of #70', '## It is done when\n\n- [ ] B\n\nPart of #70']);
  assert.deepEqual(await s.keys(), ['70']);
  for (const { preview } of parts) assert.equal((await s.run('send', { previewId: preview.id })).result.outcome, 'done');
  assert.deepEqual(await s.keys(), ['70', '74', '75']);
  assert.equal(s.said.dialogs, 2, 'a yes for each');
  assert.deepEqual(s.github.issues.get(70), before, 'it stays open, and as it was');
  assert.deepEqual((await s.history.read(`github:${PLACE}#70`)).entries.map(({ what, part }) => [what, part.key, part.title]), [['split', '74', 'Show it'], ['split', '75', 'Search it']]);
});

test('a second part that fails stays here, and only that one is created', async () => {
  const s = await withWhole();
  const [first, second] = await partsOf(s);
  await s.run('send', { previewId: first.preview.id });
  s.said.answers = [false];
  assert.equal((await s.run('send', { previewId: second.preview.id })).result.outcome, 'cancelled');
  assert.deepEqual(await s.keys(), ['70', '74', second.key]);
  const { preview } = await s.run('prepare', { id: second.id });
  assert.match(preview.calls[0].more[0].value, /Part of #70$/);
  await s.run('send', { previewId: preview.id });
  assert.deepEqual([await s.keys(), issues(s).length], [['70', '74', '75'], 2]);
});

test('a no to the first part leaves no part anywhere', async () => {
  const s = await withWhole();
  s.said.answers = [false];
  const [first] = await partsOf(s);
  await s.run('send', { previewId: first.preview.id });
  assert.deepEqual([await s.keys(), s.github.sent], [['70'], []]);
});

test('a task of this computer is divided here: nothing is sent, and the parts name it once it has a number', async () => {
  const s = setup();
  await s.store.save([MINE]);
  const { parts } = await s.run('keepParts', { id: MINE.id, split });
  assert.deepEqual([(await s.keys()).length, s.github.asked.length], [3, 0]);
  assert.doesNotMatch((await s.run('prepare', { id: parts[0].id })).preview.calls[0].more[0].value, /Part of/, 'a key of this computer says nothing to the others');
  await s.press({ id: MINE.id });
  const { preview } = await s.run('prepare', { id: parts[0].id });
  assert.match(preview.calls[0].more[0].value, /Part of #74$/);
  await s.run('send', { previewId: preview.id });
  assert.equal((await s.history.read(`github:${PLACE}#74`)).entries.find(({ what, part }) => what === 'split' && part.title === 'Show it').part.key, '75');
});

test('what is left of a write of one project cannot be sent from another', async () => {
  const s = setup();
  s.github.before = () => { if (s.github.sent.length === 1) s.github.fate = 'refused'; };
  const { result: { writeId, outcome } } = await s.press({ board: BOARD });
  s.github.before = () => {};
  s.github.fate = null;
  assert.equal(outcome, 'partly');
  s.openOther();
  const [asked, sent, dialogs] = [s.github.asked.length, s.github.sent.length, s.said.dialogs];
  await assert.rejects(s.run('resume', { writeId }), /unexpected/);
  assert.deepEqual([s.github.asked.length, s.github.sent.length, s.said.dialogs], [asked, sent, dialogs]);
  assert.deepEqual((await s.run('open')).writes, []);
});

test('a write of another project that holds a task with the same title can be looked at from here, or nobody could go on', async () => {
  const s = setup();
  s.github.fate = 'lost-before';
  const { result: { writeId } } = await s.press();
  s.github.fate = null;
  s.openOther();
  const held = await s.run('prepare', { draft: DRAFT });
  assert.deepEqual([held.detail, held.writeId, held.elsewhere], ['one-is-unknown', writeId, PROJECT], 'and the page can say which folder to open');
  s.github.clock.at += 10 * 60_000;
  const sent = s.github.sent.length;
  const looked = await s.run('look', { writeId: held.writeId });
  assert.deepEqual([looked.result.outcome, looked.placed ?? null, s.github.sent.length, await s.keys()], ['unknown', null, sent, []]);
  assert.equal((await s.run('letGo', { writeId })).answer, 'let-go');
  assert.equal((await s.run('prepare', { draft: DRAFT })).state, 'ready');
});

test('a folder is named only for a write that is not of the open project, and only when it is known', async () => {
  const s = setup();
  s.github.fate = 'lost-before';
  const { result: { writeId } } = await s.press();
  s.github.fate = null;
  const here = await s.run('prepare', { draft: DRAFT });
  assert.deepEqual([here.detail, here.writeId, 'elsewhere' in here], ['one-is-unknown', writeId, false]);
  const [{ key }] = (await s.store.entries()).tasks;
  s.openOther();
  await s.store.save([localTask(key, DRAFT)]);
  assert.equal('elsewhere' in await s.run('prepare', { draft: DRAFT }), false, 'the open one has the task too, so it can be decided here');
  await s.store.forget();
  await s.store.save([localTask('LOCAL-t99999', DRAFT)]);
  assert.equal((await s.run('prepare', { id: 'local:#LOCAL-t99999' })).elsewhere, PROJECT, 'also for one that is here already');
  const whole = taskOfIssue({ ...s.github.issues.get(70), html_url: `https://github.com/${PLACE}/issues/70`, comments: 0 }, { repository: PLACE, at: s.github.at() });
  await s.store.save([{ ...whole, fields: { ...whole.fields, conditions: { read: ['A', 'B'] } } }]);
  const divided = await s.run('prepareParts', { id: whole.id, split: named(split, 0, DRAFT.title) });
  assert.deepEqual([divided.writeId, divided.elsewhere], [writeId, PROJECT], 'and for a part');
  await s.memory.lose('task-lists', PROJECT);
  const nowhere = await s.run('prepare', { draft: DRAFT });
  assert.deepEqual([nowhere.writeId, 'elsewhere' in nowhere], [writeId, false], 'no folder is made up');
});

test('from another project nobody can say that a number is the task: the one that has it is not lost', async () => {
  const s = setup();
  await s.store.save([MINE]);
  const { preview } = await s.run('prepare', { id: MINE.id });
  s.said.during = () => { s.said.during = () => {}; s.openOther(); };
  await s.run('send', { previewId: preview.id, project: PROJECT });
  const later = s.again();
  const twin = localTask('LOCAL-t22222', DRAFT);
  await later.store.save([twin]);
  later.github.fate = 'lost-before';
  const { result: { writeId } } = await later.press({ id: twin.id });
  later.github.fate = null;
  later.github.clock.at += 10 * 60_000;
  assert.equal((await later.run('itIsThis', { writeId, number: '74' })).answer, 'taken');
  later.openOther();
  const [asked, dialogs] = [later.github.asked.length, later.said.dialogs];
  await assert.rejects(later.run('itIsThis', { writeId, number: '74' }), /unexpected/);
  assert.deepEqual([later.github.asked.length, later.said.dialogs], [asked, dialogs], 'nothing is asked of anybody');
  const back = later.again();
  await back.run('open');
  assert.deepEqual(await back.keys(), ['74', 'LOCAL-t22222']);
});

test('what the window makes up is refused, and only an issue of this repository is opened', async () => {
  const s = setup();
  for (const wrong of [{ draft: {} }, { draft: DRAFT, board: 'PVT_1' }, { draft: DRAFT, kind: 7 }, { draft: DRAFT, assignee: 11 }, { id: 'local:#LOCAL-tzzzzz' }]) await assert.rejects(s.run('prepare', wrong), /unexpected/);
  for (const name of ['send', 'resume', 'look', 'letGo']) await assert.rejects(s.run(name, { previewId: 'x', writeId: 'x' }), /unexpected/, name);
  await assert.rejects(s.run('keepParts', { id: MINE.id, split }), /unexpected/);
  await assert.rejects(s.run('open', { project: '/work/other' }), /other-project/);
  await s.run('page', { number: '74' });
  await s.run('page', { number: '74/../../x' });
  assert.deepEqual(s.said.opened, [`https://github.com/${PLACE}/issues/74`, null]);
  const nowhere = setup({ repository: null });
  assert.deepEqual([await nowhere.run('ways'), await nowhere.run('prepare', { draft: DRAFT })], [{ ways: [] }, { state: 'no-platform' }]);
  assert.equal((await s.run('ways')).ways[0].kinds.state, 'read');
});
