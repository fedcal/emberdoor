/** What the window does on screens E-30, E-46 and E-47, and the pages drawn. Every answer is invented. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { EVERY_PART, ON } from '../../src/parts/index.mjs';
import { ticked } from '../../src/parts/taskApprovers/part.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';

const RULES = ANSWERS['taskRules.read'];
const PEOPLE = ANSWERS['taskApprovers.read'];
const SHOWN = { outcome: 'shown', id: 4, main: { state: 'absent', branch: 'main', says: null }, folder: '.emberdoor', creates: true, added: 3, removed: 0, lines: [{ kind: 'added', text: '"accountId": "1001"', line: 2 }] };

/** `inOrder`: answers given one after the other, for a command that is asked more than once. */
async function open(page, answers = {}, language = 'en', inOrder = {}) {
  const asked = [];
  const turns = Object.fromEntries(Object.entries(inOrder).map(([command, all]) => [command, [...all]]));
  const replies = { 'app.state': { settings: defaultPreferences(language), person: '', version: '0.0.0', project: null }, 'project.choose': { name: 'orders', path: '/work/orders' }, ...ANSWERS, ...answers };
  const ask = async (command, input) => {
    asked.push([command, input]);
    const data = turns[command]?.length > 0 ? await turns[command].shift() : replies[command];
    return data?.error ? { ok: false, error: data.error } : { ok: true, data: command === 'settings.change' ? input : data };
  };
  const session = createSession({ ask, parts: EVERY_PART });
  await session.start();
  await session.chooseProject();
  await session.show(page);
  const sent = (command) => asked.filter(([name]) => name === command).map(([, input]) => input);
  return { session, ask, sent, view: () => session.getState()[page] };
}

describe('the window of what happens by itself', () => {
  test('the choice of the group is sent only where it differs from the file, then saved by its number', async () => {
    const { session, sent, view } = await open('taskRules', { 'taskRules.preview': SHOWN, 'taskRules.save': { outcome: 'written' } });
    session.chooseGroupRule('done', 'alone-and-tell');
    session.chooseGroupRule('merged', 'ask');
    await session.previewRules();
    assert.deepEqual(sent('taskRules.preview'), [{ project: '/work/orders', choice: { done: 'alone-and-tell' } }]);
    await session.saveRules();
    assert.deepEqual(sent('taskRules.save'), [{ project: '/work/orders', id: 4 }]);
    assert.deepEqual([view().written, view().review, sent('taskRules.read').length], [true, null, 2]);
  });
  test('asking to be asked counts at once, without another reading', async () => {
    const { session, sent, view } = await open('taskRules', { 'taskRules.choose': { chosen: true } });
    await session.chooseMyRule('taking', 'ask');
    assert.deepEqual(sent('taskRules.choose'), [{ project: '/work/orders', name: 'taking', how: 'ask' }]);
    assert.deepEqual([view().page.mine, view().page.how.taking], [{ taking: 'ask' }, 'ask']);
    await session.chooseMyRule('taking', null);
    assert.deepEqual([view().page.mine, view().page.how.taking], [{}, 'alone-and-tell']);
    assert.equal(sent('taskRules.read').length, 1);
  });
});

describe('the window of who approves', () => {
  test('who approves is in the group, and out of the group there is no yes', () => {
    const none = { members: [], approvers: [] };
    assert.deepEqual(ticked(none, '1', { isIn: false, isOk: true }), { members: ['1'], approvers: ['1'] });
    assert.deepEqual(ticked({ members: ['1'], approvers: ['1'] }, '1', { isIn: false, isOk: true }), none);
    assert.deepEqual(ticked({ members: ['1'], approvers: ['1'] }, '1', { isIn: true, isOk: false }), { members: ['1'], approvers: [] });
    assert.deepEqual(ticked(none, '1', { isIn: true, isOk: false }), { members: ['1'], approvers: [] });
  });
  test('nobody is ticked at first; the file is shown, saved and looked for', async () => {
    const { session, sent, view } = await open('taskApprovers', { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'written' }, 'taskApprovers.look': { state: 'absent', branch: 'main', same: null } });
    assert.deepEqual(view().chosen, { members: [], approvers: [] });
    session.tickApprover('1001', { isIn: false, isOk: true });
    await session.previewApprovers();
    assert.deepEqual(sent('taskApprovers.preview'), [{ project: '/work/orders', members: ['1001'], approvers: ['1001'] }]);
    await session.saveApprovers();
    assert.equal(view().stored, true);
    await session.lookApprovers();
    assert.equal(view().looked.state, 'absent');
    await session.show('tasks');
    await session.show('taskApprovers');
    assert.equal(sent('taskApprovers.read').length, 2, 'what was saved is read again by who comes back');
  });
  test('a difference that comes back after another tick is dropped', async () => {
    const { session, view } = await open('taskApprovers', { 'taskApprovers.preview': SHOWN });
    session.tickApprover('1001', { isIn: true, isOk: false });
    const going = session.previewApprovers();
    session.tickApprover('1002', { isIn: true, isOk: false });
    await going;
    assert.equal(view().review, null);
  });
  test('the same for a choice of E-30', async () => {
    const { session, view } = await open('taskRules', { 'taskRules.preview': SHOWN });
    session.chooseGroupRule('done', 'alone-and-tell');
    const going = session.previewRules();
    session.chooseGroupRule('merged', 'alone-and-tell');
    await going;
    assert.equal(view().review, null);
  });
  test('a main branch that stopped answering is said on the page, and no difference is shown', async () => {
    const { session, view } = await open('taskApprovers', { 'taskApprovers.preview': { outcome: 'held', main: { state: 'not-fetched', branch: 'main', says: null } } });
    session.tickApprover('1001', { isIn: true, isOk: false });
    await session.previewApprovers();
    assert.deepEqual([view().review, view().page.main.state, view().page.behind, view().chosen.members], [null, 'not-fetched', false, ['1001']]);
  });
  test('a save that was held goes back to the ticks, says it, and shows the main branch as it is now', async () => {
    for (const [exists, main, behind] of [
      [false, { state: 'read', branch: 'main', says: null }, true], [true, { state: 'read', branch: 'main', says: 'other' }, false], [true, { state: 'not-fetched', branch: 'main', says: null }, false],
    ]) {
      const { session, view } = await open('taskApprovers', { 'taskApprovers.read': { ...PEOPLE, exists }, 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'held', main } });
      session.tickApprover('1001', { isIn: true, isOk: false });
      await session.previewApprovers();
      await session.saveApprovers();
      assert.deepEqual([view().review, view().stored, view().page.main, view().page.behind, view().chosen.members], [null, false, main, behind, ['1001']]);
      assert.equal(session.getState().status.key, 'taskApprovers.said.held');
    }
  });
  test('a file that landed on the main branch before the difference is said to be there', async () => {
    const { session, view } = await open('taskApprovers', { 'taskApprovers.preview': { outcome: 'held', main: { state: 'read', branch: 'main', says: null } } });
    session.tickApprover('1001', { isIn: true, isOk: false });
    await session.previewApprovers();
    assert.deepEqual([view().review, view().page.behind], [null, true]);
  });
  test('going back while the save is still going on: what is shown as saved are the people of the file, not later ticks', async () => {
    const { session, view } = await open('taskApprovers', { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'written' } });
    session.tickApprover('1001', { isIn: true, isOk: true });
    await session.previewApprovers();
    const going = session.saveApprovers();
    session.leaveApprovers();
    session.tickApprover('1001', { isIn: false, isOk: false });
    session.tickApprover('1002', { isIn: true, isOk: true });
    await going;
    assert.deepEqual([view().stored, view().chosen], [true, { members: ['1001'], approvers: ['1001'] }]);
  });
  test('an answer about another difference does not take the place of what was saved', async () => {
    for (const late of [{ ...SHOWN, id: 5 }, { outcome: 'changed' }, { outcome: 'held', main: { state: 'not-fetched', branch: 'main', says: null } }]) {
      let answer;
      const answers = { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'written' } };
      const { session, view } = await open('taskApprovers', answers, 'en', { 'taskApprovers.preview': [SHOWN, new Promise((resolve) => { answer = resolve; })] });
      session.tickApprover('1001', { isIn: true, isOk: true });
      await session.previewApprovers();
      const saving = session.saveApprovers();
      session.leaveApprovers();
      const showing = session.previewApprovers();
      await saving;
      answer(late);
      await showing;
      assert.deepEqual([view().stored, view().review, view().refused, view().page.main], [true, null, false, SHOWN.main], late.outcome);
    }
  });
  test('a save that ends while the page is read again leaves a page that can be drawn', async () => {
    for (const [reply, stored] of [[{ outcome: 'written' }, true], [{ outcome: 'changed' }, false], [{ outcome: 'held', main: { state: 'read', branch: 'main', says: 'other' } }, false]]) {
      let answer;
      const { session, view } = await open('taskApprovers', { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': reply }, 'en', { 'taskApprovers.read': [PEOPLE, new Promise((resolve) => { answer = resolve; })] });
      session.tickApprover('1001', { isIn: true, isOk: true });
      await session.previewApprovers();
      const saving = session.saveApprovers();
      const reading = session.readApproversAgain();
      await saving;
      assert.ok(view() === null || view().page, `${reply.outcome}: nothing is drawn without a page`);
      answer(PEOPLE);
      await reading;
      assert.deepEqual([view().stored, view().page.state], [stored, 'read'], reply.outcome);
    }
  });
  test('a save of a difference that is not the last one any more says that the page is out of date', async () => {
    const { session, view } = await open('taskApprovers', { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'not-shown' } });
    session.tickApprover('1001', { isIn: true, isOk: false });
    await session.previewApprovers();
    await session.saveApprovers();
    assert.deepEqual([session.getState().status.key, view().stored], ['taskApprovers.said.stale', false]);
  });
  test('a file that appeared is said, and reading it keeps the ticks', async () => {
    const { session, view } = await open('taskApprovers', { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'changed' } });
    session.tickApprover('1002', { isIn: true, isOk: false });
    await session.previewApprovers();
    await session.saveApprovers();
    assert.equal(view().refused, true);
    await session.readApproversAgain();
    assert.deepEqual([view().refused, view().chosen], [false, { members: ['1002'], approvers: [] }]);
  });
});

describe('the screens drawn', { skip: !ON.tasks && 'the screens are built only with the switch tasks' }, () => {
  let bundled;
  before(async () => { bundled = await bundleScreens(); });
  after(() => bundled?.remove());

  async function drawn(page, { answers = {}, language = 'en', then = () => {} } = {}) {
    const { session, ask } = await open(page, answers, language);
    await then(session);
    const tree = bundled.drawing.draw(session, ask);
    assert.deepEqual(textsOutsideText(tree), [], 'a text outside a piece that writes');
    return tree;
  }
  const said = (language, key) => TEXTS[language][key];
  const rules = (more, options = {}) => drawn('taskRules', { ...options, answers: { 'taskRules.read': { ...RULES, ...more } } });
  const people = (more, options = {}) => drawn('taskApprovers', { ...options, answers: { 'taskApprovers.read': { ...PEOPLE, ...more }, ...options.answers } });

  for (const language of ['en', 'it']) {
    test(`E-30: four names, a choice where there is one, and what never has one, in ${language}`, async () => {
      const tree = await drawn('taskRules', { language });
      for (const id of ['group-taking', 'group-done', 'mine-taking', 'preview-rules', 'rules-always']) assert.ok(tree.includes(`id="${id}`), id);
      assert.ok(!tree.includes('id="mine-done'), 'there is nothing more careful than asking');
      assert.ok(tree.includes(said(language, 'taskRules.not-yet')));
    });
    test(`E-46: the people, nobody ticked, and nothing to save yet, in ${language}`, async () => {
      const tree = await drawn('taskApprovers', { language });
      for (const id of ['person-1001-in', 'person-1001-ok', 'see-approvers', 'approvers-trial']) assert.ok(tree.includes(`id="${id}"`), id);
      assert.ok(!tree.includes('aria-checked="true"'));
      assert.ok(tree.includes(said(language, 'taskApprovers.means.empty')));
    });
  }

  test('E-30 is reached from the tasks', async () => {
    assert.ok((await drawn('tasks')).includes('id="open-rules"'));
  });

  test('E-30: what is not known, what is missing and what stopped are said', async () => {
    const unread = await rules({ state: 'not-fetched', wasRead: false, how: { taking: 'ask', analysisReady: 'ask', merged: 'ask', done: 'ask' } });
    assert.ok(unread.includes('id="rules-unread-title"') && !unread.includes('id="group-taking') && !unread.includes('id="preview-rules"'));
    const absent = await rules({ state: 'absent', file: { state: 'absent', choice: null } });
    assert.ok(absent.includes('id="rules-approvers"'));
    const local = await rules({ state: 'absent' });
    assert.ok(local.includes('id="rules-local"') && local.includes('id="group-taking') && !local.includes('id="rules-absent-title"'), 'right after E-47 the file is in the folder');
    const stopped = await rules({ stopped: [{ name: 'taking', task: 'github:example/orders#70', at: '2026-12-25T10:00:00Z', outcome: 'unknown' }] });
    assert.ok(stopped.includes('id="open-stopped-0"'));
  });

  test('E-46: GitHub that does not answer, a folder behind the main branch, and a trial that nobody answers', async () => {
    const offline = await people({ people: { state: 'not-read', reason: 'no-network', isWhole: null }, rows: [] });
    assert.ok(offline.includes('id="approvers-unknown-title"') && !offline.includes('id="person-'));
    assert.ok((await people({ behind: true })).includes(said('en', 'taskApprovers.behind')));
    assert.ok((await people({ trial: { state: 'none', people: [] } })).includes(said('en', 'taskApprovers.trial.nobody')));
  });

  const filled = (language, key, values) => Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), said(language, key));

  test('E-46: a main branch that is not known says that nothing is prepared, with a way to read again', async () => {
    const tree = await people({ main: { state: 'not-fetched', branch: null } });
    assert.ok(tree.includes(said('en', 'taskApprovers.main.unknown')) && tree.includes('id="read-approvers"'));
  });

  test('E-46: what the main branch says of the file is said above the people, also over the difference', async () => {
    const chosen = { members: ['1001'], approvers: ['1001'] };
    const every = ['main.unknown', 'main.unnamed', 'main.absent', 'main.other', 'main.damaged', 'behind'];
    for (const [more, key] of [
      [{ exists: false, main: { state: 'absent', says: null } }, null], [{ exists: true, main: { state: 'read', says: 'same' } }, null],
      [{ exists: true, main: { state: 'absent', says: null } }, 'main.absent'], [{ exists: true, main: { state: 'read', says: 'other' } }, 'main.other'],
      [{ exists: true, main: { state: 'read', says: 'damaged' } }, 'main.damaged'], [{ exists: true, main: { state: 'not-fetched', says: null } }, 'main.unknown'],
      [{ exists: true, main: { state: 'no-main-branch', says: null } }, 'main.unnamed'], [{ exists: false, main: { state: 'main-branch-differs', says: null } }, 'main.unnamed'],
      [{ exists: false, behind: true, main: { state: 'read', says: null } }, 'behind'],
    ]) {
      const tree = await people({ chosen, ...more });
      assert.deepEqual(every.filter((one) => tree.includes(said('en', `taskApprovers.${one}`))), key ? [key] : [], JSON.stringify(more));
      if (['main.unknown', 'main.unnamed', 'behind'].includes(key)) assert.equal(tree.split('id="read-approvers"').length, 2, `${key}: a way to read again`);
    }
    const main = { state: 'read', branch: 'main', says: 'other' };
    const review = await people({ chosen, exists: true, main }, { answers: { 'taskApprovers.preview': { ...SHOWN, main } }, then: (session) => session.previewApprovers() });
    assert.ok(review.includes('id="save-approvers"') && review.includes(said('en', 'taskApprovers.main.other')));
  });

  test('E-46: with neither GitHub nor the main branch there is one way to read again', async () => {
    const tree = await people({ people: { state: 'not-read', reason: 'no-network', isWhole: null }, rows: [], main: { state: 'not-fetched', branch: null, says: null } });
    assert.equal(tree.split('id="read-approvers"').length, 2);
  });

  test('E-47: whether the file counts is a yes only when it was seen there, and not known when nothing was read', async () => {
    const words = ['taskApprovers.says.yes', 'taskApprovers.says.not-yet', 'taskRules.unknown'];
    const label = said('en', 'taskApprovers.says.counts');
    const after = async (looks) => {
      const { session, ask } = await open('taskApprovers', { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'written' }, 'taskApprovers.look': looks });
      session.tickApprover('1001', { isIn: true, isOk: true });
      await session.previewApprovers();
      await session.saveApprovers();
      if (looks) await session.lookApprovers();
      const tree = bundled.drawing.draw(session, ask);
      const value = tree.slice(tree.indexOf(label) + label.length);
      return words.filter((key) => new RegExp(`>${said('en', key)}<`).test(value));
    };
    assert.deepEqual(await after(null), ['taskApprovers.says.not-yet']);
    assert.deepEqual(await after({ state: 'absent', branch: 'main', same: null }), ['taskApprovers.says.not-yet']);
    assert.deepEqual(await after({ state: 'read', branch: 'main', same: false }), ['taskApprovers.says.not-yet']);
    assert.deepEqual(await after({ state: 'not-fetched', branch: 'main', same: null }), ['taskRules.unknown']);
    assert.deepEqual(await after({ state: 'read', branch: 'main', same: true }), ['taskApprovers.says.yes']);
  });

  test('E-47: approvers of another platform are told over the difference and after saving', async () => {
    const more = { others: 1, otherApprovers: 1, exists: true, chosen: { members: ['1001'], approvers: [] } };
    const answers = { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'written' } };
    const review = await people(more, { answers, then: (session) => session.previewApprovers() });
    assert.ok(review.includes(filled('en', 'taskApprovers.means.elsewhere', { count: 1 })) && !review.includes(said('en', 'taskApprovers.means.nobody')));
    const save = async (session) => { await session.previewApprovers(); await session.saveApprovers(); };
    assert.ok((await people(more, { answers, then: save })).includes(filled('en', 'taskApprovers.says.elsewhere', { count: 1 })));
    assert.ok((await people({ ...more, chosen: { members: ['1001'], approvers: ['1001'] } }, { answers, then: save })).includes(filled('en', 'taskApprovers.says.also', { names: 'Marta Riva', count: 1 })));
  });

  test('E-30: where the folder and the main branch say different things, that is said there and nowhere else', async () => {
    const waits = (tree) => tree.split(said('en', 'taskRules.waits')).length - 1;
    const group = { taking: 'alone-and-tell', analysisReady: 'ask', merged: 'ask', done: 'ask' };
    assert.equal(waits(await rules({ group, file: { state: 'read', choice: group } })), 0);
    assert.equal(waits(await rules({ group, file: { state: 'read', choice: { ...group, done: 'alone-and-tell' } } })), 1);
  });

  test('E-46: beside a button that cannot be pressed stands what to do first', async () => {
    const chosen = { members: ['1001'], approvers: [] };
    for (const [more, key] of [
      [{}, 'first'], [{ chosen, main: { state: 'not-fetched', branch: null } }, 'held'], [{ chosen, exists: true, main: { state: 'not-fetched', branch: null } }, 'held'],
      [{ chosen, main: { state: 'no-main-branch', branch: null } }, 'unnamed'], [{ rows: [], people: { state: 'not-read', reason: 'no-network', isWhole: null } }, 'people'], [{ chosen, behind: true, main: { state: 'read', branch: 'main' } }, 'behind'],
    ]) {
      const tree = await people(more);
      assert.ok(tree.includes('id="approvers-go-why"') && tree.includes(said('en', `taskApprovers.see.${key}`)), key);
    }
    assert.ok(!(await people({ chosen })).includes('id="approvers-go-why"'), 'nothing is in the way');
  });

  test('the words under the title follow what is shown, and end once the file counts', async () => {
    const lead = (session) => EVERY_PART.find(({ id }) => id === 'taskApprovers').heading(session.getState()).lead?.[0] ?? null;
    const { session } = await open('taskApprovers', { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'written' }, 'taskApprovers.look': { state: 'read', branch: 'main', same: true } });
    const leads = [lead(session)];
    session.tickApprover('1001', { isIn: true, isOk: true });
    for (const step of ['previewApprovers', 'saveApprovers', 'lookApprovers']) { await session[step](); leads.push(lead(session)); }
    assert.deepEqual(leads, ['taskApprovers.lead', 'taskApprovers.file', 'taskApprovers.stored', null]);
  });

  test('E-46: approvers of another platform are not "nobody"', async () => {
    const none = await people({ others: 1, otherApprovers: 1, chosen: { members: ['1001'], approvers: [] } });
    assert.ok(none.includes(filled('en', 'taskApprovers.means.elsewhere', { count: 1 })));
    assert.ok(!none.includes(said('en', 'taskApprovers.means.nobody')));
    const some = await people({ others: 1, otherApprovers: 1, chosen: { members: ['1001'], approvers: ['1001'] } });
    assert.ok(some.includes(filled('en', 'taskApprovers.means.also', { names: 'Marta Riva', count: 1 })));
  });

  test('E-46: a trial approver of another platform gets no name of GitHub', async () => {
    const tree = await people({ trial: { state: 'read', people: [{ provider: 'gitlab', id: '1001' }] } });
    assert.ok(tree.includes(filled('en', 'taskApprovers.trial.elsewhere', { id: '1001', platform: 'gitlab' })));
  });

  test('E-46: with a list that was cut short, nobody is said to be unable to write', async () => {
    const tree = await people({ people: { state: 'read', reason: null, isWhole: false }, rows: [{ id: '77', login: null, name: null, me: false, listed: false }] });
    assert.ok(tree.includes(said('en', 'taskApprovers.unlisted.part')) && !tree.includes(said('en', 'taskApprovers.unlisted.say')));
  });

  test('E-47: the file before saving, after it, and when it was not written', async () => {
    const answers = { 'taskApprovers.preview': SHOWN, 'taskApprovers.save': { outcome: 'written' } };
    const tick = async (session) => { session.tickApprover('1001', { isIn: true, isOk: false }); await session.previewApprovers(); };
    const review = await people({}, { answers, then: tick });
    assert.ok(review.includes('id="save-approvers"') && review.includes('1001') && review.includes(said('en', 'taskApprovers.means.nobody')));
    const stored = await people({}, { answers, then: async (session) => { await tick(session); await session.saveApprovers(); } });
    assert.ok(stored.includes('id="look-approvers"') && stored.includes('id="approvers-rules"'));
    const refused = await people({}, { answers: { ...answers, 'taskApprovers.save': { outcome: 'changed' } }, then: async (session) => { await tick(session); await session.saveApprovers(); } });
    assert.ok(refused.includes('id="approvers-refused-title"'));
  });
});
