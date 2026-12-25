/** What the window does on screen E-03, and the page drawn. Every answer is invented. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { EVERY_PART, ON } from '../../src/parts/index.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';

const PAGE = ANSWERS['taskStates.read'];
const SHOWN = { outcome: 'shown', id: 1, creates: true, added: 4, removed: 0, lines: [{ kind: 'added', text: '"to-do": "Todo"', line: 2 }], unmatched: [{ state: 'On Hold', tasks: 3 }] };
const LONG = { ...PAGE, options: ['Todo', 'In Progress', 'Done', 'On Hold'], counts: { 'On Hold': 1 }, source: 'file', differs: true };

async function open(answers = {}, language = 'en') {
  const asked = [];
  const replies = { 'app.state': { settings: defaultPreferences(language), person: '', version: '0.0.0', project: null }, 'project.choose': { name: 'orders', path: '/work/orders' }, ...ANSWERS, ...answers };
  const ask = async (command, input) => {
    asked.push([command, input]);
    const data = replies[command];
    return data?.error ? { ok: false, error: data.error } : { ok: true, data: command === 'settings.change' ? input : data };
  };
  const session = createSession({ ask, parts: EVERY_PART });
  await session.start();
  await session.chooseProject();
  await session.show('taskStates');
  const sent = (command) => asked.filter(([name]) => name === command).map(([, input]) => input);
  return { session, ask, sent, view: () => session.getState().taskStates };
}

describe('the window of the states', () => {
  test('reads when the page is shown, and starts from what it was given', async () => {
    const { view, sent } = await open();
    assert.deepEqual(sent('taskStates.read'), [{ project: '/work/orders', place: null }]);
    assert.deepEqual(view().choice, PAGE.choice);
  });
  test('a change is kept, shown as a difference, and written by its number', async () => {
    const { session, sent, view } = await open({ 'taskStates.preview': SHOWN, 'taskStates.save': { outcome: 'written' } });
    session.chooseState('done', '');
    session.chooseMeaning('Todo', 'stopped');
    await session.previewStates();
    assert.deepEqual(sent('taskStates.preview'), [{ project: '/work/orders', map: { 'to-do': 'Todo', 'in-development': 'In Progress', done: '' }, others: { Todo: 'stopped' } }]);
    assert.equal(view().review.outcome, 'shown');
    await session.saveStates();
    assert.deepEqual(sent('taskStates.save'), [{ project: '/work/orders', id: 1 }]);
    assert.equal(session.getState().status.key, 'taskStates.said.written');
    assert.equal(view().review, null);
    // Read again: the next change is checked against the file as it is now, and is not told as somebody else's.
    assert.equal(sent('taskStates.read').length, 2);
  });
  test('going back to the choices keeps them; reading again takes the file anew', async () => {
    const { session, sent, view } = await open({ 'taskStates.preview': SHOWN });
    session.chooseState('done', 'Todo');
    await session.previewStates();
    session.leaveStates();
    assert.deepEqual([view().review, view().choice.map.done], [null, 'Todo']);
    await session.readStates();
    assert.equal(sent('taskStates.read').length, 2);
    assert.equal(view().choice.map.done, 'Done');
  });
});

describe('the screen E-03', { skip: !ON.tasks && 'the screens are built only with the switch tasks' }, () => {
  let bundled;
  before(async () => { bundled = await bundleScreens(); });
  after(() => bundled?.remove());

  async function drawn(answers, language = 'en', then = () => {}) {
    const { session, ask } = await open(answers, language);
    await then(session);
    const tree = bundled.drawing.draw(session, ask);
    assert.deepEqual(textsOutsideText(tree), [], 'a text outside a piece that writes');
    return tree;
  }
  const said = (language, key) => TEXTS[language][key];

  for (const language of ['en', 'it']) {
    test(`each step has a field, the proposal is marked, in ${language}`, async () => {
      const tree = await drawn({}, language);
      for (const step of ['to-do', 'analysis-ready', 'cancelled']) assert.ok(tree.includes(`id="state-${step}"`), step);
      for (const key of ['from.proposal', 'know.local', 'know.closed', 'know.nothing']) assert.ok(tree.includes(said(language, `taskStates.${key}`)), key);
    });
  }
  test('a state without a step is listed with how many tasks have it, and the other file of the folder is said', async () => {
    const tree = await drawn({ 'taskStates.read': LONG });
    assert.ok(tree.includes('id="other-0"'));
    assert.match(tree, /Tasks in this state: 1/);
    assert.ok(tree.includes(said('en', 'taskStates.differs')));
  });
  test('the difference is on the page before anything is written, with what stays unrecognised', async () => {
    const tree = await drawn({ 'taskStates.preview': SHOWN }, 'en', (session) => session.previewStates());
    assert.ok(tree.includes('to-do&quot;: &quot;Todo') || tree.includes('"to-do": "Todo"'));
    assert.match(tree, /shown as not recognised: 3/);
    assert.ok(tree.includes('id="save-states"'));
  });
  test('a main branch that changed shows both versions and offers to read again', async () => {
    const tree = await drawn({ 'taskStates.preview': { outcome: 'changed', where: 'main', lines: SHOWN.lines } }, 'en', (session) => session.previewStates());
    assert.ok(tree.includes(said('en', 'taskStates.changed')) && tree.includes('id="read-states"'));
    assert.ok(!tree.includes('id="save-states"'));
  });
  for (const [name, reply, key] of [
    ['a board without the field', { ...PAGE, options: null, extra: ['open', 'closed'], choice: { map: {}, others: {} } }, 'taskStates.no-field'],
    ['a repository without a board', { ...PAGE, options: null, board: null, boards: [], extra: ['open', 'closed'], choice: { map: {}, others: {} } }, 'taskStates.no-board'],
    ['no platform', { state: 'no-platform' }, 'taskStates.none'],
    ['a reading that failed', { state: 'failed', reason: 'no-right' }, 'taskStates.failed'],
    ['a file that cannot be read', { state: 'unreadable', problem: 'damaged' }, 'taskStates.unreadable'],
  ]) {
    test(name, async () => assert.ok((await drawn({ 'taskStates.read': reply })).includes(said('en', key))));
  }
  test('states of Jira, found one by one: the page says that there may be others, and never speaks of a board', async () => {
    const found = { ...PAGE, provider: 'jira', isFound: true, boards: [], board: null };
    const tree = await drawn({ 'taskStates.read': { ...found, partly: 'key-refused' } });
    for (const key of ['taskStates.found', 'taskStates.partly', 'taskStates.same.found', 'taskStates.know.nothing.found']) assert.ok(tree.includes(said('en', key)), key);
    assert.doesNotMatch(tree, /board|GitHub|\{\w+\}/i);
    assert.ok((await drawn({ 'taskStates.read': { ...found, options: [], choice: { map: {}, others: {} } } }, 'it')).includes(said('it', 'taskStates.found.none')));
  });
  test('a disagreement with the delivery file is said', async () => {
    const tree = await drawn({ 'taskStates.read': { ...PAGE, disagreements: [{ state: 'Done', delivery: 'cancelled', steps: ['done'] }] } });
    assert.match(tree, /delivery file/);
  });
  test('the disagreement of what was chosen is said beside the difference', async () => {
    const review = { ...SHOWN, disagreements: [{ state: 'Done', delivery: 'cancelled', steps: ['done'] }] };
    const host = await open({ 'taskStates.preview': review });
    await host.session.previewStates();
    assert.match(bundled.drawing.draw(host.session, host.ask), /delivery file/);
  });
});
