/** The page of the tasks (slice T1): what a person reads and presses there, whether or not the switches are on. The tasks are invented. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import configPart from '../../src/parts/config/part.mjs';
import projectPart from '../../src/parts/project/part.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import taskStatesPart from '../../src/parts/taskStates/part.mjs';
import tasksPart from '../../src/parts/tasks/part.mjs';
import allowed from '../allowed/tasks.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const PROJECT = { name: 'orders', path: '/work/orders' };
const READ = allowed.answers['tasks.read'];
const NOTHING = { rows: [], broken: [], whole: true };
let directory;
let ui;

before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'tasks-page-'));
  const input = path.join(directory, 'entry.jsx');
  await writeFile(input, `export { default as TasksScreen } from ${JSON.stringify(at('../../src/parts/tasks/screen.jsx'))};
export { lookFor } from ${JSON.stringify(at('../../src/ui/theme.mjs'))};
export { mount } from ${JSON.stringify(at('../native/mounted.mjs'))};`);
  // The kit has the frame of the page too, which is not drawn here: it needs these to be there, and calls none of them.
  const mounted = path.join(directory, 'mounted.mjs');
  await writeFile(mounted, `export * from ${JSON.stringify(at('../native/mounted.mjs'))};
export const [useEffect, useRef, useWindowDimensions] = ['useEffect', 'useRef', 'useWindowDimensions'].map((name) => () => { throw new Error(name); });`);
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias: { 'react/jsx-runtime': mounted, react: mounted, 'react-native': mounted }, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ui = await import(pathToFileURL(path.join(directory, 'out.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

/** Strict: a key that is not there, or a place that nobody filled, is an error. */
const speak = (language) => (key, values = {}) => {
  const texts = { ...TEXTS[language], ...taskPart.words[language], ...tasksPart.words[language] };
  if (!Object.hasOwn(texts, key)) throw new Error(`no text: ${key}`);
  const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  if (/\{\w+\}/.test(said) && !/^\{app\}$/.test(texts[key])) throw new Error(`${key} was not given ${/\{\w+\}/.exec(said)[0]}`);
  return said;
};
const otherPage = (id) => definePart({ id, place: 'page', from: 'tasks', screen: async () => ({}) });

/** The page with a real session. `answers` can be changed while it is open. */
async function page({ answers = {}, language = 'en', more = [], project = PROJECT, state = {} } = {}) {
  const replies = { 'app.state': { settings: defaultPreferences(language), person: 'maria', version: '1', project }, 'tasks.read': READ, 'tasks.former': null, 'tasks.create': { key: 'LOCAL-t33333' }, 'task.read': { task: null }, ...answers };
  const asked = [];
  const ask = async (command, input) => { asked.push([command, input]); const reply = await replies[command]; return reply?.error ? { ok: false, error: reply.error } : { ok: true, data: reply }; };
  const news = {};
  const parts = [tasksPart, taskPart, ...more];
  const session = createSession({ ask, listen: (name, hear) => { news[name] = [...(news[name] ?? []), hear]; }, parts: [definePart({ id: 'app', commands: ['app.state'] }), ...parts] });
  await session.start();
  const look = ui.lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion: false } });
  const platform = { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', monospace: 'monospace', focus() {} };
  const value = { ...look, platform, t: speak(language), session, parts, get state() { return { example: false, ...session.getState(), ...state }; } };
  const screen = ui.mount(ui.TasksScreen, {}, value);
  const byId = (id) => screen.find((node) => node.props?.id === id)[0];
  const ids = screen.find((node) => node.props?.id).map((node) => node.props.id);
  assert.equal(new Set(ids).size, ids.length, `an id that is there twice: ${ids}`);
  const words = () => screen.find((node) => node.text !== undefined).map(({ text }) => text).join('\n');
  const button = (text) => screen.find((node) => node.type === 'Pressable' && node.children.some((child) => child.children?.some((one) => one.text === text)))[0];
  return { session, screen, asked, replies, news, byId, words, button, type: (id, text) => byId(id).props.onChangeText(text) };
}
const primaries = ({ screen }) => ['open-first', 'import-tasks', 'create-task', 'save-task', 'to-tasks', 'read-tasks'].filter((id) => screen.find((node) => node.props?.id === id && JSON.stringify(node.props.style?.({})).includes(JSON.stringify(primaryLook()))).length > 0);
const primaryLook = () => ui.lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion: false } }).styles.primary;

test('what waits for me is on top with the one main button, and it opens the task', async () => {
  const one = await page();
  assert.match(one.words(), /^[\s\S]*It is your turn\nThe next step\n70 · Export the bookings of a month\nAnalysis to read\. The analysis is ready\. Somebody has to read it and answer\.\nOpen 70/);
  assert.deepEqual(primaries(one), ['open-first']);
  assert.equal(one.byId('open-first').props['aria-label'], 'Open 70: Export the bookings of a month');
  assert.match(one.words(), /Your work, in the hands of others\n47 · Task 47/);
  assert.match(one.words(), /nobody knows whose turn it is: 1/);
  assert.equal(tasksPart.count(one.session.getState()), 2, 'what is not known is not counted as mine');
  await one.byId('open-first').props.onPress();
  assert.deepEqual([one.session.getState().task.id, one.session.getState().view], ['github:example/orders#70', 'task']);
});

test('a task that is only here carries its mark in words, and the sentence that the group does not see it, in the list and in the columns', async () => {
  for (const [language, mark, unseen] of [['en', 'Only on this computer', 'The group does not see it.'], ['it', 'Solo su questo computer', 'Il gruppo non la vede.']]) {
    const { screen, session } = await page({ language });
    const rows = () => screen.find((node) => node.props?.role === 'row').map((row) => JSON.stringify(row));
    assert.equal(rows().filter((row) => row.includes(mark)).length, 1);
    const [mine] = rows().filter((row) => row.includes(mark));
    assert.ok(mine.includes('LOCAL-t7kq4m') && mine.includes(unseen));
    session.lookAtTasks('columns');
    const marks = screen.find((node) => node.props?.data?.mark === 'local');
    assert.equal(marks.length, 2, 'where it waits for the person, and in its column');
    assert.ok(marks.every((one) => JSON.stringify(one).includes(mark)));
  }
});

test('a state that nobody explained is shown as it is written, never as to do, and leads to its page only when there is one', async () => {
  const { words, byId, session, screen } = await page();
  assert.match(words(), /Not recognised: Boh/);
  assert.match(words(), /52 · title not read/);
  assert.match(words(), /state that the app does not know: 1/);
  assert.equal(byId('choose-states'), undefined);
  session.lookAtTasks('columns');
  const columns = screen.find((node) => node.props?.data?.column);
  assert.equal(columns.length, 13, 'twelve steps, empty ones too, and those not recognised');
  assert.match(JSON.stringify(columns.find(({ props }) => props.data.column === 'to-do')), /To do \(1\)/);
  assert.match(JSON.stringify(columns.find(({ props }) => props.data.column === 'merged')), /Merged \(0\)[\s\S]*None/);
  // The real part: an invented one would hide that the real one is not a page reached from here.
  const there = await page({ more: [taskStatesPart], answers: { 'taskStates.read': { state: 'no-platform' } } });
  await there.byId('choose-states').props.onPress();
  assert.equal(there.session.getState().view, 'taskStates');
});

test('a damaged record and one from a newer app are named, and the others are all there', async () => {
  const { words, session, replies } = await page();
  assert.match(words(), /Not readable: LOCAL-t22222\./);
  assert.match(words(), /newer version of this app: 99\./);
  assert.match(words(), /Tasks: 5\./);
  replies['tasks.read'] = { ...NOTHING, broken: Array.from({ length: 12 }, (_, i) => ({ key: `K-${i}`, newer: false })) };
  await session.readTasks();
  assert.match(words(), /K-9 and 2 more/);
  assert.doesNotMatch(words(), /No tasks yet/, 'a project whose tasks cannot be read is not an empty one');
  replies['tasks.read'] = { ...NOTHING, whole: false };
  await session.readTasks();
  assert.match(words(), /some may be missing/);
});

test('the filter says how many it hides, and one press takes it away and gives the keyboard back', async () => {
  const { type, words, byId, session } = await page();
  assert.equal(byId('clear-filter'), undefined);
  type('tasks-text', 'bookings');
  assert.match(words(), /Tasks: 1\. The filter hides 4\./);
  byId('tasks-from').props.onChange('local');
  assert.match(words(), /Tasks: 0\. The filter hides 5\.[\s\S]*No task matches/);
  byId('clear-filter').props.onPress();
  assert.match(words(), /Tasks: 5\./);
  assert.equal(session.getState().focus.id, 'tasks-text');
  assert.deepEqual(byId('tasks-from').props.options.map(({ text }) => text), ['From everywhere', 'GitHub', 'Jira', 'Only on this computer']);
  assert.deepEqual(byId('tasks-who').props.options.map(({ text }) => text), ['Anyone', 'You', 'Marta Riva', 'Nobody']);
});

test('5,000 tasks are drawn a part at a time, and the page says how many are in sight', async () => {
  const rows = Array.from({ length: 5000 }, (_, i) => ({ ...READ.rows[4], id: `github:example/orders#${i}`, key: String(i) }));
  const { screen, words, session, byId } = await page({ answers: { 'tasks.read': { ...NOTHING, rows } } });
  const drawn = () => screen.find((node) => node.props?.role === 'row').length - 1;
  assert.equal(drawn(), 50);
  assert.match(words(), /Tasks: 5000\.[\s\S]*Shown: 50 of 5000\./);
  screen.find((node) => node.props?.['aria-label'] === 'Show more: All')[0].props.onPress();
  assert.equal(drawn(), 100);
  assert.equal(session.getState().focus.id, 'tasks-row-50', 'the keyboard goes to the first of those that were not there');
  assert.ok(byId('tasks-row-50'));
  session.lookAtTasks('columns');
  assert.match(words(), /Done \(5000\)[\s\S]*Shown: 10 of 5000\./);
  const more = () => screen.find((node) => node.props?.['aria-label'] === 'Show more: Done')[0];
  more().props.onPress();
  assert.equal(session.getState().focus.id, 'column-done-10');
  assert.ok(byId('column-done-10'));
});

test('coming back from a task lands on it, where it was opened from; when it is not there any more, on the title', async () => {
  const one = await page();
  const focus = () => one.session.getState().focus.id;
  const back = async (press) => { await press(); assert.equal(one.session.getState().view, 'task'); await one.session.show('tasks'); return focus(); };
  const asBefore = async () => { one.replies['tasks.read'] = READ; await one.session.readTasks(); };
  const inList = (i) => () => one.byId(`tasks-row-${i}`).props.onPress();
  assert.equal(await back(inList(3)), 'tasks-row-3');
  assert.equal(await back(() => one.byId('open-first').props.onPress()), 'open-first');
  assert.equal(await back(() => one.byId('open-others-0').props.onPress()), 'open-others-0');
  // It went up in the list, or away from the ones that wait, while it was open.
  assert.equal(await back(async () => { await inList(3)(); one.replies['tasks.read'] = { ...READ, rows: READ.rows.slice(2) }; }), 'tasks-row-1');
  await asBefore();
  assert.equal(await back(async () => { await one.byId('open-first').props.onPress(); one.replies['tasks.read'] = { ...READ, rows: READ.rows.map((row, i) => (i === 0 ? { ...row, waitsFor: 'nobody' } : row)) }; }), 'tasks-row-0');
  await asBefore();
  assert.equal(await back(async () => { await inList(4)(); one.replies['tasks.read'] = { ...READ, rows: READ.rows.slice(0, 4) }; }), 'title', 'it is gone');
  await asBefore();
  one.session.lookAtTasks('columns');
  assert.equal(await back(() => one.byId('column-done-0').props.onPress()), 'column-done-0');
  await one.byId('column-done-0').props.onPress();
  one.session.filterTasks({ text: 'bookings' });
  await one.session.show('tasks');
  assert.equal(focus(), 'title', 'the filter hides it');
  assert.equal(await back(() => one.session.openTask(READ.rows[0].id).then(() => one.session.show('task'))), 'column-analysis-ready-0', 'one that another page opened');
});

test('only who comes from the page of the task lands on it, and who has gone on meanwhile is left there', async () => {
  const one = await page({ more: [taskStatesPart], answers: { 'taskStates.read': { state: 'no-platform' } } });
  const focus = () => one.session.getState().focus.id;
  await one.byId('tasks-row-3').props.onPress();
  await one.session.show('taskStates');
  await one.session.show('tasks');
  assert.equal(focus(), 'title');
  await one.byId('tasks-row-3').props.onPress();
  let answer;
  one.replies['tasks.read'] = new Promise((resolve) => { answer = resolve; });
  const coming = one.session.show('tasks');
  assert.equal(focus(), 'tasks-row-3', 'at once, on the list of before');
  one.session.moveTo('tasks-text');
  answer({ ...READ, rows: READ.rows.slice(2) });
  await coming;
  assert.equal(focus(), 'tasks-text');
  one.replies['tasks.read'] = READ;
  await one.session.show('tasks');
  await one.byId('tasks-row-3').props.onPress();
  await one.session.show('tasks');
  one.byId('create-task').props.onPress();
  await one.session.show('task');
  await one.session.show('tasks');
  assert.equal(focus(), 'title', 'the form is in the place of the list');
});

test('a task far down a long list is drawn again for who comes back to it', async () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({ ...READ.rows[4], id: `github:example/orders#${i}`, key: String(i) }));
  const one = await page({ answers: { 'tasks.read': { ...NOTHING, rows } } });
  await one.session.openTask(rows[120].id);
  await one.session.show('task');
  await one.session.show('tasks');
  assert.equal(one.session.getState().focus.id, 'tasks-row-120');
  assert.ok(one.byId('tasks-row-120'));
  assert.equal(one.byId('tasks-row-121'), undefined);
  one.screen.find((node) => node.props?.['aria-label'] === 'Show more: All')[0].props.onPress();
  assert.equal(one.session.getState().focus.id, 'tasks-row-121');
  assert.ok(one.byId('tasks-row-121'));
});

test('no tasks, a first reading, one that fails and a list of before each say what they are', async () => {
  const empty = await page({ answers: { 'tasks.read': NOTHING } });
  assert.match(empty.words(), /No tasks yet\nWrite the first one\. It stays on this computer\.\nCreate a task/);
  assert.deepEqual(primaries(empty), ['create-task']);
  const both = await page({ answers: { 'tasks.read': NOTHING }, more: [otherPage('taskImport')] });
  assert.match(both.words(), /from Jira or GitHub[\s\S]*Import\nCreate a task/);
  assert.deepEqual(primaries(both), ['import-tasks']);
  await both.byId('import-tasks').props.onPress();
  assert.equal(both.session.getState().view, 'taskImport');
  const failing = await page({ answers: { 'tasks.read': { error: 'unexpected' } } });
  assert.match(failing.words(), /The tasks were not read\nSomething went wrong/);
  failing.replies['tasks.read'] = READ;
  await failing.byId('read-tasks').props.onPress();
  assert.match(failing.words(), /Tasks: 5\./);
  failing.replies['tasks.read'] = { error: 'unexpected' };
  await failing.session.readTasks();
  assert.match(failing.words(), /not read again\. What you see is the list of [\s\S]*Tasks: 5\./, 'what was read stays');
  let answer;
  const slow = page({ answers: { 'tasks.read': new Promise((resolve) => { answer = resolve; }) } });
  setImmediate(() => answer(READ));
  const { news, session, screen } = await slow;
  const going = session.readTasks();
  assert.equal(session.getState().tasks.state, 'reading');
  assert.ok(screen.find((node) => node.props?.role === 'row').length > 1, 'and it is there while it is read again');
  await going;
  assert.ok(news.tasks && news.task, 'the list hears of a change of the tasks and of one of them');
  assert.match((await page({ project: null })).words(), /Open a project/i);
  assert.ok((await page({ state: { example: true } })).byId('close-example'));
});

test('before a task is created here the page says that nobody else sees it, and what is missing keeps it from being created', async () => {
  const one = await page();
  one.byId('create-task').props.onPress();
  assert.deepEqual(tasksPart.heading(one.session.getState()).title, ['tasks.new.title']);
  assert.match(one.words(), /Where it is born\n[^\n]*\n?Only on this computer[\s\S]*The group does not see it\.\nNobody else can read it, take it or approve it\. If you lose this computer, you lose the task\.[\s\S]*Nothing leaves this computer\.\nCreate only here/);
  assert.deepEqual(primaries(one), ['save-task']);
  await one.byId('save-task').props.onPress();
  assert.match(one.words(), /Write a title, for example[\s\S]*Write at least one condition/);
  assert.equal(one.session.getState().focus.id, 'new-title');
  assert.equal(one.session.getState().status.key, 'tasks.new.wrong');
  one.type('new-title', 'Ask\u200B the shops');
  assert.doesNotMatch(one.words(), /Write a title, for example/, 'the reason goes away when it is put right');
  await one.byId('save-task').props.onPress();
  assert.match(one.words(), /cannot be seen/);
  assert.deepEqual(one.asked.filter(([command]) => command === 'tasks.create'), []);
});

test('what was typed stays after a failure and on another page, and only what was created is gone from the form', async () => {
  const one = await page({ answers: { 'tasks.create': { error: 'task-not-written' } } });
  const draft = { title: 'Ask the shops', text: '', first: 'Every shop has answered', second: '' };
  one.byId('create-task').props.onPress();
  one.type('new-title', draft.title);
  one.type('new-first', draft.first);
  await one.byId('save-task').props.onPress();
  assert.deepEqual([one.byId('new-title').props.value, one.byId('new-first').props.value], [draft.title, draft.first]);
  assert.equal(one.session.getState().status.key, 'error.task-not-written');
  await one.session.show('task');
  await one.session.show('tasks');
  assert.equal(one.byId('new-title').props.value, draft.title);
  one.byId('leave-form').props.onPress();
  assert.match(one.words(), /Tasks: 5\./);
  one.byId('create-task').props.onPress();
  assert.equal(one.byId('new-title').props.value, draft.title);
  one.replies['tasks.create'] = { key: 'LOCAL-t33333' };
  await one.byId('save-task').props.onPress();
  assert.deepEqual(one.asked.findLast(([command]) => command === 'tasks.create')[1], { project: PROJECT.path, draft });
  assert.match(one.words(), /Created: LOCAL-t33333\.[\s\S]*Ask the shops[\s\S]*You[\s\S]*Only on this computer[\s\S]*The group does not see it\./);
  assert.deepEqual(primaries(one), ['to-tasks']);
  one.byId('to-tasks').props.onPress();
  one.byId('create-task').props.onPress();
  assert.equal(one.byId('new-title').props.value, '');
});

test('what was typed and not created is not saved, wherever the person is, until it is created or taken away', async () => {
  const one = await page();
  const unsaved = () => one.session.isUnsaved();
  one.byId('create-task').props.onPress();
  one.type('new-title', '  ');
  assert.equal(unsaved(), false, 'an empty form asks nothing');
  one.type('new-title', 'Ask the shops');
  assert.equal(unsaved(), true);
  one.byId('leave-form').props.onPress();
  await one.session.show('task');
  assert.equal(unsaved(), true);
  await one.session.show('tasks');
  one.byId('create-task').props.onPress();
  one.type('new-title', '');
  assert.equal(unsaved(), false);
  one.type('new-title', 'Ask the shops');
  one.type('new-first', 'Every shop has answered');
  await one.byId('save-task').props.onPress();
  assert.equal(unsaved(), false);
});

test('another project is opened over a task that was typed only when the person asks twice, and typing asks again', async () => {
  const one = await page({ more: [projectPart, configPart], answers: { 'project.choose': { name: 'other', path: '/work/other' } } });
  const now = () => one.session.getState();
  one.byId('create-task').props.onPress();
  one.type('new-title', 'Ask the shops');
  await one.session.chooseProject();
  assert.deepEqual([now().status.key, now().project.path], ['config.lose', PROJECT.path]);
  one.type('new-title', 'Ask all the shops');
  await one.session.chooseProject();
  assert.deepEqual([now().status.key, now().project.path, now().newTask.draft.title], ['config.lose', PROJECT.path, 'Ask all the shops']);
  await one.session.chooseProject();
  assert.deepEqual([now().project.path, now().newTask, one.session.isUnsaved()], ['/work/other', null, false]);
});

test('why it is needed has three lines, where Enter starts another one; the other fields have one', async () => {
  const one = await page();
  one.byId('create-task').props.onPress();
  const shape = (name) => { const { multiline, submitBehavior, style } = one.byId(`new-${name}`).props; return [Boolean(multiline), submitBehavior, style.filter(Boolean).at(-1).minHeight]; };
  const [, , low] = shape('title');
  assert.deepEqual(shape('text').slice(0, 2), [true, 'newline']);
  assert.ok(shape('text')[2] >= 3 * 20, `room for three lines: ${shape('text')[2]}`);
  for (const name of ['title', 'first', 'second']) assert.deepEqual(shape(name), [false, 'submit', low], name);
});

test('a task just created is told once: the page shows the list when the person comes back', async () => {
  const one = await page();
  one.byId('create-task').props.onPress();
  one.type('new-title', 'Ask the shops');
  one.type('new-first', 'Every shop has answered');
  await one.byId('save-task').props.onPress();
  await one.session.show('task');
  await one.session.show('tasks');
  assert.equal(one.session.getState().newTask, null);
  assert.match(one.words(), /Tasks: 5\./);
});

test('who has a task is called by name in the list and in the filter, and by the account where no name is known', async () => {
  const [first] = READ.rows;
  const rows = [{ ...first, id: 'a', key: '1', mine: false, others: ['1001'], names: { 1001: 'Marta Riva' } }, { ...first, id: 'b', key: '2', mine: false, others: ['1002'], names: {} }, { ...first, id: 'c', key: '3', mine: false, others: ['1003'], names: { 1003: 'Tu' } }];
  const { words, screen, session } = await page({ language: 'it', answers: { 'tasks.read': { ...NOTHING, rows } } });
  assert.match(words(), /Marta Riva/);
  assert.match(words(), /Account 1002 \(nome non noto\)/);
  assert.match(words(), /Tu \(account 1003\)/, 'nobody is taken for the person by a name');
  assert.doesNotMatch(words(), /1001/);
  assert.match(JSON.stringify(screen.find((node) => JSON.stringify(node.props ?? {}).includes('person 1001'))), /"value":"person 1001","(?:text|label)":"Marta Riva"/);
  session.filterTasks({ who: 'person 1001' });
  assert.match(words(), /Attività: 1\. Il filtro ne nasconde 2\./);
});

test('what comes from outside is shown without what cannot be seen', async () => {
  const [first] = READ.rows;
  const { words } = await page({ answers: { 'tasks.read': { ...NOTHING, rows: [{ ...first, title: 'Export\u202Elive', others: ['x\u200Bz'] }, { ...READ.rows[3], native: 'Boh\u0007', why: ['task.why.unmapped', { state: 'Boh\u0007' }] }], broken: [{ key: 'A\u202EB', newer: false }] } } });
  assert.doesNotMatch(words(), /[\u202E\u200B\u0007]/);
});

test('a folder that is gone and may be this project is asked about above the list, and only the question of the system answers', async () => {
  const former = { folder: '/work/orders\u202e-before', sign: 'disk', count: 3, local: 2, own: 1, both: 1 };
  for (const [language, title, sign, own] of [['en', 'Is it the same project as before?', /For the disk it is this same folder/, /already has tasks of its own: 1/], ['it', 'È lo stesso progetto di prima?', /Per il disco è proprio questa cartella/, /ha già attività sue: 1/]]) {
    const { words } = await page({ language, answers: { 'tasks.former': former } });
    assert.ok(words().startsWith(title), language);
    for (const said of [sign, own, /In both folders: 1|In tutte e due le cartelle: 1/, /3[\s\S]*2/]) assert.match(words(), said);
    assert.doesNotMatch(words(), /\u202e/, 'a name that turns the text around is shown as it is written');
  }
  const one = await page({ answers: { 'tasks.former': former, 'tasks.read': NOTHING, 'tasks.bring': { outcome: 'cancelled' }, 'tasks.refuse': { outcome: 'refused' } } });
  assert.ok(one.byId('bring-tasks') && one.byId('create-task'), 'also when there is no task here yet');
  assert.equal(tasksPart.count(one.session.getState()), 1, 'Home and the menu say that something waits');
  await one.byId('bring-tasks').props.onPress();
  assert.deepEqual(one.asked.filter(([name]) => name === 'tasks.bring'), [['tasks.bring', { project: PROJECT.path, from: former.folder }]]);
  assert.equal(one.session.getState().status.key, 'tasks.former.later');
  assert.ok(one.byId('bring-tasks'), 'a no to the dialog is no answer');
  one.replies['tasks.bring'] = { outcome: 'brought', count: 2, stays: ['72'] };
  Object.assign(one.replies, { 'tasks.former': null, 'tasks.read': READ });
  await one.byId('bring-tasks').props.onPress();
  const now = one.session.getState();
  assert.deepEqual([now.status.key, now.status.values, now.focus.id, now.former, now.tasks.rows.length], ['tasks.former.brought.stays', { count: 2, left: 1, keys: '72' }, 'title', null, READ.rows.length]);
  assert.equal(one.byId('bring-tasks'), undefined);
  const no = await page({ answers: { 'tasks.former': { ...former, sign: 'name', own: 0 }, 'tasks.refuse': { outcome: 'refused' } } });
  assert.match(no.words(), /does not make it certain/);
  no.replies['tasks.former'] = null;
  await no.byId('refuse-former').props.onPress();
  assert.deepEqual([no.session.getState().status.key, no.byId('refuse-former')], ['tasks.former.refused', undefined]);
});

test('when the question about the folder cannot be read the page is the one of always', async () => {
  const one = await page({ answers: { 'tasks.former': { error: 'unexpected' } } });
  assert.equal(one.byId('bring-tasks'), undefined);
  assert.ok(one.byId('open-first'));
});
