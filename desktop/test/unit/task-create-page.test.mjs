/** The page of a new task (E-05) and of a divided one (E-07): what the window does, and its screens drawn. Every answer is invented. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { localTask } from '../../src/core/tasks/create.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { ON } from '../../src/parts/index.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';
import { after1, ALREADY, AT, call, DONE, DRAFT, HALF_KNOWN, JIRA, MADE, MINE, NOTHING, only, open, PARTLY, planned, PROJECT, ready, sent, THERE, typed, UNKNOWN, WAYS } from '../tasks/create-page.mjs';

describe('the window', { skip: !ON.tasks && 'the page is there only with the switch tasks' }, () => {
  test('with one board it is chosen with its first status, and without a repository a task stays here', async () => {
    assert.deepEqual((await open()).view().choice, { where: 'github', board: 'PVT_1', status: 'To do', kind: null, assignee: null });
    const two = { ...WAYS, boards: { ...WAYS.boards, all: [...WAYS.boards.all, { ...WAYS.boards.all[0], id: 'PVT_2', statuses: ['New'] }] } };
    const other = { ...two, boards: { ...two.boards, all: two.boards.all.map((board, i) => ({ ...board, isOwn: i === 1 })) } };
    assert.equal((await open(only(other))).view().choice.board, 'PVT_2', 'the only one of this repository');
    const { session, view } = await open(only(two));
    assert.equal(view().choice.board, null, 'of two the person chooses');
    session.chooseCreate({ board: 'PVT_2' });
    assert.deepEqual([view().choice.board, view().choice.status], ['PVT_2', 'New']);
    session.chooseCreate({ board: null });
    assert.equal(view().choice.status, null);
    assert.equal((await open(only())).view().choice.where, 'here');
  });

  test('on Jira the type has to be chosen before anything is asked, and another platform has its own choices', async () => {
    const { session, view, given } = await open({ ...only(JIRA, WAYS), 'taskCreate.prepare': ready() });
    assert.deepEqual(view().choice, { where: 'jira', board: null, status: null, kind: null, assignee: null }, 'the first is where the project keeps its tasks');
    typed(session);
    await session.previewCreate();
    assert.deepEqual([view().problems.kind, session.getState().focus.id, given('taskCreate.prepare')], ['missing', 'create-kind', []]);
    session.chooseCreate({ kind: '10002' });
    assert.equal(view().problems.kind, null);
    await session.previewCreate();
    assert.deepEqual(given('taskCreate.prepare'), [{ project: PROJECT, id: null, draft: DRAFT, provider: 'jira', board: null, kind: '10002', assignee: null }]);
    await session.leavePreview();
    session.chooseCreate({ where: 'github' });
    assert.deepEqual([view().choice.board, view().choice.kind], ['PVT_1', null]);
    session.chooseCreate({ where: 'here' });
    session.beginSending(MINE.id);
    await session.show('taskCreate');
    assert.equal(view().choice.where, 'jira', 'what is sent goes to a platform');
  });
  test('a platform that could not be read is asked again, and nothing is shown to be sent while it cannot', async () => {
    const no = { ...JIRA, state: 'no', reason: 'not-signed-in', detail: 'no-key-name' };
    const { session, given } = await open({ 'taskCreate.ways': [{ ways: [no] }, { ways: [no] }, { ways: [JIRA] }], 'taskCreate.prepare': ready() });
    typed(session);
    await session.previewCreate();
    assert.deepEqual([given('taskCreate.ways').length, given('taskCreate.prepare').length, session.getState().focus.id], [2, 0, 'ways-failed']);
    await session.previewCreate();
    assert.deepEqual([given('taskCreate.ways').length, session.getState().focus.id], [3, 'create-kind']);
  });

  test('nothing is asked while something is missing, and nothing is sent before it was shown', async () => {
    const { session, view, given } = await open({ 'taskCreate.prepare': ready(), 'taskCreate.send': DONE });
    await session.previewCreate();
    assert.deepEqual([view().problems, session.getState().focus.id, given('taskCreate.prepare')], [{ title: 'missing', first: 'missing' }, 'new-title', []]);
    await session.sendCreate;
    typed(session);
    assert.equal(session.isUnsaved(), true);
    await session.previewCreate();
    assert.deepEqual(given('taskCreate.prepare'), [{ project: PROJECT, id: null, draft: DRAFT, provider: 'github', board: { id: 'PVT_1', status: 'To do' }, kind: null, assignee: null }]);
    assert.deepEqual(given('taskCreate.send'), []);
    await session.sendCreate();
    assert.deepEqual(given('taskCreate.send'), [{ project: PROJECT, previewId: 'p-LOCAL-t22222' }]);
    assert.equal(session.isUnsaved(), false);
    await session.sendCreate();
    assert.equal(given('taskCreate.send').length, 1);
  });

  test('a no, and a refusal, go back to the form with all that was typed', async () => {
    for (const outcome of ['cancelled', 'refused']) {
      const { view, said } = await after1(NOTHING(outcome, { reason: 'no-right' }));
      assert.deepEqual([view().items, view().draft, view().note.result.outcome, said()], [null, DRAFT, outcome, `taskCreate.said.${outcome}`]);
    }
  });

  test('a write that is not over is looked for or taken up again, and never prepared as a new one', async () => {
    const unknown = await after1(UNKNOWN);
    const write = { ...UNKNOWN.result, id: 'local:#LOCAL-t22222', key: 'LOCAL-t22222', title: DRAFT.title, provider: 'github' };
    assert.deepEqual([unknown.view().draft.title, unknown.said()], ['', 'taskCreate.said.unknown'], 'it is in the list now');
    const later = await open({ 'taskCreate.open': { state: 'ok', writes: [write], placed: [] }, 'taskCreate.look': DONE });
    await later.session.lookForCreate('w-1');
    assert.deepEqual([later.view().items[0].placed.key, later.given('taskCreate.prepare')], ['74', []]);
    const half = await open({ 'taskCreate.open': { state: 'ok', writes: [{ ...write, ...PARTLY.result }], placed: [] }, 'taskCreate.resume': { state: 'ready', preview: { ...ready().preview, calls: planned('x').slice(2), done: 2 } }, 'taskCreate.send': NOTHING('cancelled') });
    await half.session.resumeCreate('w-1');
    assert.equal(half.view().items[0].preview.done, 2);
    await half.session.sendCreate();
    assert.equal(half.view().items[0].result.outcome, 'partly', 'a no leaves it half done, and says so');
  });

  test('while one is not over another new task can be begun, and the first is listed over the form', async () => {
    const one = await open({ 'taskCreate.prepare': ready(), 'taskCreate.send': UNKNOWN });
    typed(one.session);
    await one.session.previewCreate();
    await one.session.sendCreate();
    one.session.beginTask();
    assert.deepEqual([one.view().items, one.view().draft.title], [null, '']);
    typed(one.session);
    one.session.beginTask();
    assert.equal(one.view().draft.title, DRAFT.title, 'what was typed stays');
    await one.session.lookForCreate('nobody');
    assert.equal(one.view().items, null, 'one that the list does not have breaks nothing');
  });

  test('the parts go one after the other and stop at the first that fails; only the missing one is shown again', async () => {
    const parts = [ready('LOCAL-t22222', 'One'), ready('LOCAL-t33333', 'Two'), ready('LOCAL-t44444', 'Three')];
    const { session, view, given } = await open({
      'taskCreate.task': { task: { ...THERE, fields: { ...THERE.fields, conditions: { read: ['A', 'B', 'C'] } } }, papers: null }, 'taskCreate.prepareParts': { state: 'ready', parts },
      'taskCreate.send': [DONE, NOTHING('refused', { reason: 'no-right' }), DONE, DONE], 'taskCreate.prepare': ready('LOCAL-t33333', 'Two'),
    }, 'en', (one) => one.beginSplit(THERE.id));
    await session.previewCreate();
    assert.equal(given('taskCreate.prepareParts').length, 0, 'a part without a title is not shown');
    session.addPart();
    ['One', 'Two', 'Three'].forEach((title, i) => { session.typePart(i, title); session.putCondition(i, i); });
    await session.previewCreate();
    await session.sendCreate();
    assert.deepEqual([given('taskCreate.send').length, view().items.map(({ result }) => result?.outcome ?? null)], [2, ['done', 'refused', null]]);
    await session.previewMissing();
    assert.deepEqual(given('taskCreate.prepare').map(({ id }) => id), ['local:#LOCAL-t33333', 'local:#LOCAL-t44444']);
    await session.sendCreate();
    assert.deepEqual(view().items.map(({ result }) => result.outcome), ['done', 'done', 'done']);
  });

  test('a task that GitHub has already is said so, and is never among those that can be created', async () => {
    const sending = (answers) => open({ 'taskCreate.task': { task: MINE, papers: null }, ...answers }, 'en', (s) => s.beginSending(MINE.id));
    const refused = await sending({ 'taskCreate.prepare': ALREADY });
    await refused.session.previewCreate();
    assert.deepEqual([refused.view().items[0].already, refused.view().note, refused.said(), refused.given('taskCreate.send')], ['74', null, 'taskCreate.said.already', []]);
    const late = await sending({ 'taskCreate.prepare': ready(MINE.key), 'taskCreate.send': { ...NOTHING('refused', { reason: 'not-allowed', detail: 'made-already' }), already: '74', placed: DONE.placed } });
    await late.session.previewCreate();
    await late.session.sendCreate();
    assert.deepEqual([late.view().items[0].already, late.view().note, late.said()], ['74', null, 'taskCreate.said.already']);
    assert.equal(late.session.isUnsaved(), false);
  });

  test('of two parts that are there already it is not said that they were created', async () => {
    const { session, said, given } = await open({
      'taskCreate.task': { task: { ...THERE, fields: { ...THERE.fields, conditions: { read: ['A', 'B'] } } }, papers: null }, 'taskCreate.prepareParts': { state: 'ready', parts: [ready('LOCAL-t1', 'One'), ready('LOCAL-t2', 'Two')] },
      'taskCreate.send': ['73', '74'].map((already) => ({ ...NOTHING('refused', { reason: 'not-allowed', detail: 'made-already' }), already })),
    }, 'en', (one) => one.beginSplit(THERE.id));
    ['One', 'Two'].forEach((title, i) => { session.typePart(i, title); session.putCondition(i, i); });
    await session.previewCreate();
    await session.sendCreate();
    assert.deepEqual([given('taskCreate.send').length, said()], [2, 'taskCreate.said.already']);
  });
  test('of the parts, one that is there already does not stop the others and is not shown again', async () => {
    const titles = ['One', 'Two', 'Three'];
    const { session, view, given, said } = await open({
      'taskCreate.task': { task: { ...THERE, fields: { ...THERE.fields, conditions: { read: ['A', 'B', 'C'] } } }, papers: null },
      'taskCreate.prepareParts': { state: 'ready', parts: titles.map((title, i) => ready(`LOCAL-t${i}`, title)) },
      'taskCreate.send': [{ ...NOTHING('refused', { reason: 'not-allowed', detail: 'made-already' }), already: '73' }, NOTHING('refused', { reason: 'no-right' }), DONE], 'taskCreate.prepare': [ALREADY, ready('LOCAL-t2', 'Three')],
    }, 'en', (one) => one.beginSplit(THERE.id));
    session.addPart();
    titles.forEach((title, i) => { session.typePart(i, title); session.putCondition(i, i); });
    await session.previewCreate();
    await session.sendCreate();
    await session.previewMissing();
    assert.deepEqual(view().items.map(({ already = null, preview }) => [already, preview !== null]), [['73', false], ['74', false], [null, true]]);
    await session.sendCreate();
    assert.deepEqual([given('taskCreate.send').length, said()], [3, 'taskCreate.said.done']);
  });

  test('what was typed to divide a task is there again after another task, for each of them, until it is divided', async () => {
    const OTHER = localTask('LOCAL-t99999', { ...DRAFT, second: 'Two' });
    const of = { [MINE.id]: MINE, [THERE.id]: THERE, [OTHER.id]: OTHER };
    const { session, view } = await open({
      'taskCreate.task': ({ id }) => ({ task: of[id] ?? null, papers: null }), 'taskCreate.keepParts': { parts: [{ id: 'local:#LOCAL-t33333', key: 'LOCAL-t33333', title: 'Show' }] },
    });
    const go = async (begin) => { begin(); await session.show('taskCreate'); };
    await go(() => session.beginSplit(MINE.id));
    session.typePart(0, 'Show');
    session.typePart(1, 'Search');
    session.putCondition(1, 1);
    await go(() => session.beginSplit(THERE.id));
    assert.deepEqual([view().typed, view().split.parts[0].title], ['', ''], 'nothing of one task is in another');
    session.typeConditions('A\nB');
    await go(() => session.beginTask());
    assert.equal(session.isUnsaved(), true, 'what is kept is still not saved');
    await go(() => session.beginSending(MINE.id));
    await go(() => session.beginSplit(MINE.id));
    assert.deepEqual(view().split, { parts: [{ title: 'Show' }, { title: 'Search' }], put: [0, 1] });
    await go(() => session.beginSplit(THERE.id));
    assert.deepEqual([view().typed, view().split.put.length], ['A\nB', 2]);
    session.typeConditions('');
    await go(() => session.beginSplit(MINE.id));
    await session.keepCreateHere();
    await go(() => session.beginSplit(OTHER.id));
    await go(() => session.beginSplit(MINE.id));
    assert.deepEqual([view().split.parts[0].title, session.isUnsaved()], ['', false], 'it was divided');
  });
});

describe('the screens', { skip: !ON.tasks && 'the screens are built only with the switch tasks' }, () => {
  let bundled;
  before(async () => { bundled = await bundleScreens(); });
  after(() => bundled?.remove());
  async function drawn({ session, ask }) {
    const page = bundled.drawing.draw(session, ask);
    assert.deepEqual(textsOutsideText(page), []);
    assert.deepEqual(Object.keys(TEXTS.en).filter((key) => /^task(s|Create)?\./.test(key) && page.includes(`>${key}<`)), []);
    assert.doesNotMatch(page.replace(/gh auth[^<]*/g, ''), />[^<]*\{[a-z]+\}[^<]*</, 'a place that nobody filled');
    return page;
  }

  test('the form says where it goes, that nothing is created yet, and what cannot be sent', async () => {
    assert.match(await drawn(await open()), /GitHub, example\/orders[\s\S]*Title[\s\S]*Board[\s\S]*Type[\s\S]*Who has it[\s\S]*Nobody for now[\s\S]*Nothing is created yet/);
    assert.match(await drawn(await open({}, 'it')), /Dove nasce[\s\S]*Bacheca[\s\S]*Ancora non viene creato nulla/);
    for (const [kinds, words] of [[{ state: 'none' }, /has no types on GitHub/], [{ state: 'not-allowed' }, /only from who may write/], [{ state: 'not-read', reason: 'no-network' }, /types could not be read[\s\S]*No answer came/]]) assert.match(await drawn(await open(only({ ...WAYS, kinds }))), words);
    for (const [people, words] of [[{ state: 'none' }, /says nobody who can have it/], [{ state: 'not-allowed' }, /person only from who may write/], [{ state: 'not-read', reason: 'no-network' }, /people could not be read[\s\S]*No answer came/], [{ ...WAYS.people, isWhole: false }, /more people than the app reads/]]) assert.match(await drawn(await open(only({ ...WAYS, people }))), words);
    assert.match(await drawn(await open(only({ ...WAYS, boards: { state: 'not-read', reason: 'no-right' } }))), /boards could not be read/);
    assert.match(await drawn(await open(only({ provider: 'github', place: 'example/orders', state: 'no', reason: 'not-signed-in' }))), /GitHub could not be read[\s\S]*Nobody is signed in/);
  });
  test('on Jira the page says Jira, its types and its key, and never the sign of a number of GitHub', async () => {
    const page = await drawn(await open(only(JIRA, WAYS)));
    assert.match(page, /Jira, example\.atlassian\.net\/PRE[\s\S]*GitHub, example\/orders[\s\S]*Jira always wants one[\s\S]*Story[\s\S]*gives a new task of Jira to nobody[\s\S]*writes on Jira with your account/);
    assert.doesNotMatch(page, /create-board/);
    for (const [state, words] of [['no-project', /no project of it/], ['bad-site', /address of Jira/]]) assert.match(await drawn(await open(only({ provider: 'jira', place: null, state }))), words);
    assert.match(await drawn(await open(only({ ...JIRA, state: 'no', reason: 'not-signed-in', detail: 'no-key-name' }))), /Jira could not be read[\s\S]*under which name you keep your key/);
    const calls = [{ what: 'create', before: null, after: DRAFT.title, more: [{ name: 'kind', value: 'Story' }, { name: 'text', value: 'Whole text' }] }];
    const done = sent('done', [call('create', DRAFT.title, 'done', { made: 'PRE-71' })], { placed: { id: 'jira:example.atlassian.net/PRE#PRE-71', key: 'PRE-71' } });
    const one = await open({ ...only(JIRA), 'taskCreate.prepare': { ...ready(undefined, undefined, { calls }), provider: 'jira' }, 'taskCreate.send': done });
    typed(one.session);
    one.session.chooseCreate({ kind: '10001' });
    await one.session.previewCreate();
    assert.match(await drawn(one), /A new task on Jira, as maria[\s\S]*Title: Mark who did not come[\s\S]*Type: Story[\s\S]*nobody for now[\s\S]*Create on Jira/);
    await one.session.sendCreate();
    const made = await drawn(one);
    assert.match(made, /Created: task PRE-71\. Read again on Jira[\s\S]*Open PRE-71 on Jira/);
    assert.doesNotMatch(made, /#PRE/);
    await one.session.openCreated('jira', 'PRE-71');
    assert.deepEqual(one.given('taskCreate.page'), [{ project: PROJECT, provider: 'jira', number: 'PRE-71' }]);
  });
  test('a task of this computer goes to the platform that the person says', async () => {
    const page = await drawn(await open({ ...only(JIRA, WAYS), 'taskCreate.task': { task: MINE, papers: null } }, 'it', (s) => s.beginSending(MINE.id)));
    assert.match(page, /Manda al gruppo: LOCAL-t7kq4m[\s\S]*Da adesso l’originale sta su[\s\S]*prende il numero di Jira/);
  });
  test('only here: that nobody else sees it, and no type is asked', async () => {
    const page = await drawn(await open(only()));
    assert.match(page, /no repository on GitHub[\s\S]*The group does not see it[\s\S]*id="save-task"/);
    assert.doesNotMatch(page, /create-kind|id="preview"/);
  });
  test('the preview has every word that is sent, the account, and that no type and nobody go with it', async () => {
    const one = await open({ 'taskCreate.prepare': ready() });
    typed(one.session);
    await one.session.previewCreate();
    assert.match(await drawn(one), /as maria[\s\S]*Title: Mark who did not come[\s\S]*Text: Whole text\n\n- \[ \] The day shows it[\s\S]*Board: Orders[\s\S]*Status: To do[\s\S]*Type: none is sent[\s\S]*Who has it: nobody for now[\s\S]*takes 3 steps/);
  });
  test('the preview has the type and the person, by the name that is sent', async () => {
    const [first, ...rest] = planned(DRAFT.title);
    const whole = [{ ...first, more: [...first.more, { name: 'kind', value: 'Bug' }, { name: 'assignee', value: 'anna' }] }, ...rest];
    const one = await open({ 'taskCreate.prepare': ready(undefined, undefined, { calls: whole }) });
    typed(one.session);
    one.session.chooseCreate({ assignee: '11' });
    await one.session.previewCreate();
    assert.equal(one.given('taskCreate.prepare')[0].assignee, '11');
    const page = await drawn(one);
    assert.match(page, /Type: Bug[\s\S]*Who has it: anna/);
    assert.doesNotMatch(page, /none is sent|nobody for now/i);
  });
  test('each end says what is there: all, a part, or that nobody knows', async () => {
    assert.match(await drawn(await after1(DONE)), /Created: task #74[\s\S]*LOCAL-t22222, only on this computer/);
    assert.match(await drawn(await after1({ ...DONE, placed: null, notKept: { key: '74' } })), /could not write that here/);
    const half = await drawn(await after1(PARTLY));
    assert.match(half, /Created in part[\s\S]*There[\s\S]*Status “To do”[\s\S]*does not have this status[\s\S]*does not create a second task[\s\S]*id="resume-w-1"/);
    const unknown = await drawn(await after1(UNKNOWN, 'it'));
    assert.match(unknown, /Non si sa se è stata creata[\s\S]*#81[\s\S]*id="look-w-1"/);
    assert.doesNotMatch(unknown, /id="(create|preview|preview-missing|save-task)"/);
    assert.match(await drawn(await after1(NOTHING('refused', { reason: 'no-right' }))), /GitHub did not create it[\s\S]*may not do it/);
  });
  test('one that has its number is never said to be not known: the number, what differs, the way to it, and what was not sent', async () => {
    const one = await after1(MADE);
    assert.equal(one.said(), 'taskCreate.said.made');
    const page = await drawn(one);
    assert.match(page, /Created as #74[\s\S]*74 · Mark who did not come[\s\S]*The type is not the one that was sent[\s\S]*There, to check[\s\S]*Not sent[\s\S]*You can do them on GitHub[\s\S]*Open #74 on GitHub/);
    assert.doesNotMatch(page, /Nobody knows|no sure answer|LOCAL-t22222|id="resume-/);
    assert.match(await drawn(await after1(MADE, 'it')), /Creata come #74[\s\S]*Il tipo non è quello che è stato inviato[\s\S]*C’è, da controllare/);
    const alone = await drawn(await after1({ ...MADE, result: { ...MADE.result, calls: MADE.result.calls.slice(0, 1) } }));
    assert.doesNotMatch(alone, /You can do them on GitHub/);
    const other = { ...MADE, result: { ...MADE.result, calls: [{ ...MADE.result.calls[0], readBack: 'Another title', detail: 'read-back-differs' }] } };
    assert.match(await drawn(await after1(other)), /On GitHub now: Another title/);
    const looked = await open({ 'taskCreate.open': { state: 'ok', writes: [{ ...MADE.result, id: DONE.placed.id, key: '74', title: DRAFT.title }], placed: [] }, 'taskCreate.look': MADE });
    assert.match(await drawn(looked), /Created as #74/);
    await looked.session.lookForCreate('w-1');
    assert.equal(looked.said(), 'taskCreate.looked.made');
    assert.doesNotMatch(await drawn(looked), /still cannot tell/);
  });
  test('one that GitHub made and that has no place here yet says so, and offers nothing to send', async () => {
    const write = { ...DONE.result, id: 'local:#LOCAL-t22222', key: 'LOCAL-t22222', title: DRAFT.title, provider: 'github' };
    const page = await drawn(await open({ 'taskCreate.open': { state: 'ok', writes: [write], placed: [] } }));
    assert.match(page, /Created as #74[\s\S]*could not write that here[\s\S]*Open #74 on GitHub/);
    assert.doesNotMatch(page, /Nobody knows|id="(look|resume|let-go)-w-1"/);
  });
  test('when a step is not known the page offers to look, and not to go on; what is refused is said over the outcome', async () => {
    const one = await after1(HALF_KNOWN);
    const page = await drawn(one);
    assert.match(page, /Created in part[\s\S]*Look first[\s\S]*id="look-w-1"/);
    assert.doesNotMatch(page, /id="resume-w-1"/);
    const other = { ...UNKNOWN.result, writeId: 'w-9', id: 'local:#LOCAL-t99999', key: 'LOCAL-t99999', title: 'Another' };
    const late = await open({ 'taskCreate.open': { state: 'ok', writes: [other], placed: [] }, 'taskCreate.look': HALF_KNOWN, 'taskCreate.prepare': ready(), 'taskCreate.send': PARTLY, 'taskCreate.resume': { state: 'no', reason: 'not-allowed', detail: 'one-is-unknown', writeId: 'w-9' } });
    typed(late.session);
    await late.session.previewCreate();
    await late.session.sendCreate();
    await late.session.resumeCreate('w-1');
    assert.match(await drawn(late), /id="create-note"[\s\S]*Nobody knows yet how an earlier write[\s\S]*id="look-first"[\s\S]*id="outcome"/);
    assert.equal(late.session.getState().focus.id, 'create-note');
    await late.session.lookForCreate('w-9');
    assert.deepEqual([late.view().items.map(({ title }) => title), late.said()], [[DRAFT.title, 'Another'], 'taskCreate.looked.unknown'], 'the first is not lost, and a step is still not known');
  });
  test('a write of another project says so, with the folder to open, and stays said after a look that cannot tell', async () => {
    const HELD = { state: 'no', reason: 'not-allowed', detail: 'one-is-unknown', writeId: 'w-9' };
    for (const [language, words] of [['en', /another project[^<]*\/work\/\uFFFDother/], ['it', /altro progetto[^<]*\/work\/\uFFFDother/]]) {
      const one = await open({ 'taskCreate.prepare': { ...HELD, elsewhere: '/work/\u202Eother' }, 'taskCreate.look': UNKNOWN }, language);
      typed(one.session);
      await one.session.previewCreate();
      assert.match(await drawn(one), words);
      await one.session.lookForCreate('w-9');
      const page = await drawn(one);
      assert.match(page, words);
      assert.doesNotMatch(page, /id="let-go/);
    }
    const mine = await open({ 'taskCreate.prepare': HELD });
    typed(mine.session);
    await mine.session.previewCreate();
    assert.doesNotMatch(await drawn(mine), /another project/);
  });
  test('one that is there already has its number and no button that sends', async () => {
    for (const [notKept, words] of [[undefined, /#74 is on GitHub already[\s\S]*Open #74/], [{ key: '74' }, /#74 is on GitHub already[\s\S]*could not write that here/]]) {
      const one = await open({ 'taskCreate.task': { task: MINE, papers: null }, 'taskCreate.prepare': { ...ALREADY, ...(notKept ? { placed: null, notKept } : {}) } }, 'en', (s) => s.beginSending(MINE.id));
      await one.session.previewCreate();
      const page = await drawn(one);
      assert.match(page, words);
      assert.doesNotMatch(page, /id="(create|preview|preview-missing)"|not on GitHub/);
    }
  });
  test('a task that one platform has already is told with its name and its number, also when the person chose the other one', async () => {
    const pressed = async (ways, prepared) => {
      const one = await open({ ...only(...ways), 'taskCreate.task': { task: MINE, papers: null }, 'taskCreate.prepare': prepared }, 'en', (s) => s.beginSending(MINE.id));
      if (one.view().choice.where === 'jira') one.session.chooseCreate({ kind: '10001' });
      await one.session.previewCreate();
      return drawn(one);
    };
    const onGithub = await pressed([JIRA, WAYS], ALREADY);
    assert.match(onGithub, /Task #74 is on GitHub already[\s\S]*Open #74 on GitHub/);
    const onJira = await pressed([WAYS, JIRA], { ...ALREADY, already: 'PRE-71', provider: 'jira', placed: { id: 'jira:example.atlassian.net/PRE#PRE-71', key: 'PRE-71' } });
    assert.match(onJira, /Task PRE-71 is on Jira already[\s\S]*Open PRE-71 on Jira/);
    assert.doesNotMatch(onJira, /#PRE/);
  });
  test('one that Jira made and that is to check says Jira, and never the sign of a number of GitHub', async () => {
    const write = { writeId: 'w-1', outcome: 'unknown', account: 'maria', at: AT, by: 'press', id: MINE.id, key: MINE.key, title: DRAFT.title, provider: 'jira', calls: [call('create', DRAFT.title, 'unknown', { made: 'PRE-71', readBack: 'Another', reason: 'changed', detail: 'read-back-differs' })] };
    const page = await drawn(await open({ ...only(JIRA), 'taskCreate.open': { state: 'ok', writes: [write, { ...write, writeId: 'w-2', outcome: 'done', calls: [call('create', DRAFT.title, 'done', { made: 'PRE-72' })] }], placed: [] } }));
    assert.match(page, /Created as PRE-71[\s\S]*It is on Jira[\s\S]*On Jira now: Another[\s\S]*Open PRE-71 on Jira[\s\S]*Look again on Jira[\s\S]*Created as PRE-72[\s\S]*It is on Jira, but/);
    assert.doesNotMatch(page, /#PRE/);
  });
  test('beside each one that looks the same there is the button, and what the person said is never called proven', async () => {
    assert.match(await drawn(await after1({ ...UNKNOWN, result: { ...UNKNOWN.result, historyNotRead: true } })), /Open #81 on GitHub[\s\S]*id="this-81"[\s\S]*Some lines about what was written before cannot be read/);
    const said = { ...DONE, answer: 'said', result: { ...DONE.result, outcome: 'done', calls: [{ ...call('issue', DRAFT.title, 'done', { made: '81' }), saidBy: 'person' }] }, placed: { id: 'github:example/orders#81', key: '81' } };
    const one = await open({ 'taskCreate.prepare': ready(), 'taskCreate.send': UNKNOWN, 'taskCreate.itIsThis': said });
    typed(one.session);
    await one.session.previewCreate();
    await one.session.sendCreate();
    await one.session.itIsThisOne('w-1', '81');
    assert.deepEqual([one.given('taskCreate.itIsThis'), one.said()], [[{ project: PROJECT, writeId: 'w-1', number: '81' }], 'taskCreate.this.said']);
    const page = await drawn(one);
    assert.match(page, /You said that it is task #81\. The app could not prove it/);
    assert.doesNotMatch(page, /Read again on GitHub/);
  });
  test('one of this computer that is sent shows its words, and papers that do not follow it', async () => {
    assert.match(await drawn(await open({ 'taskCreate.task': { task: MINE, papers: 'docs/tasks/LOCAL-t7kq4m' } }, 'en', (s) => s.beginSending(MINE.id))), /Send to the group: LOCAL-t7kq4m[\s\S]*It can be searched[\s\S]*There is no copy[\s\S]*docs\/tasks\/LOCAL-t7kq4m/);
    assert.match(await drawn(await open({}, 'en', (s) => s.beginSending('local:#LOCAL-tzzzzz'))), /no longer here/);
  });
  test('a task is divided by hand: each condition has a menu, and one without conditions asks for them', async () => {
    const split = (task) => open({ 'taskCreate.task': { task, papers: null } }, 'en', (s) => s.beginSplit(task.id));
    assert.match(await drawn(await split(MINE)), /Part 1[\s\S]*Part 2[\s\S]*Without conditions this part cannot be created[\s\S]*place-1[\s\S]*2 of 2[\s\S]*id="keep-parts"[\s\S]*Not known/);
    const empty = await split(THERE);
    assert.match(await drawn(empty), /one to a line[\s\S]*at least two conditions/);
    empty.session.typeConditions('A\nB');
    assert.match(await drawn(empty), /place-1[\s\S]*id="preview"/);
    assert.match(await drawn(await split(localTask('LOCAL-t22222', DRAFT))), /nothing to divide[\s\S]*The day shows it/);
  });
  test('those of before are over the form, and one that is found has its number', async () => {
    const write = { ...PARTLY.result, id: DONE.placed.id, key: '74', title: DRAFT.title, provider: 'github' };
    assert.match(await drawn(await open({ 'taskCreate.open': { state: 'ok', writes: [write], placed: [{ id: 'x', key: '75' }] } })), /#75[\s\S]*not over[\s\S]*74 · Mark who did not come[\s\S]*id="new-title"/);
    assert.match(await drawn(await open({ 'taskCreate.open': { state: 'not-read', writes: [], placed: [] } })), /cannot be read[\s\S]*id="let-go-list"/);
  });
});
