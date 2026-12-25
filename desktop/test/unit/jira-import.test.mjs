/** Importing from Jira (slices T2 and J2): beside GitHub or alone, through the program of the product, into the real records. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isJiraPlace } from '../../src/core/tasks/jira-task.mjs';
import { createSession } from '../../src/core/session.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { TEXTS } from '../../src/locales/index.mjs';

import { EVERY_PART, ON } from '../../src/parts/index.mjs';
import { commands } from '../../src/parts/taskImport/computer.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { bundleScreens } from '../native/bundle.mjs';
import { answers, issue, JIRA_PLACE, listOf, onJira, withPages } from '../tasks/jira-pages.mjs';

const REPO = 'example/orders';
const github = (more = {}) => () => ({ places: async () => ({ state: 'ok', at: '2026-12-25T09:00:00Z', value: [{ id: REPO, name: REPO, kind: 'issues' }] }), count: async () => ({ recent: 8, all: 20 }), list: async () => { throw new Error('not GitHub'); }, ...more });
const importOf = (it, gh = github()) => it.run(commands(it.given, { platform: gh, jira: () => it.jira }));
const CHOICE = { place: JIRA_PLACE, much: 'recent' };

test('a place is of Jira only when it is a project of a site of Jira Cloud', () => {
  assert.equal(isJiraPlace(JIRA_PLACE), true);
  for (const place of ['example/orders', 'example/orders/projects/3', 'example.atlassian.net/pre', 'jira.example.com/PRE', `${JIRA_PLACE}/x`, `${JIRA_PLACE}\n`, null]) assert.equal(isJiraPlace(place), false, String(place));
});

test('Jira comes first where the project keeps its tasks, and GitHub is still there', withPages({ repository: REPO }, async (it) => {
  const ways = await importOf(it)('taskImport.ways');
  assert.deepEqual(ways.places.map(({ id, kind, provider }) => [id, kind, provider]), [[JIRA_PLACE, 'jira-project', 'jira'], [REPO, 'issues', 'github']]);
  assert.deepEqual([ways.state, ways.failure, ways.many], ['read', null, { recent: 8, all: 20 }]);
}));

test('when one of the two is not read the other one is offered, with why; when none is, the page has the reason', async () => {
  const cases = [
    [{ repository: REPO, list: [] }, 'read', 'plugin-missing', 'plugins'], [{ repository: REPO, signIn: null }, 'read', 'no-key-name', 'connect'],
    [{ list: [] }, 'failed', 'plugin-missing', 'plugins'], [{ faults: { 'GET /myself': answers({}, 401) } }, 'failed', 'key-refused', 'connect'], [{ faults: { 'GET /myself': answers({}, 429) } }, 'failed', 'too-many-requests', null],
  ];
  for (const [options, state, reason, help] of cases) {
    const it = await onJira(options);
    const ways = await importOf(it)('taskImport.ways');
    it.close();
    const { provider, ...told } = state === 'read' ? ways.failure : ways;
    assert.deepEqual([ways.state, provider, told.reason, told.help], [state, 'jira', reason, help], reason);
    if (state === 'read') assert.deepEqual(ways.places.map(({ id }) => id), [REPO]);
  }
  const it = await onJira({ repository: REPO });
  const ways = await importOf(it, github({ places: async () => ({ state: 'not-read', reason: 'program-missing' }) }))('taskImport.ways');
  it.close();
  assert.deepEqual([ways.state, ways.failure, ways.places.length], ['read', { provider: 'github', reason: 'program-missing', help: null }, 1]);
});

test('the tasks of Jira are kept, what was written here stays, and one that was closed since is updated', async () => {
  const lists = { now: [issue(1), issue(2)] };
  const it = await onJira({ faults: { 'GET /search/jql': (res, _a, _r, url) => answers({ isLast: true, issues: url.searchParams.get('jql').includes('statusCategory') ? lists.now : lists.all ?? [] })(res) } });
  const run = importOf(it);
  const first = await run('taskImport.start', CHOICE);
  assert.deepEqual([first.ended, first.counts.new, first.source, first.provider, first.open], ['done', 2, 'jira-project', 'jira', `jira:${JIRA_PLACE}#PRE-1`]);
  const id = `jira:${JIRA_PLACE}#PRE-1`;
  const kept = await it.store.read(id);
  await it.store.save([{ ...kept, fields: { ...kept.fields, title: { read: 'Task 1', base: 'Task 1', mine: 'Mine' } } }]);
  Object.assign(lists, { now: [issue(1)], all: [issue(1), issue(2, 'Done'), issue(9, 'Done')] });
  const second = await run('taskImport.start', CHOICE);
  it.close();
  assert.deepEqual([second.ended, second.counts.new, second.counts.present, second.counts.outside], ['done', 0, 2, 0], 'an updated one is one that was here already');
  assert.equal((await it.store.read(id)).fields.title.mine, 'Mine');
  assert.equal((await it.store.read(`jira:${JIRA_PLACE}#PRE-2`)).fields.state.read, 'Done');
  assert.equal((await it.store.entries()).tasks.length, 2, 'one that was not here and is outside the choice is not added');
});

test('a reading of Jira that is refused says why, and nothing changes', withPages({ faults: { ...listOf(issue(1)), 'GET /myself': answers({}, 401) } }, async (it) => {
  const outcome = await importOf(it)('taskImport.start', CHOICE);
  assert.deepEqual([outcome.ended, outcome.reason, outcome.provider, (await it.store.entries()).tasks], ['failed', 'key-refused', 'jira', []]);
}));

describe('the screens with Jira', { skip: !ON.tasks && 'the switch of the tasks is off' }, () => {
  let bundled;
  before(async () => { bundled = await bundleScreens(); });
  after(() => bundled?.remove());
  const at = '2026-12-25T08:00:00Z';
  const JIRA = { id: JIRA_PLACE, name: 'Bookings', kind: 'jira-project', provider: 'jira', at };
  async function drawn(ways, language = 'en', outcome = null) {
    const replies = { 'app.state': { settings: defaultPreferences(language), person: '', version: '0.0.0', project: null }, 'project.choose': { name: 'orders', path: '/work/orders' }, ...ANSWERS, 'taskImport.ways': ways, 'taskImport.start': outcome };
    const ask = async (command) => ({ ok: true, data: replies[command] });
    const session = createSession({ ask, parts: EVERY_PART });
    await session.start();
    await session.chooseProject();
    await session.show('taskImport');
    if (outcome) await session.startImport();
    const page = bundled.drawing.draw(session, ask);
    assert.deepEqual(Object.keys(TEXTS.en).filter((key) => key.startsWith('taskImport.') && page.includes(`>${key}<`)), []);
    return page;
  }
  const BOTH = { ...ANSWERS['taskImport.ways'], places: [JIRA, ...ANSWERS['taskImport.ways'].places] };

  test('Jira is chosen first, and each sentence is about Jira', async () => {
    const page = await drawn(BOTH);
    assert.match(page, /Bookings, on Jira[\s\S]*Issues of example\/orders[\s\S]*Jira does not say how many[\s\S]*Nothing changes on Jira[\s\S]*reads Jira with your key/);
    assert.doesNotMatch(page, /The gh program/);
    assert.match(await drawn(BOTH, 'it'), /Bookings, su Jira[\s\S]*Portarle qui|Portarle qui[\s\S]*Bookings, su Jira/);
  });
  test('without the plugin GitHub can be read all the same, and a key that is refused has the way to the connections', async () => {
    const missing = await drawn({ ...ANSWERS['taskImport.ways'], failure: { provider: 'jira', reason: 'plugin-missing', help: 'plugins' } }, 'it');
    assert.match(missing, /Su questo computer manca il plugin[\s\S]*GitHub si può leggere lo stesso[\s\S]*Vedi come installarlo/);
    const refused = await drawn({ state: 'failed', provider: 'jira', reason: 'key-refused', help: 'connect' }, 'it');
    assert.match(refused, /Non ho potuto leggere Jira[\s\S]*Jira non riconosce la chiave[\s\S]*elenco vuoto/);
    for (const words of ['né qui né su Jira', 'id="ways-again"', 'Guarda come si collega Jira']) assert.ok(refused.includes(words), words);
  });
  test('what arrived names the tasks by their own key, and the platform', async () => {
    const counts = { new: 1, present: 0, drafts: 0, leftOut: 0, outside: 0, unseen: 0, duplicates: 0, damaged: 1, received: 2 };
    const page = await drawn(BOTH, 'en', { ended: 'part', reason: 'too-many-requests', until: null, counts, damaged: ['PRE-3'], noComments: 1, open: null, canResume: true, source: 'jira-project', provider: 'jira' });
    assert.match(page, /Nothing changed on Jira[\s\S]*Jira takes no more questions/);
    assert.ok(page.includes(': PRE-3.') && !page.includes('#PRE-3'), 'no number sign before a key of Jira');
  });
});
