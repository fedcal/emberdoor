/** The panel of the result (screen E-21) drawn. Every answer is invented. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { EVERY_PART, ON } from '../../src/parts/index.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { bundleScreens } from '../native/bundle.mjs';

const VIEW = ANSWERS['result.read'];
const ID = 'github:example/orders#1';
const STEP = { step: 'in-development', at: 'in-development', waitsFor: 'me', action: 'result', missing: [], why: ANSWERS['task.read'].step.why, lapsed: null, notValid: 0 };
const TASK = { id: ID, key: '1', source: { provider: 'github', place: 'example/orders', url: null }, fields: { title: { read: 'Invented' }, text: { read: '' }, state: { read: 'Todo' }, assignees: { read: [] } }, comments: [], unread: [], readAt: '2026-01-01T00:00:00Z' };

async function open(view, language = 'en') {
  const replies = { 'app.state': { settings: defaultPreferences(language), person: '', version: '0.0.0', project: null }, 'project.choose': { name: 'orders', path: '/work/orders' }, ...ANSWERS, 'task.read': { task: TASK, step: STEP, unread: [] }, 'result.read': view };
  const ask = async (command, input) => ({ ok: true, data: command === 'settings.change' ? input : replies[command] });
  const session = createSession({ ask, parts: EVERY_PART });
  await session.start();
  await session.chooseProject();
  await session.openTask(ID);
  await session.show('task');
  await session.readResult(ID);
  return { session, ask };
}

describe('the result drawn', { skip: !ON.tasks }, () => {
  let bundled;
  before(async () => { bundled = await bundleScreens(); });
  after(() => bundled?.remove());
  const drawn = async (view, language) => {
    const { session, ask } = await open(view, language);
    return bundled.drawing.draw(session, ask);
  };
  const words = (language) => EVERY_PART.find((part) => part.id === 'result').words[language];
  const asDrawn = (text) => text.replaceAll('"', '&quot;').replaceAll('\'', '&#x27;');
  const condition = (outcome) => ({ ...VIEW, conditions: [{ ...VIEW.conditions[0], outcome }] });

  for (const language of ['en', 'it']) {
    for (const outcome of ['proven', 'there', 'said', 'by-hand', 'failed', 'test-missing', 'not-proven']) {
      test(`a condition that is ${outcome} says so and from where, in ${language}`, async () => {
        const page = await drawn(condition(outcome), language);
        assert.ok(page.includes(asDrawn(words(language)[`result.outcome.${outcome}`])));
        assert.ok(page.includes(asDrawn(words(language)[`result.from.${outcome}`].replace('{commit}', VIEW.commit))));
      });
    }
  }
  test('a test that is there with green checks never carries the sign of a proven one', async () => {
    // With the words taken out, what is left of the two pages is how each outcome is drawn.
    const signOf = async (outcome) => (await drawn(condition(outcome))).replace(asDrawn(words('en')[`result.outcome.${outcome}`]), '').replace(asDrawn(words('en')[`result.from.${outcome}`].replace('{commit}', VIEW.commit)), '');
    assert.notEqual(await signOf('proven'), await signOf('there'));
    assert.equal(await signOf('not-proven'), await signOf('test-missing'), 'the two that are not proven look the same, so only the sign makes the difference above');
  });
  test('what stops the page is said in its own words', async () => {
    for (const [state, key] of [['no-analysis', 'result.no-analysis'], ['absent', 'result.no-branch'], ['unreadable', 'result.unreadable']]) {
      assert.ok((await drawn({ state })).includes(asDrawn(words('en')[key])), state);
    }
  });
});
