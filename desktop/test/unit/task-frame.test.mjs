/**
 * The page of a task: parts that do not know each other fill it. Every proof brings its own pretend panels, so it holds
 * whatever a later slice draws, and with the switches off too.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { definePart } from '../../src/core/part.mjs';
import { panelsAt, stripOf } from '../../src/core/tasks/page.mjs';
import { ACTIONS, LINE, NEEDS, STATES, STATIONS, STEPS } from '../../src/core/tasks/steps.mjs';
import { createSession } from '../../src/core/session.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import words from '../../src/parts/task/words.mjs';
import { EVERY_PART, SWITCHED } from '../../src/parts/index.mjs';
import { FACTS } from '../../src/services/tasks/facts.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';

const PROJECT = { name: 'orders', path: '/work/orders' };
const panel = (id, steps, order = 1, more = {}) => definePart({ id, place: 'task', panel: { steps, order }, screen: async () => ({}), words: { en: { [`${id}.title`]: `About ${id}`, [`${id}.next`]: `Go to ${id}` }, it: { [`${id}.title`]: `Su ${id}`, [`${id}.next`]: `Vai a ${id}` } }, ...more });
let bundled;
before(async () => { bundled = await bundleScreens(); });
after(() => bundled?.remove());

test('a panel says at which steps it is drawn, and has no icon; nothing else may have one', () => {
  assert.deepEqual(panel('one', ['to-do']).panel, { steps: ['to-do'], order: 1 });
  const wrong = [{ panel: null }, { panel: { steps: [], order: 1 } }, { panel: { steps: 'to-do', order: 1 } }, { panel: { steps: ['to-do'], order: '1' } }, { icon: 'M0 0' }, { place: 'about' }, { screen: null }];
  for (const more of wrong) assert.throws(() => panel('one', ['to-do'], 1, more), /the part one/, JSON.stringify(more));
});

test('a page has the panels of its step, in their order, and knows none by name', () => {
  const parts = [panel('late', ['to-do'], 9), panel('early', ['to-do', 'done'], 1), panel('other', ['done'], 0), taskPart];
  assert.deepEqual(panelsAt(parts, 'to-do').map(({ id }) => id), ['early', 'late']);
  assert.deepEqual(panelsAt(parts, 'done').map(({ id }) => id), ['other', 'early']);
  assert.deepEqual(panelsAt(parts, 'merged'), []);
});

test('the strip lights what was walked and marks where the task is, also when it stopped', () => {
  const look = (step, at, waitsFor = 'me') => stripOf({ step, at, waitsFor }).map(({ state }) => state).join(' ');
  assert.equal(look('to-do', 'to-do'), 'wait todo todo todo todo todo todo');
  assert.equal(look('in-development', 'in-development', 'engine'), 'done done run todo todo todo todo');
  assert.equal(look('merged', 'merged', 'not-known'), 'done done done blind todo todo todo');
  assert.equal(look('done', 'done', 'nobody'), 'done done done done done done done');
  assert.equal(look('stopped', 'in-development'), 'done done stop todo todo todo todo');
  assert.equal(look('cancelled', null, 'nobody'), 'blind blind blind blind blind blind blind', 'nobody knows how far it was');
  for (const step of LINE) assert.equal(stripOf({ step, at: step, waitsFor: 'nobody' }).length, STATIONS.length);
});

/** What the page says of one step: everything a person can read, and the buttons. */
async function page({ parts = [], language = 'en', answer = {}, open = true, example = false } = {}) {
  const all = [taskPart, ...parts];
  const base = { id: 'app', commands: ['app.state'] };
  const step = answer.step === undefined ? {} : { step: answer.step && { missing: [], notValid: 0, ...answer.step } };
  const replies = { 'app.state': { settings: defaultPreferences(language), person: 'maria', version: '1', project: PROJECT }, 'task.read': { ...ANSWERS['task.read'], ...answer, ...step } };
  const asked = [];
  const ask = async (command, input) => { asked.push([command, input]); return replies[command]?.error ? { ok: false, error: replies[command].error } : { ok: true, data: replies[command] }; };
  const session = createSession({ ask, parts: [definePart(base), ...all] });
  await session.start();
  if (open) await session.openTask('github:example/orders#70');
  const Panel = ({ taskId }) => bundled.drawing.said(`panel of ${taskId}`);
  const markup = bundled.drawing.drawTask({ session, parts: all, example, screens: Object.fromEntries(parts.map(({ id }) => [id, Panel])) });
  assert.deepEqual(textsOutsideText(markup), []);
  return { markup, asked, session };
}
const primary = (markup) => [...markup.matchAll(/id="next"/g)].length;

test('two panels fill the page, each under its own heading, and the one main button leads to one of them', async () => {
  const { markup, asked } = await page({ parts: [panel('result', ['in-development'], 2), panel('taskHistory', STEPS, 9), panel('trial', ['to-try'])], answer: { step: { step: 'in-development', at: 'in-development', waitsFor: 'me', action: 'result', why: ['task.why.developing', {}], lapsed: null } } });
  assert.deepEqual(asked.filter(([command]) => command === 'task.read'), [['task.read', { project: PROJECT.path, id: 'github:example/orders#70' }]]);
  assert.match(markup, /Go to result[\s\S]*id="panel-result"[\s\S]*About result[\s\S]*panel of github:example\/orders#70[\s\S]*id="panel-taskHistory"/);
  assert.doesNotMatch(markup, /panel-trial/);
  assert.equal(primary(markup), 1);
});

test('a panel of cards has no sheet and no title around it, and the others keep theirs', async () => {
  const cards = panel('facts', STEPS, 0);
  const { markup } = await page({ parts: [definePart({ ...cards, panel: { ...cards.panel, cards: true } }), panel('result', STEPS, 2)] });
  assert.equal(markup.match(/panel of github:example\/orders#70/g).length, 2);
  assert.doesNotMatch(markup, /panel-facts|About facts/);
  assert.match(markup, /id="panel-result"[\s\S]*About result/);
  assert.throws(() => panel('one', STEPS, 0, { panel: { steps: STEPS, order: 0, cards: 'yes' } }), /the part one/);
  // The main button brings the keyboard to the title of a panel, so one that it leads to has a title.
  for (const { id, panel: at } of Object.values(SWITCHED).flat().filter(({ place }) => place === 'task')) assert.ok(!at.cards || !ACTIONS.includes(id), id);
});

test('without an action, or without the part that has it, there is no main button and the page says why', async () => {
  const step = (action, waitsFor) => ({ step: 'to-try', at: 'to-try', waitsFor, action, why: ['task.why.to-try', {}], lapsed: null });
  const none = await page({ answer: { step: step(null, 'platform') } });
  assert.equal(primary(none.markup), 0);
  assert.match(none.markup, /Nothing to press here/);
  const missing = await page({ answer: { step: step('trial', 'me') } });
  assert.equal(primary(missing.markup), 0);
  assert.match(missing.markup, /not in the app yet/);
});

test('where the button would be the page names what is missing, and an answer that does not count is said to be not valid', async () => {
  const step = { step: 'ready-for-production', at: 'ready-for-production', waitsFor: 'not-known', action: null, why: ['task.why.platform-only', { state: 'Boh' }], lapsed: null };
  const held = await page({ answer: { step: { ...step, missing: ['delivery', 'me'] } } });
  assert.equal(primary(held.markup), 0);
  assert.match(held.markup, /id="missing"[\s\S]*the delivery record, your account/);
  assert.doesNotMatch(held.markup, /Nothing to press|does not know enough|id="not-valid"/);
  assert.match((await page({ answer: { step: { ...step, notValid: 2 } } })).markup, /id="not-valid"[\s\S]*Not valid[\s\S]*2/);
  assert.match((await page({ language: 'it', answer: { step: { ...step, notValid: 1 } } })).markup, /id="not-valid"[\s\S]*non valid/i);
  const names = new Set([...Object.values(NEEDS).flatMap(({ there, read }) => [...there, ...read]), 'me', 'assignees', ...FACTS, 'approvals', 'run', 'withdrawal']);
  for (const language of ['en', 'it']) for (const name of names) assert.ok(words[language][`task.fact.${name}`], `${language}: ${name}`);
  for (const action of Object.keys(NEEDS)) assert.ok(ACTIONS.includes(action), action);
});

test('where nobody knows the step there is no path, and the main button leads to where it is chosen', async () => {
  const states = definePart({ id: 'taskStates', place: 'page', from: 'tasks', screen: async () => ({}) });
  const native = ANSWERS['task.read'].task.fields.state.read;
  const step = (why, state) => ({ step: 'to-do', at: 'to-do', waitsFor: 'not-known', action: null, why: [why, state === undefined ? {} : { state }], lapsed: null });
  const of = (why, state, more = {}) => page({ parts: [states], answer: { step: step(why, state) }, ...more });
  const chosen = await of('task.why.unmapped', native);
  assert.match(chosen.markup, /Which step it is at is not known[\s\S]*Choose what it stands for/);
  assert.doesNotMatch(chosen.markup, /Not yet|Production|>To do</);
  assert.equal(primary(chosen.markup), 1);
  assert.match((await of('task.why.unknown', native, { language: 'it' })).markup, /Scegli a che cosa corrisponde/);
  for (const [why, state] of [['task.why.unread'], ['task.why.unknown', 'a word of the delivery record']]) {
    const { markup } = await of(why, state);
    assert.doesNotMatch(markup, /Not yet|Production/, why);
    assert.equal(primary(markup), 0, `${why}: that page would not help`);
    assert.match(markup, /Read again/);
  }
  const alone = await page({ answer: { step: step('task.why.unmapped', native) } });
  assert.equal(primary(alone.markup), 0, 'no button to a page that is not in the app');
  const known = await page({ parts: [states], answer: { step: { ...step('task.why.planned'), waitsFor: 'me' } } });
  assert.match(known.markup, /Production[\s\S]*Not yet/);
});

test('every step, reason and turn has its words in both languages, and a lapsed approval is always said', async () => {
  const turns = ['me', 'someone-else', 'platform', 'engine', 'nobody', 'not-known'];
  const values = { state: 'Boh', version: 2, count: 3 };
  const whys = [...new Set([...Object.keys(words.en).filter((key) => key.startsWith('task.why.'))])];
  for (const { why } of Object.values(STATES)) assert.ok(whys.includes(`task.why.${why}`), why);
  const source = readFileSync(new URL('../../src/core/tasks/step-of.mjs', import.meta.url), 'utf8');
  const made = [...source.matchAll(/\b(?:why\(|gate\('[a-z_]+', )'([a-z-]+)'/g)].map(([, name]) => `task.why.${name}`);
  assert.ok(made.length > 8);
  assert.deepEqual([...made, ...Object.values(STATES).map(({ why }) => `task.why.${why}`)].filter((key) => !whys.includes(key)), []);
  assert.deepEqual(whys.filter((key) => ![...made, ...Object.values(STATES).map(({ why }) => `task.why.${why}`)].includes(key)), [], 'and none that nothing says');
  for (const language of ['en', 'it']) {
    for (const [i, step] of STEPS.entries()) await page({ language, answer: { unread: ['run', 'me'], step: { step, at: LINE.includes(step) ? step : null, waitsFor: turns[i % turns.length], action: null, why: [whys[i], values], lapsed: null } } });
    for (const [i, why] of whys.entries()) await page({ language, answer: { step: { step: 'to-do', at: 'to-do', waitsFor: turns[i % turns.length], action: null, why: [why, values], lapsed: null } } });
    for (const lapsed of ['analysis-changed', 'task-changed', 'withdrawn']) assert.match((await page({ language, answer: { step: { step: 'merged', at: 'merged', waitsFor: 'me', action: null, why: ['task.why.merged', {}], lapsed } } })).markup, /id="lapsed"/);
  }
});

test('no task, a task that is gone, one that cannot be read, no project, and the example: each has its page', async () => {
  const { markup: none } = await page({ open: false });
  assert.match(none, /No task is open/);
  assert.match(none, /id="leave-task"/, 'a page with nothing on it still leads somewhere');
  assert.match((await page({ answer: { task: null, step: null } })).markup, /no longer/);
  const { session } = await page();
  const failing = createSession({ ask: async (command) => (command === 'task.read' ? { ok: false, error: 'unexpected' } : { ok: true, data: { settings: defaultPreferences('en'), person: '', version: '', project: PROJECT } }), parts: [definePart({ id: 'app', commands: ['app.state'] }), taskPart] });
  await failing.start();
  await failing.openTask('local:#LOCAL-t7kq4m');
  assert.match(bundled.drawing.drawTask({ session: failing, parts: [taskPart], screens: {} }), /id="read-task"/);
  assert.match(bundled.drawing.drawTask({ session, parts: [taskPart], screens: {}, project: null }), /id="choose"/);
  assert.match(bundled.drawing.drawTask({ session, parts: [taskPart], screens: {}, example: true }), /id="close-example"/);
});

test('an answer that comes when another task, or another project, is open is dropped', async () => {
  const waiting = [];
  const ask = (command, input) => (command === 'task.read' ? new Promise((resolve) => { waiting.push(() => resolve({ ok: true, data: { ...ANSWERS['task.read'], step: { ...ANSWERS['task.read'].step, why: [input.id, {}] } } })); }) : Promise.resolve({ ok: true, data: { settings: defaultPreferences('en'), person: '', version: '', project: PROJECT } }));
  const session = createSession({ ask, parts: [definePart({ id: 'app', commands: ['app.state'] }), taskPart] });
  await session.start();
  const first = session.openTask('a');
  const second = session.openTask('b');
  const seen = [];
  // One answer at a time, the older one first. Each turn is long enough for what follows an answer.
  for (let i = 0; i < 10; i += 1) { waiting.shift()?.(); await new Promise(setImmediate); seen.push(session.getState().task.id); }
  await Promise.all([first, second]);
  assert.deepEqual([...new Set(seen)], ['b'], 'the answer about the first one is never shown');
  assert.equal(session.getState().task.step.why[0], 'b');
});

test('what a task is called outside is shown without what cannot be seen', async () => {
  const task = structuredClone(ANSWERS['task.read'].task);
  task.fields.title.read = 'Export\u202Elive\u0007';
  const { markup, session } = await page({ answer: { task } });
  assert.doesNotMatch(markup, /\u202E|\u0007/);
  const { title } = taskPart.heading(session.getState());
  assert.doesNotMatch(JSON.stringify(title), /\\u202e|\\u0007/i);
});

test('the parts that are on a list can be put on this page, and no panel has a main button of its own', () => {
  const ids = EVERY_PART.map(({ id }) => id);
  for (const action of ACTIONS) assert.ok(ids.includes(action), `no part is called ${action}`);
  const switched = Object.values(SWITCHED).flat();
  assert.ok(switched.length > 30);
  const page = readFileSync(new URL('../../src/parts/task/screen.jsx', import.meta.url), 'utf8');
  assert.match(page, /<Button id="next" primary /);
  assert.equal(page.match(/\bprimary\b/g).length, 3, 'the others are where the step is chosen, and on the page of a task that was not read: neither has a next step');
  for (const { id, place, panel: at, words: { en } } of switched.filter((part) => part.place === 'task')) {
    assert.deepEqual(at.steps.filter((step) => !STEPS.includes(step)), [], `${id}: steps that there are not`);
    assert.ok(Object.hasOwn(en, `${id}.title`), `${id} has no title, in the ${place}`);
    assert.ok(!ACTIONS.includes(id) || Object.hasOwn(en, `${id}.next`), `${id} has no word for the main button`);
    const folder = new URL(`../../src/parts/${id}/`, import.meta.url);
    for (const file of readdirSync(folder).filter((name) => name.endsWith('.jsx'))) assert.doesNotMatch(readFileSync(new URL(file, folder), 'utf8'), /\bprimary\b/, `${id}/${file}: the main button is the page's`);
  }
});
