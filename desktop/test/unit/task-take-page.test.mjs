/** What the window does on the panel of "I work on this" (screen E-09), and the panel drawn. Every answer is invented. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { PRODUCT } from '../../src/core/identity.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { EVERY_PART, ON } from '../../src/parts/index.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { bundleScreens } from '../native/bundle.mjs';

const VIEW = ANSWERS['taskTake.read'];
const ID = 'github:example/orders#1';
const STEP = { step: 'to-do', at: 'to-do', waitsFor: 'me', action: 'taskTake', missing: [], why: ANSWERS['task.read'].step.why, lapsed: null, notValid: 0 };
const TASK = { id: ID, key: '1', source: { provider: 'github', place: 'example/orders', url: null }, fields: { title: { read: 'Invented' }, text: { read: '' }, state: { read: 'Todo' }, assignees: { read: [] } }, comments: [], unread: [], readAt: '2026-01-01T00:00:00Z' };

async function open(answers = {}, language = 'en') {
  const asked = [];
  const replies = { 'app.state': { settings: defaultPreferences(language), person: '', version: '0.0.0', project: null }, 'project.choose': { name: 'orders', path: '/work/orders' }, ...ANSWERS, 'task.read': { task: TASK, step: STEP, unread: [] }, ...answers };
  const ask = async (command, input) => {
    asked.push([command, input]);
    const data = replies[command];
    return data?.error ? { ok: false, error: data.error } : { ok: true, data: command === 'settings.change' ? input : data };
  };
  const session = createSession({ ask, parts: EVERY_PART });
  await session.start();
  await session.chooseProject();
  await session.openTask(ID);
  await session.show('task');
  const sent = (command) => asked.filter(([name]) => name === command).map(([, input]) => input);
  return { session, ask, sent, view: () => session.getState().taskTake };
}

describe('the window of "I work on this"', { skip: !ON.tasks }, () => {
  test('reads, keeps the reason that was written, sends it and reads again', async () => {
    const { session, sent, view } = await open({ 'taskTake.take': { outcome: 'done', done: ['assignee', 'state'] } });
    await session.readTake(ID);
    session.writeWhy('urgent');
    await session.take();
    assert.deepEqual(sent('taskTake.take'), [{ project: '/work/orders', id: ID, why: 'urgent' }]);
    assert.equal(sent('taskTake.read').length, 2);
    assert.equal(session.getState().status.key, 'taskTake.said.done');
    assert.equal(view().why, 'urgent');
  });
  test('what was written without asking is told, each time', async () => {
    const { session } = await open({ 'taskTake.take': { outcome: 'done', done: ['assignee', 'state'], alone: ['assignee', 'state'] } });
    await session.readTake(ID);
    await session.take();
    assert.equal(session.getState().status.key, 'taskTake.said.alone');
    const half = await open({ 'taskTake.take': { outcome: 'refused', done: ['assignee'], alone: ['assignee'], failed: 'state', reason: 'no-right', detail: null } });
    await half.session.readTake(ID);
    await half.session.take();
    const { status } = half.session.getState();
    assert.deepEqual([status.key, status.beside?.key], ['taskTake.said.half', 'taskTake.said.sent.assignee'], 'it never says that the task is theirs');
  });
  test('what a rule sent is said beside the outcome, whatever the outcome', async () => {
    for (const [answer, key, beside] of [
      [{ outcome: 'unknown', done: [], alone: ['assignee'], left: ['assignee', 'state'], writeId: 'w' }, 'taskTake.said.unknown', 'taskTake.said.sent.assignee'],
      [{ outcome: 'refused', done: [], alone: ['state'], left: ['state'], reason: 'no-right', detail: null }, 'taskTake.said.refused', 'taskTake.said.sent.state'],
      [{ outcome: 'unknown', done: ['assignee'], alone: ['assignee', 'state'], left: ['state'], writeId: 'w' }, 'taskTake.said.half', 'taskTake.said.sent.both'],
      [{ outcome: 'not-kept', done: ['assignee'], alone: ['assignee'], left: ['state'] }, 'error.take-not-kept', 'taskTake.said.sent.assignee'],
    ]) {
      const { session, view } = await open({ 'taskTake.take': answer });
      await session.readTake(ID);
      await session.take();
      const { status } = session.getState();
      assert.deepEqual([status.key, status.beside?.key], [key, beside], answer.outcome);
      assert.deepEqual(view().answer, answer);
      for (const language of ['en', 'it']) assert.ok(TEXTS[language][beside], `${beside} in ${language}`);
    }
  });
  test('a rule let the state go and somebody else has the task: both are said, and not that it is theirs', async () => {
    const { session } = await open({ 'taskTake.take': { outcome: 'done', done: ['state'], alone: ['state'], holders: ['bob'] } });
    await session.readTake(ID);
    await session.take();
    const { status } = session.getState();
    assert.deepEqual([status.key, status.values, status.beside?.key], ['taskTake.said.holder', { who: 'bob' }, 'taskTake.said.by-rule']);
    for (const language of ['en', 'it']) assert.ok(TEXTS[language]['taskTake.said.by-rule'], language);
  });
  test('who has it changed while the state was written: that is told, and not that the task is theirs', async () => {
    for (const [holders, key, values] of [[['bob', 'eve'], 'taskTake.said.holder', { who: 'bob, eve' }], [[], 'taskTake.said.nobody', undefined], [null, 'taskTake.said.holder-unread', undefined]]) {
      const { session } = await open({ 'taskTake.take': { outcome: 'done', done: ['assignee', 'state'], holders } });
      await session.readTake(ID);
      await session.take();
      const { status } = session.getState();
      assert.deepEqual([status.key, status.values, status.beside], [key, values, undefined]);
      for (const language of ['en', 'it']) assert.ok(TEXTS[language][key], `${key} in ${language}`);
    }
  });
  test('a half done take stays said after the new reading', async () => {
    const half = { outcome: 'refused', done: ['assignee'], failed: 'state', reason: 'no-right', detail: null };
    const { session, view } = await open({ 'taskTake.take': half });
    await session.readTake(ID);
    await session.take();
    assert.deepEqual([view().answer, view().view], [half, VIEW]);
  });
});

describe('the panel drawn', { skip: !ON.tasks }, () => {
  let bundled;
  before(async () => { bundled = await bundleScreens(); });
  after(() => bundled?.remove());
  const cases = [
    ['ready', VIEW, 'taskTake.yes.see'],
    ['taken', { state: 'taken', holders: ['9'] }, 'taskTake.taken'],
    ['local', { ...VIEW, state: 'local', rows: [] }, 'taskTake.local.say'],
    ['over the limit', { ...VIEW, open: [{ key: '2', title: 'Other' }], limit: 1, over: true }, 'taskTake.over'],
    ['unread', { state: 'unread', reason: 'no-network' }, 'taskTake.holder-unread'],
    ['refused', { state: 'refused', reason: 'no-right', detail: 'project-scope', writeId: null }, 'taskTake.refused'],
    ['a step that is not offered', { state: 'not-offered', holders: [] }, 'taskTake.match'],
    ['a step that wants something more', { state: 'needs-fields', holders: [] }, 'taskTake.needs-fields'],
    ['a key that is refused', { state: 'unread', reason: 'not-signed-in', detail: 'key-refused' }, 'taskTake.holder-unread'],
    ['a state that changed', { ...VIEW, moved: { from: 'To Do', to: 'Reopened', isState: true } }, 'taskTake.yes.see'],
    ['no state matched', { state: 'no-map', holders: [] }, 'taskTake.match'],
  ];
  const pressed = [
    ['a no to the second question', { outcome: 'cancelled', done: ['assignee'], left: ['state'] }, 'taskTake.said.half', ['Half done. Written: Who has it. Not written: State.']],
    ['a refusal of the second call', { outcome: 'refused', done: ['assignee'], left: ['state'], reason: 'no-right', detail: null }, 'taskTake.said.half', ['Half done. Written: Who has it. Not written: State.', 'This account may not do it.']],
    ['no answer to the second call', { outcome: 'unknown', done: ['assignee'], left: ['state'], writeId: 'w' }, 'taskTake.said.half', ['Half done. Written: Who has it. Not known whether written: State.', 'Look again']],
    ['a first write that was not kept here', { outcome: 'not-kept', done: ['assignee'], alone: ['assignee'], left: ['state'] }, 'error.take-not-kept', ['Half done. Written: Who has it. Not written: State.']],
    ['a last write that was not kept here', { outcome: 'not-kept', done: ['assignee', 'state'], alone: ['assignee', 'state'], left: [] }, 'error.take-not-kept', []],
    ['no answer to the first call', { outcome: 'unknown', done: [], left: ['assignee', 'state'], writeId: 'w' }, 'taskTake.said.unknown', ['The app does not know whether it was written.', 'Look again']],
    ['a no to the first question', { outcome: 'cancelled', done: [], left: ['assignee', 'state'] }, 'taskTake.said.cancelled', []],
  ];
  for (const [name, answer, status, sentences] of pressed) {
    test(`after ${name}, the page says it`, async () => {
      const host = await open({ 'taskTake.take': answer });
      await host.session.readTake(ID);
      await host.session.take();
      assert.equal(host.session.getState().status.key, status);
      const drawn = bundled.drawing.draw(host.session, host.ask);
      for (const sentence of sentences) assert.ok(drawn.includes(sentence), sentence);
      if (answer.done.length === 0 || answer.left.length === 0) assert.ok(!drawn.includes('Half done'));
      if (answer.outcome === 'not-kept') assert.ok(!drawn.includes('id="take-failed"'), 'the platform refused nothing');
    });
  }
  test('a program that is missing, a key without a name and a key that is refused are three sentences', async () => {
    const said = [];
    for (const [reason, detail] of [['program-missing', 'plugin-missing'], ['not-signed-in', 'no-key-name'], ['not-signed-in', 'key-refused']]) {
      const host = await open({ 'taskTake.read': { state: 'unread', reason, detail } });
      await host.session.readTake(ID);
      const sentence = TEXTS.en[`task.write.detail.${detail}`].replace('{product}', PRODUCT.name);
      assert.ok(bundled.drawing.draw(host.session, host.ask).includes(sentence.replaceAll('\'', '&#x27;')), detail);
      said.push(sentence);
    }
    assert.equal(new Set(said).size, 3);
  });
  test('a card that moved is said with both states', async () => {
    const host = await open({ 'taskTake.read': { ...VIEW, moved: { from: 'Todo', to: 'Review' } } });
    await host.session.readTake(ID);
    assert.ok(bundled.drawing.draw(host.session, host.ask).includes('The card was moved since the tasks were read: it was in Todo, and now it is in Review.'));
  });
  for (const language of ['en', 'it']) {
    for (const [name, data, key] of cases) {
      test(`${name}, in ${language}`, async () => {
        const host = await open({ 'taskTake.read': data }, language);
        await host.session.readTake(ID);
        const words = EVERY_PART.find((part) => part.id === 'taskTake').words[language];
        assert.ok(bundled.drawing.draw(host.session, host.ask).includes(words[key].replaceAll('"', '&quot;').replaceAll('\'', '&#x27;')));
      });
    }
  }
});
