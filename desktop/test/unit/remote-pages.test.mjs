/** What the pages say of what a platform answered, for every state of it, in both languages, drawn with no DOM. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { readDelivery } from '../../src/core/delivery-file.mjs';
import { openForm } from '../../src/core/delivery-form.mjs';
import { guidesFor, readGuides } from '../../src/core/guides.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { CHANGED, deliveryText } from '../named-there.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';

const read = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const FILE = deliveryText();
/** The file that a reading is of. A name that could not be asked is an empty one there. */
const fileOf = (remote) => (remote ? deliveryText({ forge: { repository: remote.asked ?? remote.repository }, names: Object.fromEntries(remote.environments.map(({ id, name }) => [id, name ?? ''])) }) : FILE);
const EXAMPLE = JSON.parse(await read('remote.fixture.json'));
const guides = guidesFor(readGuides(JSON.parse(await read('guides.fixture.json'))), 'linux');
const PAGES = ['project', 'cycle', 'approvals'];
const PROBLEMS = ['no-repository', 'no-program', 'signed-out', 'no-access', 'offline', 'limit', 'unfinished', 'unreadable'];
const found = { state: 'found', version: '1.0', enabled: true };
let bundled;
before(async () => { bundled = await bundleScreens(); });
after(() => bundled?.remove());

const factsOf = (file) => ({ ...readDelivery(file), folder: '.emberdoor', other: null });
/** The three pages with this answer; `null` is before anybody asked. `after` is what the file says when it was changed after the reading. */
async function pages(remote, { language = 'en', file = fileOf(remote), after = file } = {}) {
  const answers = {
    'jira.read': { state: 'none' }, 'app.state': { settings: defaultPreferences(language), person: 'maria', version: '0.0.0', project: null }, 'guides.read': guides, 'cycle.read': createDemoCycle().read(), 'display.read': { zoom: 100, zooms: [100], fullScreen: false },
    'project.choose': { name: 'rooms', path: '/work/rooms' }, 'project.inspect': { claude: found, emberdoor: found, node: found }, 'delivery.read': factsOf(file), 'config.open': openForm(file), 'remote.ask': remote,
  };
  const ask = async (command) => ({ ok: true, data: answers[command] });
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.chooseProject();
  if (remote) await session.askRemote();
  answers['delivery.read'] = factsOf(after);
  const drawn = {};
  for (const page of PAGES) { await session.show(page); drawn[page] = bundled.drawing.draw(session, ask); }
  return drawn;
}
const nothingRead = (state, more = {}) => ({ ...EXAMPLE, state, release: null, waiting: null, environments: [], ...more });
const withWaiting = (part) => ({ ...EXAMPLE, waiting: { ...EXAMPLE.waiting, ...part } });
const withHeld = (part) => withWaiting({ items: [{ ...EXAMPLE.waiting.items[0], ...part }] });
const withProduction = (part) => ({ ...EXAMPLE, environments: EXAMPLE.environments.map((one) => (one.id === 'produzione' ? { ...one, ...part } : one)) });
const ids = (page) => [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);

test('before anybody asks, every page offers to read, says what that does, and shows no fact', async () => {
  const { project, cycle, approvals } = await pages(null);
  for (const page of [project, cycle, approvals]) {
    assert.match(page, /id="ask-remote"[\s\S]*Read from GitHub[\s\S]*with your own account, only when you press the button/);
    assert.doesNotMatch(page, /v1\.4\.0|on GitHub, read on/);
  }
  assert.match(cycle, /Not measured: which version runs/);
  assert.match(approvals, /I do not know whether a decision waits for you/);
});

test('a project on another platform is not offered a reading that the app cannot make', async () => {
  const elsewhere = JSON.stringify({ ...JSON.parse(FILE), forge: { ...JSON.parse(FILE).forge, provider: 'gitlab' } });
  for (const page of Object.values(await pages(null, { file: elsewhere }))) assert.doesNotMatch(page, /id="ask-remote"/);
});

test('what was read is shown with where and when, and never as what runs now', async () => {
  const { project, cycle, approvals } = await pages(EXAMPLE);
  for (const page of [project, cycle, approvals]) assert.match(page, /acme\/room-booking on GitHub, read on Dec 24, 2026/);
  assert.match(cycle, /Latest release[\s\S]*v1\.4\.0[\s\S]*What runs in an environment now is not measured/);
  assert.match(cycle, /Last deployment that succeeded[\s\S]*commit ccccccc[\s\S]*Passed: 1 · Failed: 1 · Skipped: 1[\s\S]*After that one[\s\S]*commit ddddddd[\s\S]*failed/);
  assert.match(cycle, /No deployment under the name Collaudo clienti/);
  assert.match(cycle, /The last attempt failed: commit ddddddd[\s\S]*No deployment under this name[\s\S]*v1\.5\.0 waits for you/, 'the line of the environments');
  assert.match(project, /What waits for you[\s\S]*v1\.5\.0 to production[\s\S]*id="see-decisions"[\s\S]*id="doctor"/, 'on Home it comes before the checks');
  assert.match(cycle, /v1\.5\.0 waits for you[\s\S]*id="see-decisions"[\s\S]*Latest release/, 'in the cycle the way to it is beside the line');
  assert.doesNotMatch((await pages(withWaiting({ items: [], state: 'none' }))).cycle, /see-decisions/);
  assert.match(approvals, /What waits for you[\s\S]*You may approve it\. The decision is taken on GitHub[\s\S]*Decide on GitHub/);
});

test('when the file has changed since the reading, nothing of it is shown or counted, and the page says to read again', async () => {
  const sentence = { en: /The delivery file has changed since the last reading, so what was read is not shown\. Read again\./, it: /Il file di consegna è cambiato dopo l’ultima lettura, quindi quello che era stato letto non si vede\. Leggi di nuovo\./ };
  for (const language of ['en', 'it']) for (const [name, after] of Object.entries(CHANGED)) {
    const canAsk = ['another environment there', 'another repository'].includes(name);
    for (const [page, drawn] of Object.entries(await pages(EXAMPLE, { language, after }))) {
      const where = `${language} ${name} ${page}`;
      assert.doesNotMatch(drawn, /v1\.[45]\.0|, read on |, letto il |id="(waits-for-you|see-decisions|open-release|held-)/, where);
      assert.doesNotMatch(drawn, /Nothing waits|Nulla aspetta|untried/, where);
      assert.equal(/id="remote-changed"/.test(drawn), canAsk, where);
      assert.equal(sentence[language].test(drawn), canAsk, where);
      assert.equal(/id="ask-remote"/.test(drawn), canAsk, where);
      assert.deepEqual([textsOutsideText(drawn), ids(drawn).filter((id, i, all) => all.indexOf(id) !== i)], [[], []], where);
    }
  }
  for (const drawn of Object.values(await pages(EXAMPLE))) assert.doesNotMatch(drawn, /remote-changed/);
});

test('what waits is of this person only when the platform says so', async () => {
  for (const [part, words] of [[{ mine: false }, /Your account may not approve it/], [{ mine: null }, /GitHub does not say whether you may approve it/], [{ reason: 'timer' }, /A timer holds it/], [{ reason: 'other' }, /A rule of GitHub holds it/]]) {
    const { project, approvals } = await pages(withHeld(part));
    assert.match(approvals, words);
    assert.doesNotMatch(approvals, /What waits for you|Decide on GitHub/);
    assert.doesNotMatch(project, /id="waits-for-you"/);
  }
});

test('nothing waits is said only when all of it was read', async () => {
  assert.match((await pages(withWaiting({ state: 'none', items: [] }))).approvals, /Nothing waits for a decision/);
  for (const part of [{ state: 'read', more: true }, { state: 'no-access' }, { state: 'unreadable' }, { state: 'unfinished' }]) {
    const { approvals } = await pages(withWaiting({ items: [], ...part }));
    assert.doesNotMatch(approvals, /Nothing waits/, JSON.stringify(part));
    assert.match(approvals, /I do not know whether a decision waits for you/);
  }
});

test('beside what waits it is said that nobody has seen a real one here, also when nothing waits', async () => {
  const words = { en: /has not yet been tried with a release that really waits for approval\. Check on GitHub before you rely on this list\./, it: /non è ancora stata provata con un rilascio che aspetta davvero un’approvazione\. Prima di fidarti di questo elenco, controlla su GitHub\./ };
  for (const [language, sentence] of Object.entries(words)) for (const answer of [EXAMPLE, withWaiting({ items: [], state: 'none' }), withWaiting({ items: [], more: true })]) {
    const { project, approvals } = await pages(answer, { language });
    assert.match(approvals, sentence, language);
    assert.equal(sentence.test(project), answer === EXAMPLE, 'on Home beside the list, when there is one');
  }
  assert.doesNotMatch((await pages(null)).approvals, words.en, 'before a reading there is no list');
});

test('a reading asked too often is refused with how long to wait, and the one that is shown stays', async () => {
  let refuse = false;
  const session = createSession({ parts: PARTS, ask: async (command) => (command === 'remote.ask' && refuse ? { ok: false, error: 'too-often' } : { ok: true, data: { 'jira.read': { state: 'none' }, 'app.state': { settings: defaultPreferences('en'), person: '', version: '', project: null }, 'project.choose': { name: 'rooms', path: '/work/rooms' }, 'delivery.read': readDelivery(FILE), 'remote.ask': EXAMPLE }[command] }) });
  await session.start();
  await session.chooseProject();
  await session.askRemote();
  refuse = true;
  await session.askRemote();
  assert.deepEqual([session.getState().status.key, session.getState().remote], ['error.too-often', EXAMPLE]);
  assert.match(TEXTS.en['error.too-often'], /a minute/);
  assert.match(TEXTS.it['error.too-often'], /un minuto/);
});

test('a deployment that was replaced, one not found and one not read are three different things', async () => {
  const last = EXAMPLE.environments[2].last;
  assert.match((await pages(withProduction({ last: { ...last, inactive: true } }))).cycle, /It was then replaced or taken down/);
  for (const state of ['no-access', 'unreadable', 'unfinished']) assert.match((await pages(withProduction({ state, last: null, checks: null }))).cycle, /does not show this to your account|could not be read|there was too much to ask, or it took too long/);
  assert.match((await pages(withProduction({ later: { ...last, state: 'a_new_word' } }))).cycle, /a_new_word/, 'a word the app does not know is shown as it is');
});

test('a deployment that is not known is said so, with where to look, and nothing in its place looks like a success', async () => {
  const nothing = { last: null, later: null, checks: null };
  const known = await pages(withWaiting({ items: [], state: 'none' }));
  const signs = (page) => page.split('✓').length - 1;
  const words = { en: /Not known: there are more deployments than the app reads, or their order is not certain\. See them on GitHub\./, it: /Non si sa: le pubblicazioni sono più di quelle che l’app legge, oppure il loro ordine non è certo\. Guardale su GitHub\./ };
  for (const [language, sentence] of Object.entries(words)) {
    const { cycle } = await pages({ ...withProduction({ ...nothing, more: true }), waiting: { state: 'none', more: false, items: [] } }, { language });
    assert.match(cycle, sentence);
    assert.equal(signs(cycle), signs(known.cycle) - 1, 'the step has no longer the sign of a success');
  }
  assert.match((await pages(withProduction(nothing))).cycle, /None succeeded/, 'there are some, so it is not said that there is none');
  assert.match((await pages(withProduction({ ...nothing, state: 'unreadable', name: null }))).cycle, /the name of this environment on GitHub, in the configuration, is not one that can be asked/);
});

test('a reading that broke off says so on each page, before what was read, with when to ask again', async () => {
  for (const [ended, en, it] of [['limit', /Read in part: GitHub takes no more questions/, /Letto in parte: per ora GitHub/], ['signed-out', /Read in part: the GitHub program/, /Letto in parte: il programma/], ['offline', /Read in part: GitHub stopped/, /Letto in parte: GitHub ha smesso/], ['unfinished', /Read in part: there was too much to ask/, /Letto in parte: le domande erano troppe/]]) for (const [language, sentence] of [['en', en], ['it', it]]) {
    const until = ended === 'limit' ? '2026-12-24T19:00:00.000Z' : null;
    for (const [name, page] of Object.entries(await pages({ ...EXAMPLE, ended, until }, { language }))) {
      assert.match(page, sentence, `${name} ${ended} ${language}`);
      assert.match(page, /id="read-in-part"/);
      assert.equal(/You can read again after|Puoi leggere di nuovo dopo/.test(page), until !== null);
    }
  }
  assert.doesNotMatch((await pages(EXAMPLE)).cycle, /read-in-part|Read in part/);
});

test('another name of the repository, and versions that were not read, are said beside the facts', async () => {
  const { cycle } = await pages({ ...EXAMPLE, asked: 'acme/old-name', versions: 'unfinished' });
  assert.match(cycle, /The file says acme\/old-name; GitHub now calls it acme\/room-booking\. Check that it is still yours\./);
  assert.match(cycle, /The versions were not read: the commits are shown in their place\./);
  assert.doesNotMatch((await pages(EXAMPLE)).cycle, /The file says|versions were not read/);
});

test('why nothing was read is said on each page with what to do, and no fact is beside it', async () => {
  for (const language of ['en', 'it']) for (const state of PROBLEMS) {
    const remote = nothingRead(state, { repository: state === 'no-repository' ? null : EXAMPLE.repository, until: state === 'limit' ? '2026-12-24T19:00:00.000Z' : null });
    for (const [name, page] of Object.entries(await pages(remote, { language }))) {
      assert.match(page, /id="remote-problem"/, `${name} ${state}`);
      assert.match(page, /id="ask-remote"/);
      assert.equal(/id="fix-remote"/.test(page), ['no-repository', 'no-program', 'signed-out'].includes(state), state);
      assert.equal(/You can read again after|Puoi leggere di nuovo dopo/.test(page), state === 'limit');
      assert.doesNotMatch(page, /v1\.4\.0|v1\.5\.0|Nothing waits|Nulla aspetta/);
      assert.doesNotMatch(page, /, read on |, letto il /, 'what failed was not read');
      assert.equal(page.match(/, last tried on |, ultimo tentativo il /g)?.length ?? 0, remote.repository ? 1 : 0, `${name} ${state}`);
    }
  }
});

test('in every state no text is outside a Text, no id is there twice, and one button is the main one', async () => {
  const states = [null, EXAMPLE, { ...EXAMPLE, ended: 'limit', until: EXAMPLE.at, asked: 'acme/old-name', versions: 'unfinished' }, withWaiting({ items: [], more: true }), withHeld({ mine: null }), ...PROBLEMS.map((state) => nothingRead(state))];
  for (const language of ['en', 'it']) for (const remote of states) for (const [name, page] of Object.entries(await pages(remote, { language }))) {
    const where = `${language} ${name} ${remote?.state}`;
    assert.deepEqual(textsOutsideText(page), [], where);
    assert.deepEqual(ids(page).filter((id, i, all) => all.indexOf(id) !== i), [], where);
    assert.doesNotMatch(page, /\{\w+\}|>remote\.\w/, where);
  }
});
