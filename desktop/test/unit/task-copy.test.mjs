/** The copy of the tasks, deleted from Settings: what is lost is said by name before, and nothing else is lost. The tasks are invented. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { createAskToConfirm } from '../../src/main/confirm.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { commands } from '../../src/parts/taskCopy/computer.mjs';
import taskCopy from '../../src/parts/taskCopy/part.mjs';
import { localTask } from '../../src/parts/tasks/new-task.mjs';
import settingsPart from '../../src/parts/settings/part.mjs';
import tasksPart from '../../src/parts/tasks/part.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import allowed from '../allowed/tasks.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { textsOutsideText } from '../native/bundle.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const PROJECT = '/work/orders';
const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const from = (name) => JSON.stringify(at(name));
let directory;
let ui;
before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'task-copy-'));
  const input = path.join(directory, 'entry.jsx');
  await writeFile(input, `import { renderToStaticMarkup } from 'react-dom/server';
import settings from ${from('../../src/parts/settings/screen.jsx')};
import taskCopy from ${from('../../src/parts/taskCopy/screen.jsx')};
import { InterfaceContext } from ${from('../../src/ui/platform.mjs')};
import { lookFor } from ${from('../../src/ui/theme.mjs')};
const none = () => null;
const less = { contrast: false, transparency: false, motion: false };
const platform = { semantics: () => ({}), focus() {}, useLess: () => less, Radio: none, Select: none, Icon: none, Light: none, glass: none, enter() {}, monospace: 'monospace', useWindowState: () => ({ zoom: 100, zooms: [100], fullScreen: false }), changeWindow() {} };
const Settings = settings;
export const draw = (given) => renderToStaticMarkup(<InterfaceContext.Provider value={{ ...lookFor({ dark: false, width: 1280, settings: given.state.settings, less }), platform, screens: { taskCopy }, ...given }}><Settings /></InterfaceContext.Provider>);`);
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias: { 'react-native': at('../native/react-native.mjs') }, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ui = await import(pathToFileURL(path.join(directory, 'out.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));
const local = (key, title = `Task ${key}`) => localTask(key, { title, text: '', first: 'It is done', second: '' });
const changed = (task) => ({ ...task, fields: { ...task.fields, title: { read: 'Before', base: 'Before', mine: 'Mine' } } });
const LETTERS = '23456789bcdfghjkmnpqrstvwxz';
const keyAt = (i) => `LOCAL-t2222${LETTERS[i]}`;

/** `answer` is what the person says, and may do something first. `writes` are those on a platform that are not over. */
function opened({ answer = () => true, writes = [], language = 'en', example = false } = {}) {
  let open = PROJECT;
  const memory = createMemoryStore();
  const project = {
    folder: () => open, need: () => open, describe: () => ({ name: 'orders', path: open }),
    seen(request) { if (request?.project !== open) throw new CommandError('other-project'); return open; },
    changing: (act) => async (...given) => { if (example) throw new CommandError('example-open'); return act(...given); },
  };
  const store = createStore({ dataStore: memory.store, project, digest: createDigest() });
  const history = createHistory({ dataStore: memory.store });
  const dialogs = [];
  const told = [];
  const translate = () => (key, values = {}) => (({ ...TEXTS[language], ...taskCopy.words[language] })[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  const dialog = { showMessageBox: async (_, shown) => { dialogs.push(shown); return { response: await answer({ store, at: (next) => { open = next; } }) ? 1 : 0 }; } };
  const askToConfirm = createAskToConfirm({ dialog, window: () => null, translate });
  const list = () => (writes === null ? { state: 'not-read' } : { state: 'ok', writes: writes.map((task) => ({ task })) });
  const { 'taskCopy.forget': forget } = commands({ project, askToConfirm, tell: (name) => told.push(name), tasks: { store, history, writes: { open: async () => list() } } });
  return { memory, store, history, dialogs, told, at: (next) => { open = next; }, forget: () => forget({ project: open }) };
}

test('the question names those that are only here and what was not sent, and says that they cannot be recovered', async () => {
  for (const [language, sure, platform, unsent, button] of [
    ['en', /Only on this computer, and nobody can recover them: 2\n· Ask the shops \(LOCAL-t22222\)\n· Print the list \(LOCAL-t22223\)/, /On GitHub and Jira nothing changes/, /Changes that were not sent, and are lost: 1\n· Mine \(71\)/, 'Delete the copy'],
    ['it', /Solo su questo computer, e nessuno può recuperarle: 2\n· Ask the shops \(LOCAL-t22222\)\n· Print the list \(LOCAL-t22223\)/, /Su GitHub e Jira non cambia nulla/, /Modifiche non inviate, che si perdono: 1\n· Mine \(71\)/, 'Cancella la copia'],
  ]) {
    const one = opened({ language, answer: () => false });
    await one.store.save([local('LOCAL-t22222', 'Ask the shops'), taskFrom({ sourceId: '70', title: 'Export' }), changed(taskFrom({ sourceId: '71' })), local('LOCAL-t22223', 'Print the list')]);
    assert.deepEqual(await one.forget(), { outcome: 'cancelled' });
    const [{ detail, buttons, defaultId, cancelId }] = one.dialogs;
    for (const said of [sure, platform, unsent, /orders/]) assert.match(detail, said);
    assert.doesNotMatch(detail, /Export/);
    assert.deepEqual([buttons[1], defaultId, cancelId], [button, 0, 0]);
    assert.equal((await one.store.entries()).tasks.length, 4, 'a no deletes nothing');
    assert.deepEqual(one.told, []);
  }
});

test('a yes deletes the copy with its history, and tells the pages', async () => {
  const one = opened();
  await one.store.save([local('LOCAL-t22222'), taskFrom({ sourceId: '70' })]);
  await one.history.add('local:#LOCAL-t22222', { what: 'note' });
  assert.deepEqual(await one.forget(), { outcome: 'deleted', kept: 0 });
  assert.deepEqual(await one.store.entries(), { tasks: [], whole: true });
  assert.equal((await one.history.read('local:#LOCAL-t22222')).state, 'absent');
  assert.deepEqual(one.told, ['tasks', 'task']);
  assert.deepEqual(await one.forget(), { outcome: 'nothing' });
  assert.equal(one.dialogs.length, 1, 'nothing is asked about an empty copy');
});

test('what the app needs so that nothing is sent twice stays, and so does the history that another folder shares', async () => {
  const [sent, shared, own] = ['70', '71', '72'].map((sourceId) => taskFrom({ sourceId }));
  const one = opened({ writes: [sent.id] });
  one.at('/work/orders-two');
  await one.store.save([shared]);
  one.at(PROJECT);
  await one.store.save([sent, shared, own]);
  for (const { id } of [sent, shared, own]) await one.history.add(id, { what: 'note' });
  assert.deepEqual(await one.forget(), { outcome: 'deleted', kept: 1 });
  assert.match(one.dialogs[0].detail, /sent whose outcome is not known: 1/);
  assert.deepEqual(await Promise.all([sent, shared, own].map(async ({ id }) => (await one.history.read(id)).state)), ['found', 'found', 'absent']);
  one.at('/work/orders-two');
  assert.equal((await one.store.entries()).tasks.length, 1);
  // A list of the writes that cannot be read says nothing about any of them.
  const blind = opened({ writes: null });
  await blind.store.save([own]);
  await blind.history.add(own.id, { what: 'note' });
  assert.deepEqual(await blind.forget(), { outcome: 'deleted', kept: 1 });
  assert.equal((await blind.history.read(own.id)).state, 'found');
});

test('one that cannot be read is named too, and a list that was damaged says what stays', async () => {
  const one = opened({ answer: () => false });
  const places = [];
  const stop = one.memory.store.subscribe((change) => places.push(change));
  await one.store.save([local('LOCAL-t22222'), local('LOCAL-t22223')]);
  stop();
  await one.memory.plant(places.find(({ id }) => id === 'local:#LOCAL-t22222').collection, 'local:#LOCAL-t22222', '{');
  await one.forget();
  assert.match(one.dialogs[0].detail, /cannot be read, so nobody knows what is lost with them: LOCAL-t22222\n?/);
  assert.match(one.dialogs[0].detail, /recover them: 1\n· Task LOCAL-t22223/);
  await one.memory.plant('task-lists', PROJECT, 'not a list');
  await one.forget();
  assert.match(one.dialogs[1].detail, /was damaged once/);
});

test('a question with everything in it is short enough to be asked, and counts what it does not name', async () => {
  const one = opened({ answer: () => false, writes: ['github:example/orders#1'] });
  await one.store.save([
    ...Array.from({ length: 20 }, (_, i) => local(keyAt(i), `${'long '.repeat(50)}${i}`)),
    ...Array.from({ length: 20 }, (_, i) => changed(taskFrom({ sourceId: String(i + 1) }))),
  ]);
  const places = await one.memory.store.read('task-lists', PROJECT);
  await one.memory.plant('task-lists', PROJECT, JSON.stringify({ ...places.content, value: { ...places.content.value, whole: false, tasks: [...places.content.value.tasks, ...Array.from({ length: 12 }, (_, i) => ({ id: `github:example/orders#x${i}`, key: `x${i}` }))] } }));
  await one.forget();
  const { detail } = one.dialogs[0];
  assert.ok(detail.split('\n').length <= 20);
  assert.match(detail, /recover them: 20[\s\S]*and 13 more, by name on the page behind this question[\s\S]*are lost: 20[\s\S]*and 16 more, by name[\s\S]*x9 and 2 more/);
  assert.ok(detail.split('\n').every((line) => line.length < 220));
});

test('what appears while the question is there is never deleted without being named', async () => {
  const late = opened({ answer: async ({ store }) => { await store.save([local('LOCAL-t22223')]); return true; } });
  await late.store.save([local('LOCAL-t22222')]);
  await assert.rejects(late.forget(), /task-copy-changed/);
  assert.equal((await late.store.entries()).tasks.length, 2);
  const read = opened({ answer: async ({ store }) => { await store.save([taskFrom({ sourceId: '70' })]); return true; } });
  await read.store.save([local('LOCAL-t22222')]);
  assert.equal((await read.forget()).outcome, 'deleted', 'an import that goes on loses nothing');
  const other = opened({ answer: ({ at }) => { at('/work/other'); return true; } });
  await other.store.save([local('LOCAL-t22222')]);
  await assert.rejects(other.forget(), /other-project/);
  other.at(PROJECT);
  assert.equal((await other.store.entries()).tasks.length, 1);
  await assert.rejects(opened({ example: true }).forget(), /example-open/);
});

test('when the disk says no, the person hears that the copy is still there', async () => {
  const one = opened();
  await one.store.save([local('LOCAL-t22222')]);
  one.memory.store.remove = async () => { throw new Error('EPERM'); };
  await assert.rejects(one.forget(), (error) => error instanceof CommandError && error.message === 'task-copy-not-deleted');
});

test('the window says how it ended, and the keyboard goes to the heading when the button is gone', async () => {
  let reply = { outcome: 'cancelled' };
  const project = { name: 'orders', path: PROJECT };
  const session = createSession({ ask: async (command) => ({ ok: true, data: command === 'app.state' ? { settings: defaultPreferences('en'), person: '', version: '', project } : reply }), parts: [definePart({ id: 'app', commands: ['app.state'] }), taskCopy] });
  await session.start();
  await session.forgetTaskCopy();
  assert.equal(session.getState().status.key, 'taskCopy.cancelled');
  assert.equal(session.getState().taskCopy, null);
  reply = { outcome: 'deleted', kept: 0 };
  await session.forgetTaskCopy();
  assert.deepEqual([session.getState().status.key, session.getState().focus.id, session.getState().taskCopy], ['taskCopy.deleted', 'task-copy', 'deleted']);
  reply = { outcome: 'deleted', kept: 2 };
  await session.forgetTaskCopy();
  assert.deepEqual([session.getState().status.key, session.getState().status.values], ['taskCopy.deleted.kept', { count: 2 }]);
});

/** The page of the settings, as a person finds it. */
async function settings({ read, parts = [settingsPart, tasksPart, taskCopy], language = 'en', project = { name: 'orders', path: PROJECT } }) {
  const answers = { 'app.state': { settings: defaultPreferences(language), person: '', version: '', project }, 'tasks.read': read };
  const session = createSession({ ask: async (command) => (answers[command]?.error ? { ok: false, error: answers[command].error } : { ok: true, data: answers[command] }), parts: [definePart({ id: 'app', commands: ['app.state'] }), ...parts] });
  await session.start();
  await session.show('settings');
  const texts = Object.assign({}, TEXTS[language], ...parts.map(({ words }) => words[language]));
  const t = (key, values = {}) => {
    assert.ok(Object.hasOwn(texts, key), key);
    const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
    assert.doesNotMatch(said, /\{(?:count|key|keys|title)\}/, key);
    return said;
  };
  const markup = ui.draw({ session, parts, t, state: { example: false, ...session.getState() } });
  assert.deepEqual(textsOutsideText(markup), []);
  return markup.replace(/<[^>]*>/g, '\n').replace(/\n+/g, '\n') + (/id="forget-copy"/.test(markup) ? 'BUTTON' : '');
}

test('the page of the settings names what would be lost, has the button only when there is something, and nothing of it without the tasks', async () => {
  const read = allowed.answers['tasks.read'];
  const full = await settings({ read });
  assert.match(full, /Tasks of this project: 7\.[\s\S]*Only on this computer: 1\.[\s\S]*Ask the shops for their hours in August \(LOCAL-t7kq4m\)[\s\S]*not sent: 1\.[\s\S]*Task 47 \(47\)[\s\S]*LOCAL-t22222, 99\.[\s\S]*Delete the copy from this computer[\s\S]*BUTTON/);
  assert.match(await settings({ read, language: 'it' }), /Copia delle attività[\s\S]*Cancella la copia da questo computer/);
  const many = Array.from({ length: 40 }, (_, i) => ({ ...read.rows[1], id: `local:#${i}`, key: `K${i}` }));
  assert.match(await settings({ read: { ...read, rows: many } }), /\(K0\)[\s\S]*\(K39\)/, 'all of them are on the page');
  assert.match(await settings({ read: { rows: [], broken: [], whole: true } }), /has no tasks in the app\.\n$/);
  assert.match(await settings({ read: { error: 'unexpected' } }), /what would be lost is not known\.[\s\S]*Read again\n$/);
  assert.match(await settings({ read, project: null }), /Open a project to see its copy here\.\n$/);
  assert.doesNotMatch(await settings({ read, parts: [settingsPart] }), /Copy of the tasks/);
});
