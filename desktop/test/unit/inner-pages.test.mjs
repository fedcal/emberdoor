/**
 * Pages without an entry in the menu (interface 1.3): `place: 'page'`, with `from`, the part whose entry stays marked while
 * they are shown. The proofs of the menu bring their own pretend parts, so they hold with the switches off too.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { definePart, inPlace } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import { EVERY_PART, INNER_VIEWS, MORE_VIEWS, PARTS, VIEWS } from '../../src/parts/index.mjs';
import { bundleScreens } from '../native/bundle.mjs';

const DOC = readFileSync(new URL('../../../docs/requirements/app-tasks-interfaces.md', import.meta.url), 'utf8');
/** The table of the interface: { a page: the part whose entry is marked }. */
const FROM = Object.fromEntries([...DOC.slice(DOC.indexOf('| Page | `from` |')).split('\n\n')[0].matchAll(/^\| `(\w+)` \([^)]+\) \| `(\w+)` \|/gm)].map(([, page, from]) => [page, from]));
const screen = async () => ({});
const inner = (more) => definePart({ id: 'detail', place: 'page', from: 'list', screen, ...more });
const entry = (id) => definePart({ id, place: 'main', icon: 'M0 0', screen, words: { en: { [`${id}.view`]: `The ${id}` }, it: {} } });

let bundled;
before(async () => { bundled = await bundleScreens(); });
after(() => bundled?.remove());

test('a page without an entry says which one it is reached from, and has no icon; nothing else says it', () => {
  assert.deepEqual([inner().place, inner().from, inner().icon], ['page', 'list', null]);
  assert.equal(entry('list').from, null);
  for (const more of [{ from: undefined }, { from: null }, { from: 'Not a name' }, { from: ['list'] }, { from: 'detail' }, { icon: 'M0 0' }, { screen: null }, { panel: { steps: ['to-do'], order: 1 } }]) assert.throws(() => inner(more), /the part detail/, JSON.stringify(more));
  for (const place of ['main', 'more', 'about', 'foot', 'task', null]) {
    const whole = { id: 'other', place, screen: place && screen, icon: ['main', 'more'].includes(place) ? 'M0 0' : null, panel: place === 'task' ? { steps: ['to-do'], order: 1 } : null };
    assert.equal(definePart(whole).from, null, place);
    assert.throws(() => definePart({ ...whole, from: 'list' }), /the part other/, place);
  }
});

/** The entries that the menu draws while `view` is shown, and what each is marked with. */
async function menuAt(view, parts) {
  const ask = async () => ({ ok: true, data: { settings: defaultPreferences('en'), person: '', version: '', project: null } });
  const session = createSession({ ask, parts: [definePart({ id: 'app', commands: ['app.state'] }), ...parts] });
  await session.start();
  await session.show(view);
  // The entries say in this way what they are marked with, one after the other. Nothing else on this page does.
  const marks = [];
  const platform = { ...bundled.drawing.nativePlatform(ask), semantics: (given) => { if (Object.hasOwn(given, 'current')) marks.push(given.current); return {}; } };
  const markup = bundled.drawing.drawTask({ session, parts, screens: {}, platform });
  const entries = [...markup.matchAll(/id="view-(\w+)"/g)].map(([, id]) => id);
  assert.equal(entries.length, marks.length);
  return Object.fromEntries(entries.map((id, i) => [id, marks[i]]));
}

test('the menu has no entry for it, and marks the one it is reached from, which is not the page itself', async () => {
  const parts = [entry('tasks'), entry('other'), taskPart];
  assert.deepEqual(await menuAt('task', parts), { tasks: 'true', other: false });
  assert.deepEqual(await menuAt('tasks', parts), { tasks: true, other: false }, 'said as the page that is shown');
  assert.deepEqual(await menuAt('other', parts), { tasks: false, other: true });
});

test('nothing is marked while the part it is reached from has no page yet', async () => {
  assert.deepEqual(await menuAt('task', [definePart({ id: 'tasks' }), entry('other'), taskPart]), { other: false });
});

test('the pages of the interface have no entry, whichever of them is there already', () => {
  assert.deepEqual(FROM, { task: 'tasks', taskImport: 'tasks', taskStates: 'tasks', analysisWrite: 'tasks', engineCheck: 'workspace', worker: 'workspace', handoffs: 'workspace' });
  for (const [id, from] of Object.entries(FROM)) {
    const part = EVERY_PART.find((one) => one.id === id);
    assert.ok(!VIEWS.includes(id) && !MORE_VIEWS.includes(id), id);
    if (part.place === null) assert.equal(part.screen, null, `${id} is empty until its slice fills it`);
    else assert.deepEqual([part.place, part.from], ['page', from], id);
    for (const words of Object.values(part.words)) assert.ok(!Object.hasOwn(words, `${id}.view`), `${id}: a word of the menu is left`);
  }
  assert.equal(taskPart.place, 'page');
});

test('every page is on one list only, and what it is reached from is on the lists too', () => {
  assert.deepEqual(INNER_VIEWS, inPlace(PARTS, 'page'));
  assert.deepEqual([...VIEWS, ...MORE_VIEWS, ...INNER_VIEWS].sort(), PARTS.filter(({ place }) => ['main', 'more', 'page'].includes(place)).map(({ id }) => id).sort());
  for (const parts of [PARTS, EVERY_PART]) for (const { id, from } of parts.filter(({ place }) => place === 'page')) {
    const reachedFrom = parts.find((one) => one.id === from);
    assert.ok(reachedFrom, `${id}: no part is called ${from}`);
    assert.ok([null, 'main', 'more'].includes(reachedFrom.place), `${id}: ${from} has no entry to mark`);
  }
});
