/** What a person reads on the page of the plugins, drawn without a browser. The plugins of others in it are invented. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { readDelivery } from '../../src/core/delivery-file.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { readPlugins } from '../../src/core/plugin-list.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { PARTS } from '../../src/parts/index.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
let directory;
let drawing;
before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'plugins-page-'));
  const bundle = await rolldown({ input: at('../native/entry.jsx'), platform: 'node', resolve: { alias: { 'react-native': at('../native/react-native.mjs') } }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'entry.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  drawing = await import(pathToFileURL(path.join(directory, 'entry.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

const entry = (id, more = {}) => ({ id, version: '9.0.0', scope: 'user', enabled: true, installPath: '/x', ...more });
const CORE = `${PRODUCT.plugin}@${PRODUCT.marketplace}`;
const ABOUT = { claude: '2.1.358', inProject: false, at: '2026-12-24T20:00:00.000Z' };
const read = (list, more) => ({ ...ABOUT, state: 'read', reason: null, ...readPlugins(list, () => false), ...more });
const unknown = (reason, claude = '2.1.358') => ({ ...ABOUT, claude, state: 'unknown', reason, plugins: [], unreadable: 0 });

async function draw(plugins, language = 'en') {
  const answers = { 'jira.read': { state: 'none' }, 'app.state': { settings: defaultPreferences(language), person: 'maria', version: '0.0.0', project: null }, 'plugins.look': plugins };
  const ask = async (command) => ({ ok: true, data: answers[command] });
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.show('plugins');
  return drawing.draw(session, ask);
}
/** Home on an open project, where the plugin was found like this. */
async function drawHome(emberdoor, language, claude = null) {
  const other = { state: 'found', version: '99.0.0' };
  const answers = { 'jira.read': { state: 'none' }, 'app.state': { settings: defaultPreferences(language), person: 'maria', version: '0.0.0', project: null }, 'project.choose': { name: 'payments', path: '/work/payments' }, 'project.inspect': { claude: claude ?? other, emberdoor, node: other }, 'delivery.read': readDelivery(null) };
  const ask = async (command) => ({ ok: true, data: answers[command] });
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.chooseProject();
  return drawing.draw(session, ask);
}
const wordsOf = (markup) => [...markup.matchAll(/>([^<]+)</g)].map((m) => m[1].replaceAll('&quot;', '"').replaceAll('&#x27;', "'")).join('\n');

test('each plugin has its name, version, state and place, and ours say what is known of a newer one', async () => {
  const page = wordsOf(await draw(read([
    entry(CORE), entry(`${PRODUCT.command}-ops@${PRODUCT.marketplace}`, { version: '0.0.1', enabled: false }),
    entry('formatter@tools', { version: 'unknown', enabled: false }), entry('notes@synced'), entry(`${PRODUCT.command}-dev@${PRODUCT.marketplace}`, { version: '9.1.0' }), entry('other@tools', { scope: 'project', projectPath: '/elsewhere', enabled: false, errors: ['x'] }),
  ])));
  assert.match(page, new RegExp(`${PRODUCT.plugin}\\n[\\s\\S]*?On\\nversion 9\\.0\\.0\\n(?:Update\\n)?From the marketplace “${PRODUCT.marketplace}”\\.[\\s\\S]*?A newer version exists: 9\\.1\\.0 or later\\.`));
  assert.match(page, new RegExp(`${PRODUCT.command}-ops\\n[\\s\\S]*?Off\\nversion 0\\.0\\.1[\\s\\S]*?A newer version exists: 9\\.1\\.0 or later`));
  assert.match(page, /Other plugins: 3[\s\S]*notes[\s\S]*From your claude\.ai account[\s\S]*formatter[\s\S]*Off\nversion not known[\s\S]*other[\s\S]*Only for another folder[\s\S]*found a problem/);
  assert.match(page, new RegExp(`claude plugin marketplace update ${PRODUCT.marketplace}\\nclaude plugin update ${CORE} --scope user`));
  assert.match(page, /\/plugin\nThen open the Marketplaces tab, choose “[^”]+” and turn on auto-update/);
  assert.doesNotMatch(page, /up to date/i, 'the list cannot prove it');
  assert.doesNotMatch(page, /claude plugin (?:disable|enable|uninstall|update) (?:formatter|notes|other)/, 'no command for the plugins of others');
});

test('a plugin has buttons only for ours, and the command to copy stays beside them', async () => {
  const markup = await draw(read([entry(CORE), entry('formatter@tools')]));
  const page = markup.slice(markup.indexOf('id="plugins-newer"'));
  const buttons = [...page.matchAll(/ id="([^"]+)"[^>]*role="button"|role="button"[^>]* id="([^"]+)"/g)].map((m) => m[1] ?? m[2]).filter((id) => id.includes('plugin'));
  assert.deepEqual(buttons, [`plugins-refresh-${PRODUCT.marketplace}`, 'plugins-update-all', 'plugin-commands-0', 'look-for-plugins']);
});

test('without ours, the page says how to install it, and a list with nothing is not "not known"', async () => {
  const page = wordsOf(await draw(read([])));
  assert.match(page, new RegExp(`No ${PRODUCT.name} plugin is installed[\\s\\S]*claude plugin marketplace add [\\w-]+/[\\w-]+\\nclaude plugin install ${CORE}`));
  assert.match(page, /No other plugin is installed/);
  assert.doesNotMatch(page, /Not known/);
});

test('one with our name from elsewhere has a warning, and no command', async () => {
  const page = wordsOf(await draw(read([entry(`${PRODUCT.plugin}@somebody-else`)])));
  assert.match(page, /somebody-else[\s\S]*does not come from its usual marketplace/);
  assert.doesNotMatch(page, /plugin (?:update|disable|uninstall) /);
});

test('the earlier name is read only as something found, with how to change it', async () => {
  for (const language of ['en', 'it']) {
    const page = wordsOf(await draw(read([entry(`${FORMER.plugin}@${FORMER.marketplace}`, { version: '0.3.4' })]), language));
    const update = `claude plugin marketplace update ${FORMER.marketplace}`;
    assert.ok(page.includes(update));
    assert.ok(!page.includes(`plugin update ${FORMER.plugin}`), 'it goes away with the update of its marketplace');
    const remove = `claude plugin uninstall ${FORMER.plugin}@${FORMER.marketplace} --scope user --keep-data`;
    assert.ok(page.includes(remove), 'and how to take it away is said');
    const rest = [update, remove, FORMER.plugin, `“${FORMER.marketplace}”`, `«${FORMER.marketplace}»`].reduce((text, one) => text.replaceAll(one, ''), page);
    assert.doesNotMatch(rest, new RegExp(FORMER.name, 'i'));
  }
});

test('every reason for having no list has its words in both languages, and never looks like an empty list', async () => {
  for (const [language, title, empty] of [['en', /Not known/, /No other plugin|Other plugins/], ['it', /Non noto/, /Nessun altro plugin|Altri plugin/]]) {
    for (const reason of ['no-claude', 'silent', 'cannot-ask', 'refused', 'timeout', 'too-much', 'stopped', 'failed', 'odd']) {
      const page = wordsOf(await draw(unknown(reason, ['no-claude', 'silent'].includes(reason) ? null : '2.1.358'), language));
      assert.match(page, title, reason);
      assert.doesNotMatch(page, empty, reason);
      assert.doesNotMatch(page, /\bplugins\.[a-z]/, reason);
      assert.equal(page.includes('claude plugin list'), reason !== 'no-claude', reason);
      assert.equal(page.includes('2.1.358'), !['no-claude', 'silent'].includes(reason), 'the version that was found is said');
    }
  }
});

const REOPEN = { en: 'If it happens again, quit the app and open it again.', it: 'Se succede ancora, esci dall’app e riaprila.' };
test('only when Claude Code did not answer in time, Plugins and Home say to quit the app and open it again', async () => {
  for (const [language, reopen] of Object.entries(REOPEN)) {
    const plugins = async (reason, claude) => wordsOf(await draw(unknown(reason, claude), language)).includes(reopen);
    assert.deepEqual([await plugins('timeout'), await plugins('timeout', null)], [true, true]);
    for (const reason of ['no-claude', 'silent', 'cannot-ask', 'refused', 'too-much', 'stopped', 'failed', 'odd']) assert.equal(await plugins(reason), false, reason);
    const home = async (emberdoor, claude) => wordsOf(await drawHome(emberdoor, language, claude)).split(reopen).length - 1;
    const late = { state: 'unknown', reason: 'timeout' };
    assert.equal(await home(late), 1);
    assert.equal(await home(late, late), 2, 'each of the two says it');
    for (const reason of ['no-claude', 'no-list', 'cannot-ask', 'stopped']) assert.equal(await home({ state: 'unknown', reason }, { state: 'unknown', reason: 'no-version' }), 0, reason);
  }
});

test('the checks and Connections say it too, and only then', () => {
  for (const [language, reopen] of Object.entries(REOPEN)) {
    const said = PARTS.flatMap(({ words }) => Object.entries(words?.[language] ?? {})).filter(([, text]) => text.includes(reopen)).map(([key]) => key);
    assert.deepEqual(said.sort(), ['connect.why.claude-late', 'doctor.not-run.claude-late', 'project.claude.late']);
  }
});

test('entries that could not be read are counted on the page, in both languages', async () => {
  assert.match(wordsOf(await draw(read([entry(CORE), { id: 'x' }]))), /could not read: 1\./);
  assert.match(wordsOf(await draw(read([entry(CORE), { id: 'x' }], { inProject: true }), 'it')), /non è riuscita a leggere: 1\.[\s\S]*cartella di questo progetto/);
});

test('Home and this page say in both languages that ours is off, or that it is not known, and neither shows it as on', async () => {
  const said = {
    en: { on: ['On', /switched off|did not say whether/], off: ['Off', /switched off for this project/], unknown: ['On or off: not known', /did not say whether it is on/] },
    it: { on: ['Acceso', /spento|non ha indicato se/], off: ['Spento', /spento per questo progetto/], unknown: ['Acceso o spento: non noto', /non ha indicato se è acceso/] },
  };
  for (const language of ['en', 'it']) for (const [state, enabled] of [['on', true], ['off', false], ['unknown', null]]) {
    const [label, sentence] = said[language][state];
    const page = wordsOf(await draw(read([entry(CORE, { enabled: enabled ?? undefined })]), language)).split('\n');
    assert.deepEqual([page.includes(label), page.includes(said[language].on[0])], [true, state === 'on'], `${language} ${state}`);
    const home = wordsOf(await drawHome({ state: 'found', version: '9.0.0', enabled, plugin: PRODUCT.plugin, former: false, marketplace: PRODUCT.marketplace }, language));
    assert.ok(home.includes('9.0.0'), 'the plugin is on the page');
    assert.equal(sentence.test(home), state !== 'on', `Home, ${language} ${state}`);
  }
});

test('of a plugin that is not ours the page says that a newer version is not known, and never that there is none', async () => {
  const page = wordsOf(await draw(read([entry(CORE), entry('formatter@tools'), entry('notes@synced')])));
  // Said once, at the top, beside what looks for newer versions.
  assert.equal([...page.matchAll(/Whether a newer version exists is not known\./g)].length, 1);
  assert.doesNotMatch(page, /up to date|no newer version/i);
});

/** The page after a command, as the computer's side answered it. */
async function drawRun(plugins, answer, language = 'en') {
  const answers = { 'jira.read': { state: 'none' }, 'app.state': { settings: defaultPreferences(language), person: 'maria', version: '0.0.0', project: null }, 'plugins.look': plugins, 'plugins.run': answer };
  const ask = async (command) => ({ ok: true, data: answers[command] });
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.show('plugins');
  await session.runPlugin({ act: 'update-all' });
  return { page: wordsOf(await drawing.draw(session, ask)), status: session.getState().status?.key };
}
const ran = (more) => ({ ran: true, results: [{ command: 'claude plugin update a --json', code: 0, reason: null, output: '' }], notRun: [], found: read([entry(CORE)]), ...more });

test('the status says how the commands ended, and no end but a good one reads as done', async () => {
  for (const [outcome, status] of [[undefined, 'plugins.ran'], ['failed', 'plugins.not-ran'], ['timeout', 'plugins.still-running'], ['cancelled', 'plugins.stopped'], ['part-done', 'plugins.part-done']]) {
    assert.equal((await drawRun(read([entry(CORE)]), ran(outcome && { outcome }))).status, status, String(outcome));
  }
});

test('what was run stays above "not known", and the commands that did not run are listed', async () => {
  const late = await drawRun(read([entry(CORE)]), ran({ outcome: 'timeout', found: unknown('timeout') }));
  assert.ok(late.page.indexOf('What was run') >= 0 && late.page.indexOf('What was run') < late.page.indexOf('Not known'), late.page);
  const stopped = await drawRun(read([entry(CORE)]), ran({ outcome: 'failed', notRun: ['claude plugin update never-run --json'] }));
  assert.match(stopped.page, /These commands did not run:\nclaude plugin update never-run --json/);
});

test('ours installed only for another folder: no command of this one, and the page says where to run them', async () => {
  const foreign = read([entry(CORE, { scope: 'project', projectPath: '/elsewhere' })]);
  const page = wordsOf(await draw(foreign));
  assert.ok(page.includes('installed for another folder: run the command in that folder'), page);
  const old = wordsOf(await draw(read([entry(`${FORMER.plugin}@${FORMER.marketplace}`, { scope: 'project', projectPath: '/elsewhere' })])));
  assert.ok(old.includes('installed for another folder: run the command in that folder'), 'the earlier name too');
  assert.ok(!page.includes(`plugin marketplace update ${PRODUCT.marketplace}`), 'nothing of it is asked for from here');
  assert.equal(page.split(`claude plugin update ${CORE} --scope project`).length - 1, 1, 'only among those of another folder: the commands of the card are closed');
});

// The stand-in draws no `aria-label`: the names of the buttons are looked at in the app (test/e2e/plugins.test.mjs).
const pressable = (markup) => [...markup.matchAll(/<[^>]*role="button"[^>]*>/g)].map(([tag]) => / id="([^"]+)"/.exec(tag)?.[1]);
const named = (name) => `${PRODUCT.command}-${name}@${PRODUCT.marketplace}`;

test('each card has one useful action in sight, or none', async () => {
  const markup = await draw(read([
    entry(CORE, { version: '9.1.0' }), entry(named('aaa'), { enabled: false }), entry(named('bbb'), { version: '9.0.0' }),
    entry(named('ccc'), { version: '9.1.0', scope: 'project', projectPath: '/elsewhere', enabled: false }),
  ], { inProject: true }));
  const cards = markup.slice(0, markup.indexOf('id="plugins-terminal"')).split('role="article"').slice(1).map((card) => [/>(emberdoor-[a-z]+)</.exec(card)[1], pressable(card).filter((id) => !id?.startsWith('plugin-commands-')).map((id) => id.replace(/^plugin-\d+-/, ''))]);
  assert.deepEqual(Object.fromEntries(cards), {
    [PRODUCT.plugin]: [],
    [`${PRODUCT.command}-aaa`]: ['enable'],
    [`${PRODUCT.command}-bbb`]: ['update'],
    [`${PRODUCT.command}-ccc`]: ['install'],
  });
});

test('looking for newer versions stands above the cards, and what is not known is said once', async () => {
  const markup = await draw(read([entry(CORE), entry(named('aaa')), entry('formatter@tools')]));
  assert.ok(markup.indexOf('id="plugins-update-all"') < markup.indexOf('role="article"'), 'above the cards');
  assert.ok(markup.indexOf('role="article"') < markup.indexOf('id="plugins-terminal"'), 'what is done in a terminal stays under them');
  assert.equal(wordsOf(markup).split('Whether a newer version exists is not known.').length - 1, 1);
});

/** What stands above the cards. */
const aboveCards = (markup) => markup.slice(markup.indexOf('id="plugins-newer"'), markup.indexOf('id="plugins-ours"'));

test('what stands above the cards never contradicts them: how many are behind, and of the others that it is not known', async () => {
  const newest = entry(CORE, { version: '9.1.0' });
  for (const [language, list, sentence] of [
    ['en', [newest, entry(named('aaa'))], '1 plugin has a newer version (9.1.0). For the others it is not known: look for it.'],
    ['en', [newest, entry(named('aaa')), entry(named('bbb'))], '2 plugins have a newer version (9.1.0). For the others it is not known: look for it.'],
    ['it', [newest, entry(named('aaa'))], '1 plugin ha una versione più recente (9.1.0). Per gli altri non si sa: cercala.'],
    ['it', [newest, entry(named('aaa')), entry(named('bbb'))], '2 plugin hanno una versione più recente (9.1.0). Per gli altri non si sa: cercala.'],
  ]) {
    const above = wordsOf(aboveCards(await draw(read(list), language)));
    assert.ok(above.includes(sentence), above);
    assert.doesNotMatch(above, /Whether a newer version exists|Non si sa se esiste/);
  }
  assert.match(wordsOf(aboveCards(await draw(read([entry(CORE)])))), /Whether a newer version exists is not known\./);
});

test('a marketplace is looked in for the plugins of today, and not for those with the old name alone', async () => {
  const old = entry(`${FORMER.plugin}@${FORMER.marketplace}`, { version: '0.3.4' });
  const button = (marketplace) => `id="plugins-refresh-${marketplace}"`;
  const both = await draw(read([entry(CORE), old]));
  assert.deepEqual([both.includes(button(PRODUCT.marketplace)), both.includes(button(FORMER.marketplace))], [true, false]);
  const alone = await draw(read([old]));
  assert.ok(!alone.includes('id="plugins-newer"') && !alone.includes(button(FORMER.marketplace)), 'no title with nothing under it');
  assert.ok(alone.includes('id="plugins-old"'), 'what to do is said there');
  // Claude Code keeps the name a marketplace was added with: this is a plugin of today, and its only way to a newer version.
  const kept = await draw(read([entry(`${PRODUCT.plugin}@${FORMER.marketplace}`)]));
  assert.ok(kept.includes(button(FORMER.marketplace)));
});

test('in the Settings, what is behind is one short sentence and a button to where it is updated', async () => {
  for (const [others, sentence] of [[[named('aaa')], '1 plugin has a newer version (9.1.0).'], [[named('aaa'), named('bbb')], '2 plugins have a newer version (9.1.0).'], [[], null]]) {
    const answers = { 'jira.read': { state: 'none' }, 'app.state': { settings: defaultPreferences('en'), person: 'maria', version: '0.0.0', project: null }, 'plugins.look': read([entry(CORE, { version: '9.1.0' }), ...others.map((id) => entry(id))]) };
    const ask = async (command) => ({ ok: true, data: answers[command] });
    const session = createSession({ ask, parts: PARTS });
    await session.start();
    await session.lookForPlugins();
    await session.show('settings');
    const markup = await drawing.draw(session, ask);
    assert.equal(markup.includes('id="up-to-date-update"'), sentence !== null);
    if (sentence) assert.ok(wordsOf(markup).includes(sentence), wordsOf(markup));
  }
});
