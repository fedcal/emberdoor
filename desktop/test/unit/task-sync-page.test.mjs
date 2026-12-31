/** Screen E-10 (slice W4) as a person goes through it: the page, the actions and the computer's side together, with no network. */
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
import { CALL_OUTCOMES, REASONS, WRITE_OUTCOMES } from '../../src/core/tasks/platform.mjs';
import { written } from '../../src/core/tasks/merge-fields.mjs';
import { MORES, WHATS } from '../../src/core/tasks/write-dialog.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import { commands } from '../../src/parts/taskSync/computer.mjs';
import taskSync from '../../src/parts/taskSync/part.mjs';
import words from '../../src/parts/taskSync/words.mjs';
import { textsOutsideText } from '../native/bundle.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { JIRA_TASK, ME, withPages } from '../tasks/jira-pages.mjs';
import { opened, PROJECT, START } from '../tasks/sync-app.mjs';
import { TASK } from '../tasks/writes-app.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const from = (file) => JSON.stringify(at(file));
const ENTRY = `
import { drawTask } from ${from('../native/task.jsx')};
import TaskSync from ${from('../../src/parts/taskSync/screen.jsx')};
const platform = { semantics: () => ({}), focus() {}, useLess: () => ({ contrast: false, transparency: false, motion: false }), Radio: () => null, Select: () => null, Icon: () => null, Light: () => null, glass: () => null, enter() {}, monospace: 'monospace', useWindowState: () => ({ zoom: 100, zooms: [100], fullScreen: false }), changeWindow() {} };
export const draw = (given) => drawTask({ platform, screens: { taskSync: TaskSync }, ...given });
`;
let directory;
let draw;
before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'task-sync-'));
  const input = path.join(directory, 'entry.jsx');
  await writeFile(input, ENTRY);
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias: { 'react-native': at('../native/react-native.mjs') }, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ({ draw } = await import(pathToFileURL(path.join(directory, 'out.mjs')).href));
});
after(() => rm(directory, { recursive: true, force: true }));

const TODO = { step: 'to-do', at: 'to-do', waitsFor: 'me', action: 'taskSync', missing: [], why: ['task.why.planned', {}], lapsed: null, notValid: 0 };

/** The page over one app. `look()` draws it as it is now, and is strict about every text and every id. */
async function page(app, { language = 'en', id = TASK } = {}) {
  const parts = [taskPart, taskSync];
  const answers = {
    'app.state': () => ({ settings: defaultPreferences(language), person: 'maria', version: '1', project: { name: 'orders', path: PROJECT } }),
    'task.read': async () => ({ task: await app.store.read(id), step: TODO, unread: [] }),
    ...app.run,
  };
  const ask = async (command, input) => { try { return { ok: true, data: await answers[command](input) }; } catch (error) { return { ok: false, error: error.code ?? 'unexpected' }; } };
  const session = createSession({ ask, parts: [definePart({ id: 'app', commands: ['app.state'] }), ...parts] });
  await session.start();
  await session.openTask(id);
  function look() {
    const markup = draw({ session, parts });
    assert.deepEqual(textsOutsideText(markup), []);
    const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids.filter((one, i) => ids.indexOf(one) !== i), [], 'no id is there twice');
    return markup.slice(markup.indexOf('id="panel-taskSync"'));
  }
  return { session, look, state: () => session.getState().taskSync[id] };
}

const both = async (given) => {
  const app = await opened(given);
  await app.here('title', 'B');
  app.there('title', 'C');
  return app;
};

test('both texts are side by side with the one before, nothing is chosen, and what is missing is said', async () => {
  for (const language of ['en', 'it']) {
    const app = await both();
    const { session, look } = await page(app, { language });
    assert.match(look(), /id="sync-loading-title"/);
    await session.loadSync();
    await session.readSync();
    const markup = look();
    assert.match(markup, /id="sync-title-base"[^>]*>A<[\s\S]*id="sync-title-mine"[^>]*>B<[\s\S]*id="sync-title-theirs"[^>]*>C</);
    assert.match(markup, /id="sync-missing"[^>]*>[^<]*1/);
    await session.saveSync();
    assert.deepEqual([session.getState().focus.id, session.getState().status.key, app.net.reads], ['sync-title', 'taskSync.missing', 1], 'nobody is asked for what is not complete');
  }
});

test('a choice is saved, shown whole as it would be written, and sent only after another press and a yes', async () => {
  const app = await both({ steps: [{ what: 'title', after: 'B' }], values: { title: 'C' } });
  const { session, look, state } = await page(app);
  await session.readSync();
  session.pickSync('title', 'mine');
  assert.ok(taskSync.unsaved(session.getState()), 'closing the window asks first');
  await session.saveSync();
  assert.ok(!taskSync.unsaved(session.getState()));
  assert.deepEqual([state().prepared.state, session.getState().focus.id, app.writer.sent, app.said.dialogs], ['ready', 'sync-review', [], []]);
  const review = look();
  assert.doesNotMatch(review, /undefined/);
  assert.match(review, /id="sync-review"[\s\S]*example\/orders[\s\S]*Title[\s\S]*>C<[\s\S]*>B<[\s\S]*id="sync-send"/);
  await session.sendSync();
  assert.deepEqual([app.writer.sent.length, app.said.dialogs.length, state().result.outcome, state().view.toSend], [1, 1, 'done', []]);
  assert.match(look(), /id="sync-result"[\s\S]*Written/);
  assert.doesNotMatch(look(), /id="sync-(?:waiting|send)"/);
});

test('two long texts that differ only far down are both shown from there, and the page says so', async () => {
  const same = 'All of this is the same. '.repeat(60);
  const app = await opened({ tasks: [taskFrom({ ...START, text: `${same}Before.` })] });
  await app.here('text', `${same}In red.`);
  app.there('text', `${same}In blue.`);
  const { session, look } = await page(app);
  await session.readSync();
  const shown = (side) => new RegExp(`id="sync-text-${side}"[^>]*>([^<]*)<`).exec(look())[1];
  assert.deepEqual(['base', 'mine', 'theirs'].map((side) => [shown(side).startsWith('…'), shown(side).slice(-8)]), [[true, ' Before.'], [true, ' In red.'], [true, 'In blue.']]);
  assert.match(look(), /id="sync-text-from"[^>]*>[^<]*beginning is the same/);
  assert.match(look(), /id="sync-text-mine-more"/);
  session.pickSync('text', 'mine');
  await session.saveSync();
  session.leaveSync();
  const waiting = look();
  assert.match(waiting, /id="sync-waiting-text"[^>]*>…[^<]*In red\.</);
  assert.match(waiting, /id="sync-waiting-text-there"[^>]*>…[^<]*In blue\.</);
  assert.match(waiting, /id="sync-waiting-text-from"/);
  const changed = await opened({ tasks: [taskFrom({ ...START, text: `${same}Before.` })] });
  changed.there('text', `${same}In blue.`);
  const third = await page(changed);
  await third.session.readSync();
  assert.match(third.look(), /id="sync-changed-text-from"[\s\S]*id="sync-changed-text-before"[^>]*>…[^<]*Before\.<[\s\S]*id="sync-changed-text-after"[^>]*>…[^<]*In blue\.</);
  const short = await both();
  const other = await page(short);
  await other.session.readSync();
  assert.doesNotMatch(other.look(), /id="sync-title-from"/, 'nothing is said where the difference is in sight');
});

test('it changed again while the person was choosing: the choice stays, nothing is saved, and the new text is looked at first', async () => {
  const app = await both();
  const { session, look, state } = await page(app);
  await session.readSync();
  session.pickSync('title', 'own');
  session.typeSync('title', 'My own');
  app.there('title', 'D');
  await session.saveSync();
  assert.deepEqual([await app.field('title'), state().picks.title.own, session.getState().status.key], [{ read: 'D', base: 'A', mine: 'B' }, 'My own', 'taskSync.kept.changed']);
  const markup = look();
  assert.match(markup, /id="sync-moved"[\s\S]*id="sync-see"[\s\S]*>D</);
  assert.doesNotMatch(markup, /id="sync-save"/);
  session.seeSync();
  assert.match(look(), /id="sync-save"/);
  await session.saveSync();
  assert.equal((await app.field('title')).mine, 'My own');
});

test('a look that failed empties no choice: the text is there when the conflict can be shown again', async () => {
  const app = await both();
  const { session, look, state } = await page(app);
  await session.readSync();
  session.pickSync('title', 'own');
  session.typeSync('title', 'My own');
  const works = app.memory.store.read;
  app.memory.store.read = async () => { throw new Error('EIO'); };
  await session.loadSync();
  app.memory.store.read = works;
  assert.deepEqual([state().view.state, state().picks.title.own, taskSync.unsaved(session.getState())], ['failed', 'My own', true]);
  await session.loadSync();
  assert.deepEqual([state().picks.title.own, /id="sync-title-own"/.test(look()), state().left], ['My own', true, {}]);
});

test('a conflict that ends by itself leaves the text that was typed on the page, until the person puts it away', async () => {
  for (const [language, words] of [['en', /What you typed for “Title” was not used/], ['it', /Quello che hai scritto per «Titolo» non è stato usato/]]) {
    const app = await both();
    const { session, look, state } = await page(app, { language });
    await session.readSync();
    session.pickSync('title', 'own');
    session.typeSync('title', 'My own');
    app.there('title', 'A');
    await session.saveSync();
    assert.deepEqual([state().view.conflicts, state().picks, state().left, session.getState().status.key], [[], {}, { title: 'My own' }, 'taskSync.kept.changed']);
    assert.match(look(), words);
    assert.match(look(), /id="sync-left-title"[\s\S]*>My own<[\s\S]*id="sync-left-title-away"/);
    assert.ok(taskSync.unsaved(session.getState()), 'closing the window asks first');
    await session.loadSync();
    assert.equal(state().left.title, 'My own', 'another look keeps it');
    session.putAwaySync('title');
    assert.deepEqual([state().left, taskSync.unsaved(session.getState()), session.getState().focus.id], [{}, false, 'panel-taskSync']);
    assert.doesNotMatch(look(), /sync-left/);
  }
});

test('a choice without a text of one\'s own leaves nothing behind, and neither does one that was saved', async () => {
  const app = await both();
  const { session, state } = await page(app);
  await session.readSync();
  session.pickSync('title', 'mine');
  app.there('title', 'A');
  await session.readSync();
  assert.deepEqual([state().picks, state().left], [{}, {}]);
  app.there('title', 'C');
  await session.readSync();
  session.pickSync('title', 'own');
  session.typeSync('title', 'My own');
  await session.saveSync();
  assert.deepEqual([(await app.field('title')).mine, state().left], ['My own', {}]);
});

test('what arrived and could not be written here is said, beside that it was written there', async () => {
  const app = await opened();
  await app.here('title', 'B');
  const { session, look, state } = await page(app);
  await session.loadSync();
  await session.prepareSync();
  const { write } = app.memory.store;
  app.memory.store.write = async (collection, ...rest) => { if (collection.startsWith('tasks-')) throw new Error('ENOSPC'); return write(collection, ...rest); };
  await session.sendSync();
  assert.deepEqual([state().result.outcome, state().result.isNoted], ['done', false]);
  assert.match(look(), /id="sync-result"[\s\S]*is on GitHub, but it is not noted here/);
});

test('a text of one\'s own that the platform would not take is said at its field, and stays there', async () => {
  const app = await both();
  const { session, look } = await page(app);
  await session.readSync();
  session.pickSync('title', 'own');
  session.typeSync('title', 'x'.repeat(257));
  await session.saveSync();
  assert.match(look(), /id="sync-title-own-error"[^>]*>[^<]*256/);
  session.typeSync('title', '   ');
  assert.match(look(), /id="sync-missing"/, 'spaces are no text');
});

test('without a network it says since when, how old the copy is and what waits; back again it says that nothing was sent', async () => {
  for (const language of ['en', 'it']) {
    const app = await opened();
    await app.here('title', 'B');
    app.net.on = false;
    const { session, look } = await page(app, { language });
    await session.readSync();
    const markup = look();
    assert.match(markup, /id="sync-offline-title"[\s\S]*2026[\s\S]*2026[\s\S]*id="sync-read"[\s\S]*id="sync-can"[\s\S]*id="sync-wait"[\s\S]*id="sync-waiting"/);
    assert.ok(markup.includes(words[language]['taskSync.offline.trying']));
    app.net.on = true;
    await app.minute();
    await session.loadSync();
    assert.match(look(), /id="sync-back"[\s\S]*id="sync-waiting-title"/);
    assert.deepEqual(app.writer.asked, []);
  }
});

test('a choice made without a network stays, with why it was not saved', async () => {
  const app = await both();
  const { session, look, state } = await page(app);
  await session.readSync();
  session.pickSync('title', 'theirs');
  app.net.on = false;
  await session.saveSync();
  assert.equal(state().picks.title.keep, 'theirs');
  assert.match(look(), /id="sync-not-saved"[\s\S]*No answer came from the platform/);
});

test('a task that is no longer found is never said to be deleted, and an answer that failed gives its reason', async () => {
  const app = await opened();
  const id = 'github:example/orders#99';
  await app.store.save([taskFrom({ ...START, sourceId: '99' })]);
  const { session, look } = await page(app, { id });
  await session.readSync();
  const gone = /id="sync-gone-title"[\s\S]*did not show it\. It may have been moved or removed[\s\S]*id="sync-read"/;
  assert.match(look(), gone);
  // The app is opened again: the record says it, and nobody has asked the platform yet.
  const later = await page({ ...app, run: { 'taskSync.state': (request) => app.restarted()('state', request) } }, { id });
  await later.session.loadSync();
  assert.equal(later.state().view.last, null);
  assert.match(later.look(), gone);
  assert.doesNotMatch(later.look(), /id="sync-(?:same|copy)"/);
  for (const language of ['en', 'it']) assert.ok(REASONS.every((reason) => taskPart.words[language][`task.write.reason.${reason}`]));
});

test('a change of a task of Jira is shown whole, with the account and the platform, before it goes', withPages({}, async (it) => {
  const { value } = await it.jira.read(JIRA_TASK);
  await it.store.save([written(written(value, 'title', 'B'), 'assignees', [ME])]);
  const { session, look } = await page({ store: it.store, run: commands(it.given, { platforms: { jira: it.jira }, now: it.site.now }) }, { id: JIRA_TASK });
  await session.loadSync();
  assert.match(look(), /The app cannot write this on Jira yet\. It stays here\./);
  await session.prepareSync();
  const review = look();
  assert.match(review, /On Jira, example\.atlassian\.net\/PRE, with the account Mia/);
  assert.doesNotMatch(review, /undefined|GitHub/);
  await session.sendSync();
  assert.deepEqual([it.said.dialogs.length, it.site.writes(), it.site.jira.assignee], [1, 1, ME]);
}));

test('two people with one name are told apart by their accounts, and hidden characters have their number', async () => {
  const task = { ...taskFrom({ ...START, assignees: ['1', '2'], title: 'A\u202Eb' }), names: { 1: 'Alex', 2: 'Alex' } };
  const app = await opened({ tasks: [task] });
  await app.here('assignees', ['1']);
  await app.here('title', 'c\u200Bd');
  const { session, look } = await page(app);
  await session.loadSync();
  const markup = look();
  assert.match(markup, /Alex \(1\)[\s\S]*Alex \(1\)[\s\S]*Alex \(2\)/);
  assert.match(markup, /c\[U\+200B\]d[\s\S]*A\[U\+202E\]b/);
});

test('a write that nobody knows the end of holds the others, with a way to look and one to stop waiting', async () => {
  const app = await opened({ goes: { title: 'arrives' } });
  await app.here('title', 'B');
  const { session, look, state } = await page(app);
  await session.loadSync();
  await session.prepareSync();
  await session.sendSync();
  const [{ writeId }] = state().view.writes;
  const markup = look();
  assert.match(markup, new RegExp(`id="sync-look-${writeId}"[\\s\\S]*id="sync-let-go-${writeId}"`));
  assert.doesNotMatch(markup, /id="sync-prepare"/, 'nothing else is offered meanwhile');
  app.there('title', 'B');
  await session.lookSync(writeId);
  assert.deepEqual([state().result.outcome, state().view.writes, app.writer.sent.length], ['done', [], 1]);
});

test('while the list of the open writes cannot be read the page says so and offers no sending', async () => {
  const app = await opened();
  await app.here('title', 'B');
  await app.memory.plant('task-writes', undefined, '{');
  const { session, look, state } = await page(app);
  await session.loadSync();
  assert.equal(state().view.writes, null);
  assert.match(look(), /id="sync-open"[\s\S]*cannot be read[\s\S]*id="sync-waiting"/);
  assert.doesNotMatch(look(), /id="sync-prepare"/);
});

test('a change can be thrown away, and one that the app cannot write on the platform is said to stay here', async () => {
  const app = await opened({ tasks: [taskFrom({ ...START, priority: 'High' })] });
  await app.here('priority', 'Low');
  const { session, look, state } = await page(app);
  await session.loadSync();
  assert.match(look(), /cannot write this on GitHub yet/);
  assert.doesNotMatch(look(), /id="sync-prepare"/);
  await session.dropSync('priority', state().view.toSend[0].seen);
  assert.deepEqual([state().view.toSend, session.getState().status.key], [[], 'taskSync.drop.dropped']);
});

test('every state, field, call and answer has its words in both languages', () => {
  const letGo = ['let-go', 'cancelled', 'too-early', 'still-running', 'not-there'];
  const keys = [
    ...['title', 'text', 'state', 'priority', 'milestone', 'kind', 'assignees', 'labels', 'conditions'].flatMap((name) => [`taskSync.field.${name}`, `confirm.taskSync.field.${name}`]), ...[...WHATS, ...MORES].map((name) => `taskSync.call.${name}`),
    ...CALL_OUTCOMES.map((name) => `taskSync.outcome.${name}`), ...WRITE_OUTCOMES.map((name) => `taskSync.sent.${name}`), ...letGo.map((name) => `taskSync.let-go.${name}`),
    ...['changed', 'missing', 'wrong', 'not-read'].map((name) => `taskSync.kept.${name}`), ...['dropped', 'cancelled', 'changed'].map((name) => `taskSync.drop.${name}`), ...taskSync.commands.map((name) => `log.${name}`),
  ];
  for (const language of ['en', 'it']) assert.deepEqual(keys.filter((key) => !Object.hasOwn(words[language], key)), [], language);
  assert.deepEqual(Object.keys(words.en), Object.keys(words.it));
});
