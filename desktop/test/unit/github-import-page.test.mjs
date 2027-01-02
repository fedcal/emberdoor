/** What the window does with the import, and its two screens drawn. Every answer is invented. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../../src/core/session.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { EVERY_PART, ON } from '../../src/parts/index.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';

const WAYS = ANSWERS['taskImport.ways'];
const COUNTS = { new: 2, present: 1, drafts: 1, leftOut: 3, outside: 1, unseen: 2, duplicates: 1, received: 11 };
const OUTCOME = { ended: 'done', reason: null, until: null, counts: COUNTS, open: 'github:example/orders#70', canResume: false, source: 'issues', provider: 'github' };
const PART = { ...OUTCOME, ended: 'part', reason: 'too-many-requests', until: '2026-12-25T11:05:00Z', canResume: true };
const FAILED = { ended: 'failed', provider: 'github', reason: 'not-signed-in', until: null, counts: null, open: null, canResume: false };

/** A session with the pages of the app and that of the import, whatever the switches of this run are. */
async function open(answers = {}, language = 'en') {
  const asked = [];
  const replies = { 'app.state': { settings: defaultPreferences(language), person: '', version: '0.0.0', project: null }, 'project.choose': { name: 'orders', path: '/work/orders' }, ...ANSWERS, ...answers };
  const ask = async (command, input) => {
    asked.push([command, input]);
    const reply = replies[command];
    const data = typeof reply === 'function' ? await reply() : reply;
    return data?.error ? { ok: false, error: data.error } : { ok: true, data: command === 'settings.change' ? input : data };
  };
  const session = createSession({ ask, parts: EVERY_PART });
  await session.start();
  await session.chooseProject();
  await session.show('taskImport');
  const sent = (command) => asked.filter(([name]) => name === command).map(([, input]) => input);
  return { session, ask, sent, view: () => session.getState().taskImport };
}

describe('the window', () => {
  test('asks what can be imported from when the page is shown, and chooses the first', async () => {
    const { view, sent } = await open();
    assert.deepEqual(view().choice, { place: 'example/orders', much: 'recent' });
    assert.deepEqual(sent('taskImport.ways'), [{ project: '/work/orders' }]);
  });
  test('asks what there is once, and again only when the person asks', async () => {
    const { session, sent } = await open();
    await session.show('project');
    await session.show('taskImport');
    assert.equal(sent('taskImport.ways').length, 1);
    await session.askImportWays();
    assert.equal(sent('taskImport.ways').length, 2);
  });
  test('sends the choice and nothing else, and keeps what arrived', async () => {
    const { session, sent, view } = await open({ 'taskImport.start': OUTCOME });
    session.chooseImport({ much: 'all' });
    await session.startImport();
    assert.deepEqual(sent('taskImport.start'), [{ project: '/work/orders', place: 'example/orders', much: 'all' }]);
    assert.deepEqual([view().running, view().outcome.counts.received], [false, 11]);
    assert.equal(session.getState().status.key, 'taskImport.ended.done');
    await session.chooseImportAgain();
    assert.equal(view().outcome, null);
  });
  test('the choices asked for again stay, though the computer still has the last outcome', async () => {
    const { session, view } = await open({ 'taskImport.ways': { ...WAYS, last: OUTCOME }, 'taskImport.start': OUTCOME });
    assert.equal(view().outcome.ended, 'done', 'a window that was loaded again shows it');
    await session.chooseImportAgain();
    assert.equal(view().outcome, null);
  });
  test('goes on from where it stopped, and a refusal leaves what was there', async () => {
    const answers = { 'taskImport.start': PART, 'taskImport.resume': { error: 'too-often' }, 'taskImport.stop': {} };
    const { session, sent, view } = await open(answers);
    await session.startImport();
    await session.resumeImport();
    assert.equal(sent('taskImport.resume').length, 1);
    assert.deepEqual([view().running, view().outcome.ended], [false, 'part']);
    await session.stopImport();
    assert.equal(sent('taskImport.stop').length, 1);
  });
});

describe('the screens E-02 and E-04', { skip: !ON.tasks && 'the screens are built only with the switch tasks' }, () => {
  let bundled;
  before(async () => { bundled = await bundleScreens(); });
  after(() => bundled?.remove());

  async function drawn(answers, language, act = () => {}) {
    const opened = await open(answers, language);
    await act(opened.session);
    const page = bundled.drawing.draw(opened.session, opened.ask);
    assert.deepEqual(textsOutsideText(page), []);
    const missing = Object.keys(TEXTS.en).filter((key) => key.startsWith('taskImport.') && page.includes(`>${key}<`));
    assert.deepEqual(missing, []);
    return page;
  }
  const started = (outcome) => [{ 'taskImport.start': outcome }, (session) => session.startImport()];
  const arrived = (outcome, language = 'en') => { const [answers, act] = started(outcome); return drawn(answers, language, act); };

  test('where from, how many without an invented number, who rules each field, and one main button', async () => {
    for (const [language, words] of [['en', /From where[\s\S]*does not say how many[\s\S]*Where the original[\s\S]*only reads/], ['it', /Da dove[\s\S]*non dice quante[\s\S]*originale[\s\S]*legge soltanto/]]) {
      assert.match(await drawn({}, language), words);
    }
    assert.doesNotMatch(await drawn({}, 'en'), /gh auth refresh/);
  });
  test('a missing permission has its command, and each other way of having nothing to choose its words', async () => {
    assert.match(await drawn({ 'taskImport.ways': { ...WAYS, reason: 'no-right' } }), /permission “project”[\s\S]*gh auth refresh --scopes project/);
    for (const [ways, words] of [[{ state: 'no-platform' }, /No platform is connected/], [{ state: 'no-store' }, /cannot keep tasks yet/], [{ state: 'failed', reason: 'program-missing' }, /not on this computer[\s\S]*|not on this computer/]]) {
      assert.match(await drawn({ 'taskImport.ways': ways }), words, ways.state);
    }
  });
  test('while it reads, the page says how many and can be stopped, with no percentage', async () => {
    let finish;
    const reply = new Promise((resolve) => { finish = resolve; });
    let going;
    const page = await drawn({ 'taskImport.start': () => reply }, 'en', (session) => { going = session.startImport(); });
    assert.match(page, /Import going on[\s\S]*Tasks read: 0[\s\S]*id="stop-import"/);
    // The bar of the app moves from side to side here: it is given no amount, and no total is written.
    assert.doesNotMatch(page, /aria-value|Tasks read: \d+ (of|%)|\d+%(?=[^<]*task)/i);
    finish(OUTCOME);
    await going;
  });
  test('a choice that takes nothing says how to widen it', async () => {
    assert.match(await arrived({ ...OUTCOME, open: null, counts: { ...COUNTS, new: 0, present: 0 } }), /No task was taken/);
  });
  test('a list that changed while it was read may be incomplete, and can be gone on with', async () => {
    const page = await arrived({ ...PART, reason: 'unexpected-answer', moved: true, until: null });
    assert.match(page, /The list changed while it was read[\s\S]*may be incomplete[\s\S]*id="resume-import"/);
    assert.doesNotMatch(page, /format of the answer|The import is finished/);
  });
  test('a board is never said to be surely read whole, and issues are not told of cards', async () => {
    for (const [language, words] of [['en', /Cards moved on the board while it was read may be missing: import again\./], ['it', /Le schede spostate nella bacheca durante la lettura possono mancare: importa di nuovo\./]]) {
      assert.match(await arrived({ ...OUTCOME, source: 'project' }, language), words);
      assert.doesNotMatch(await arrived({ ...OUTCOME, source: 'issues' }, language), words);
    }
  });
  test('how many there are is said for issues, with no number where GitHub gave none', async () => {
    const page = await drawn({ 'taskImport.ways': { ...WAYS, many: { recent: 8, all: null } } }, 'en');
    assert.match(page, /last 90 days: about 8[\s\S]*All, the closed ones too</);
    assert.match(page, /Who does this[\s\S]*No AI is used/);
  });
  test('with no platform a task can still be created', async () => {
    assert.match(await drawn({ 'taskImport.ways': { state: 'no-platform' } }, 'en'), /id="connect"[\s\S]*id="create-task"/);
  });
  test('what arrived says when it was read, who read it, and what is missing', async () => {
    const page = await arrived({ ...OUTCOME, at: '2026-12-25T08:00:00Z', source: 'project', damaged: ['3', '5'], noComments: 4, counts: { ...COUNTS, damaged: 2 } });
    for (const words of [/Not updated: 2[\s\S]*#3, #5/, /Comments not read for tasks: 4/, /ask who runs the board/, /Last read on/, /Who does this/]) assert.match(page, words);
    assert.doesNotMatch(await arrived({ ...OUTCOME, source: 'issues' }), /runs the board|Comments not read/);
    assert.match(await arrived({ ...PART, reason: 'not-kept' }), /could not write/);
  });
  test('the numbers that arrived are all there, and add up', async () => {
    const page = await arrived(OUTCOME);
    for (const words of ['Items received: 11', 'New: 2', 'Already here: 1', 'Drafts: 1', 'Left out: 3', 'Outside the choice: 1', 'Not read: 2', 'Received twice: 1']) assert.ok(page.includes(words), words);
    assert.match(page, /id="open-imported"/);
    assert.doesNotMatch(await arrived({ ...OUTCOME, counts: { ...COUNTS, drafts: 0 } }, 'it'), /Bozze/);
  });
  test('a part says why and from when, and offers to go on; nothing read says that nothing changed', async () => {
    assert.match(await arrived(PART), /Only a part was read[\s\S]*takes no more questions[\s\S]*taken up again from[\s\S]*id="resume-import"/);
    assert.match(await arrived(FAILED), /Nothing was read\. The gh program has no account/);
  });
});
