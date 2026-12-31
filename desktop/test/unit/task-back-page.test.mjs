/** What the window does on the panel for stopping, going back and opening again (screen E-29), and the panel drawn. Every answer is invented. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { EVERY_PART, ON } from '../../src/parts/index.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { bundleScreens } from '../native/bundle.mjs';

const VIEW = ANSWERS['taskBack.read'];
const ID = 'github:example/orders#1';
const stepAt = (step) => ({ step, at: null, waitsFor: 'me', action: null, missing: [], why: ANSWERS['task.read'].step.why, lapsed: null, notValid: 0 });
const TASK = { id: ID, key: '1', source: { provider: 'github', place: 'example/orders', url: null }, fields: { title: { read: 'Invented' }, text: { read: '' }, state: { read: 'Blocked' }, assignees: { read: [] } }, comments: [], unread: [], readAt: '2026-01-01T00:00:00Z' };

async function open(answers = {}, { language = 'en', step = 'stopped' } = {}) {
  const asked = [];
  const replies = { 'app.state': { settings: defaultPreferences(language), person: '', version: '0.0.0', project: null }, 'project.choose': { name: 'orders', path: '/work/orders' }, ...ANSWERS, 'task.read': { task: TASK, step: stepAt(step), unread: [] }, ...answers };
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
  await session.readBack(ID);
  const sent = (command) => asked.filter(([name]) => name === command).map(([, input]) => input);
  return { session, ask, sent, page: () => session.getState().taskBack };
}

describe('the window of going back', { skip: !ON.tasks }, () => {
  test('shows what is written before it sends, and sends only after another press', async () => {
    const { session, sent, page } = await open();
    session.chooseBack('pause');
    session.writeBackReason('We wait');
    await session.prepareBack('pause');
    assert.deepEqual([sent('taskBack.prepare'), sent('taskBack.send'), page().review.way], [[{ project: '/work/orders', id: ID, way: 'pause', reason: 'We wait' }], [], 'pause']);
    await session.sendBack();
    assert.deepEqual([sent('taskBack.send').length, page().review, page().reason, session.getState().status.key], [1, null, '', 'taskBack.said.done']);
  });
  test('without a reason the computer is not asked, and the field says so', async () => {
    const { session, sent, page } = await open();
    await session.prepareBack('cancel');
    assert.deepEqual([page().problem, sent('taskBack.prepare'), session.getState().focus.id], ['missing', [], 'back-reason']);
  });
  test('a no keeps what was typed, and a half done press is said', async () => {
    for (const [answer, said, reason] of [[{ outcome: 'cancelled', done: [], left: ['state', 'comment'] }, 'cancelled', 'We wait'], [{ outcome: 'refused', done: ['state'], left: ['comment'] }, 'half', '']]) {
      const { session, page } = await open({ 'taskBack.send': answer });
      session.writeBackReason('We wait');
      await session.prepareBack('pause');
      await session.sendBack();
      assert.deepEqual([page().reason, session.getState().status.key], [reason, `taskBack.said.${said}`]);
    }
  });
  test('what cannot be prepared is said, and nothing is left to send', async () => {
    const { session, page } = await open({ 'taskBack.prepare': { state: 'refused', reason: 'changed', detail: 'changed-by-another' } });
    session.writeBackReason('We wait');
    await session.prepareBack('pause');
    assert.deepEqual([page().review, page().answer.reason, page().answer.done], [null, 'changed', []]);
  });
});

/** [what, the answer of the computer, the texts that have to be there] */
const WHY = ['not-merged', 'merge-not-known', 'merge-unclear', 'merged', 'no-page', 'no-approval', 'running', 'by-record', 'local', 'state-unread', 'no-board', 'old-card', 'map-unread', 'no-map', 'shared', 'not-recorded', 'stands'];
const view = (more) => ({ ...VIEW, step: 'stopped', can: [], cannot: [], ...more });
const CASES = [
  ['paused', view({ can: [{ way: 'resume', from: 'Blocked', to: 'In Progress' }, { way: 'cancel', from: 'Blocked', to: 'Dropped' }] }), ['taskBack.resume.say', 'taskBack.or', 'taskBack.cancel.branch', 'taskBack.cancel.undo', 'taskBack.left.branch.say']],
  ['cancelled', view({ step: 'cancelled', can: [{ way: 'restart', from: 'Dropped', to: 'Todo' }] }), ['taskBack.restart.say']],
  ['cancelled while a yes stands', view({ step: 'cancelled', cannot: [{ way: 'restart', why: 'stands' }] }), ['taskBack.withdraw', 'taskBack.why.stands']],
  ['pause, analysis and cancel', view({ can: VIEW.can }), ['taskBack.ways', 'taskBack.analysis.say', 'taskBack.pause.undo', 'taskBack.see']],
  ['taking the change out', view({ can: [{ way: 'revert' }] }), ['taskBack.revert.say', 'taskBack.revert.there', 'taskBack.write.see']],
  ['the states are not matched', view({ cannot: [{ way: 'pause', why: 'no-map' }] }), ['taskBack.match']],
  ['every reason', view({ cannot: WHY.map((why) => ({ way: 'previous', why })) }), WHY.map((why) => `taskBack.why.${why}`)],
  ...['not-read', 'not-known', 'withdrawal'].map((unsure) => [`nobody knows: ${unsure}`, view({ unsure }), [`taskBack.unsure.${unsure}`]]),
  ['folded where the task goes on', { ...VIEW }, ['taskBack.open']],
  ['the delivery state is old, where the task goes on', { ...VIEW, stale: true }, ['taskBack.stale']],
  ['the delivery state is old, where the task is stopped', view({ step: 'stopped', can: [{ way: 'resume', from: 'Blocked', to: 'In Progress' }], stale: true }), ['taskBack.stale']],
  ['gone', { state: 'gone' }, ['taskBack.gone']],
];

describe('the panel drawn', { skip: !ON.tasks }, () => {
  let bundled;
  before(async () => { bundled = await bundleScreens(); });
  after(() => bundled?.remove());
  const drawn = ({ session, ask }) => bundled.drawing.draw(session, ask);
  const escaped = (text) => text.replaceAll('"', '&quot;').replaceAll('\'', '&#x27;');
  for (const language of ['en', 'it']) {
    const words = EVERY_PART.find(({ id }) => id === 'taskBack').words[language];
    for (const [name, data, keys] of CASES) {
      test(`${name}, in ${language}`, async () => {
        const page = drawn(await open({ 'taskBack.read': data }, { language }));
        for (const key of keys) assert.ok(page.includes(escaped(words[key])), key);
      });
    }
    test(`the review has the reason to its end, in ${language}`, async () => {
      const host = await open({ 'taskBack.prepare': { state: 'ready', way: 'cancel', account: 'octocat', rows: [{ what: 'state', before: '', after: 'Dropped' }, { what: 'comment', before: '', after: `${'long '.repeat(180)}end` }] } }, { language });
      host.session.writeBackReason('x');
      await host.session.prepareBack('cancel');
      const page = drawn(host);
      for (const text of ['long end', 'octocat', words['taskBack.review.cancel'], words['taskBack.review.cancel.lost'], words['taskBack.nothing'], words['taskBack.what.state']]) assert.ok(page.includes(escaped(text)), text);
      assert.equal(page.includes('taskBack.'), false);
    });
    test(`half done, in ${language}`, async () => {
      const page = drawn(await open({ 'taskBack.read': view({ half: { way: 'pause', why: 'We wait' } }) }, { language }));
      assert.ok(page.includes('GitHub') && page.includes('We wait') && page.includes(escaped(words['taskBack.half.rest'])) && page.includes(escaped(words['taskBack.half.leave'])));
    });
  }
  test('a new task that somebody had begun is never written over', async () => {
    const host = await open({ 'taskBack.read': view({ can: [{ way: 'reopen' }] }) });
    assert.ok(drawn(host).includes('id="back-write"'));
    host.session.beginTask();
    host.session.typeCreate('title', 'Mine');
    const page = drawn(host);
    assert.ok(page.includes('id="back-busy"') && !page.includes('id="back-write"'));
  });
});
