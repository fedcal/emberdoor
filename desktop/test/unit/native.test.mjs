/** The screens drawn with no DOM, on a strict stand-in for React Native and with a second adapter. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { readDelivery } from '../../src/core/delivery-file.mjs';
import { closedForm, openForm } from '../../src/core/delivery-form.mjs';
import { reviewOf } from '../../src/core/delivery-review.mjs';
import { readContributors } from '../../src/core/contributors.mjs';
import { guidesFor, readGuides } from '../../src/core/guides.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { CHOICES, defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { INNER_VIEWS, MORE_VIEWS, PARTS, VIEWS } from '../../src/parts/index.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { PLATFORM_PARTS } from '../../src/ui/platform.mjs';
import { ANSWERS as OF_THE_PARTS } from '../allowed/index.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';
import { inKernel } from '../repository.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const guides = guidesFor(readGuides(JSON.parse(await readFile(at('../guides.fixture.json'), 'utf8'))), 'windows');
const EVERY_VIEW = [...VIEWS, ...MORE_VIEWS, ...INNER_VIEWS];
let bundled;
let drawing;

before(async () => {
  bundled = await bundleScreens();
  drawing = bundled.drawing;
});
after(() => bundled?.remove());

const FILE = await readFile(at('../delivery.fixture.json'), 'utf8');
const opened = openForm(FILE);
const cycle = createDemoCycle();
const found = { state: 'found', version: '1.0', enabled: true };
const ANSWERS = {
  ...OF_THE_PARTS,
  'updates.restart': { refused: 'busy' }, 'updates.read': { phase: 'available', version: '0.2.0', notes: { en: 'Faster.', it: 'Più veloce.' }, withdrawn: true, current: '0.1.0', enabled: true, channel: 'beta', asks: { feed: 'feed.example', downloads: 'files.example' } },
  'app.state': { settings: defaultPreferences('en'), person: 'maria', version: '0.0.0', project: null }, 'guides.read': guides, 'about.read': { notices: 'MIT' }, 'log.read': [{ at: '2026-12-24T10:00:00.000Z', operation: 'project.doctor', outcome: 'refused', reason: 'too-old' }], 'contributors.read': readContributors(JSON.parse(await readFile(at('../../src/data/contributors.fixture.json'), 'utf8'))),
  'display.read': { zoom: 100, zooms: [100], fullScreen: false }, 'cycle.read': cycle.read(), 'delivery.read': readDelivery(FILE), 'project.choose': { name: 'payments', path: '/work/payments' }, 'config.open': opened,
 
  'project.inspect': { claude: found, emberdoor: { state: 'found', enabled: false }, node: { state: 'absent' } },
  'project.doctor': { verdict: 'failed', checks: [{ status: 'fail', label: 'one', detail: 'more' }], unparsed: ['odd'] },
  'config.review': { outcome: 'wrong', errors: [{ field: 'environments.0.id', code: 'required' }, { field: 'components', code: 'at-least-one' }, { field: 'tenant', code: 'slug' }, { field: 'tracker.site', code: 'site' }, { field: '', code: 'hidden-secret', line: 7 }], errorsMore: 12 },
};
const ask = async (command, input) => ({ ok: true, data: command === 'settings.change' ? input : ANSWERS[command] });

/** A text that begins as a key does; made from the texts and the parts, so that a new one is looked for too. */
const SHOWN_KEY = new RegExp(`\\b(${[...new Set([...Object.keys(TEXTS.en).map((key) => key.split('.')[0]), ...PARTS.map(({ id }) => id)])].join('|')})\\.[a-z]+[\\w.-]*\\b(?=<)`);

/** What a person reads or hears: the texts, and the names of the controls. */
const readOut = (markup) => [...markup.matchAll(/>([^<]+)</g), ...markup.matchAll(/ aria-label="([^"]*)"/g)].map((m) => m[1]).join('\n');
const EARLIER_NAME = new RegExp(FORMER.name, 'i');

test('there is no DOM here', () => assert.deepEqual([typeof document, typeof window], ['undefined', 'undefined']));

test('every screen can be drawn with React Native alone, empty and full, in both languages', async () => {
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  session.show('approvals');
  await session.openExample();
  const example = drawing.draw(session, ask);
  const look = () => Object.fromEntries([...VIEWS, ...INNER_VIEWS].map((view) => { session.show(view); return [view, drawing.draw(session, ask)]; }));
  const empty = look();
  await session.chooseProject();
  await session.runDoctor();
  await session.reviewForm();
  session.toggleGuide('example');
  const full = look();
  await session.changeSetting('language', 'it');
  const italian = look();
  await session.openExample();
  const italianExample = ['project', 'cycle', 'approvals'].map((view) => { session.show(view); return drawing.draw(session, ask); });
  await session.show('config');
  const locked = drawing.draw(session, ask);
  assert.match(locked, /Stai guardando l’esempio: qui non si cambia nulla\.[\s\S]*Apri il tuo progetto/);
  for (const id of ['review-form', 'write-form']) assert.match(locked, new RegExp(`id="${id}"`), id);
  assert.doesNotMatch(locked, /payments|sviluppo/, 'nothing of the project under the example');
  await session.leaveExample();
  assert.deepEqual([session.getState().example, session.getState().view, session.getState().focus.id], [false, 'config', 'title']);
  session.toggleNotices();
  for (const view of MORE_VIEWS) { await session.show(view); italian[view] = drawing.draw(session, ask); }
  assert.match(italian.contributors, /persone sono inventate[\s\S]*Ha creato Emberdoor[\s\S]*codice, documentazione[\s\S]*Example Person/);
  for (const said of [/Non è affiliato ad Anthropic/, /Creata da federicocalo\.dev/, /MIT/, /feed\.example e, per scaricare, a files\.example[\s\S]*versione 0\.2\.0[\s\S]*ritirata[\s\S]*Più veloce/]) assert.match(italian.about, said);
  for (const page of [empty, full, italian].flatMap(Object.values)) {
    assert.deepEqual(textsOutsideText(page), []);
    assert.doesNotMatch(page, SHOWN_KEY, 'a missing text shows its key');
  }
  for (const page of [example, locked, ...italianExample]) { assert.deepEqual(textsOutsideText(page), []); assert.doesNotMatch(page, SHOWN_KEY); }
  assert.match(example, /Version 1\.8\.0: acceptance to production/);
  for (const page of ['approvals', 'cycle', 'project'].flatMap((view) => [full[view], italian[view]])) assert.doesNotMatch(page, /PAY-|1\.8\.0|Dario Conti/, 'nothing invented under a project');
  assert.match(full.cycle, /sviluppo[\s\S]*collaudo[\s\S]*produzione/i);
  assert.match(full.approvals, /I do not know whether a decision waits for you/);
  assert.match(italian.config, /id="config-errors"[\s\S]*Da correggere: 14[\s\S]*e altri 12/, 'the two that still stand, and those that the window was not given');
  assert.match(italian.approvals, /Approvazioni/);
});

test('the page says what the app does not check, and where a link leads', async () => {
  const promotions = ANSWERS['cycle.read'].promotions.map((p) => (p.page ? { ...p, page: 'https://login.invalid/release' } : p));
  const drawn = async ({ source, marketplace, delivery = ANSWERS['delivery.read'] }) => {
    const answers = { ...ANSWERS, 'cycle.read': { ...ANSWERS['cycle.read'], source, promotions }, 'delivery.read': delivery, 'project.inspect': { ...ANSWERS['project.inspect'], emberdoor: { ...found, marketplace } } };
    const answer = async (command, input) => ({ ok: true, data: command === 'settings.change' ? input : answers[command] });
    const session = createSession({ ask: answer, parts: PARTS });
    await session.start();
    await session.chooseProject();
    session.show('project');
    const project = drawing.draw(session, answer);
    await session.openExample();
    session.show('approvals');
    return { project, approvals: drawing.draw(session, answer) };
  };
  const wrong = await drawn({ source: 'forge', marketplace: 'somebody-else' });
  assert.match(wrong.approvals, /Named approvers\. This app does not check them/);
  assert.match(wrong.approvals, /This page is on login\.invalid, and the repository in your configuration is on github\.com/);
  assert.match(wrong.project, /somebody-else[\s\S]*This is not the usual marketplace of Emberdoor/);
  const right = await drawn({ source: 'forge', marketplace: 'emberdoor', delivery: readDelivery(null) });
  assert.doesNotMatch(right.approvals, /and the repository in your configuration is on/);
  assert.match(right.approvals, /Opens login\.invalid in your browser/);
  assert.match((await drawn({ source: 'demo', marketplace: 'emberdoor' })).approvals, /a page for examples: this release is invented/);
  assert.doesNotMatch(right.project, /not the usual marketplace/);
});

test('a connection says what is written and what is not, and never that it works', async () => {
  const file = JSON.stringify({ ...JSON.parse(FILE), tracker: { provider: 'azure-devops', site: 'https://acme.example', credentials: { token: 'JIRA_READ_TOKEN' } } });
  const [example] = guides.guides.slice(1);
  const answers = { ...ANSWERS, 'guides.read': { ...guides, guides: [{ ...example, id: 'azure-devops' }, example] }, 'config.open': openForm(file) };
  const answer = async (command) => ({ ok: true, data: answers[command] });
  const session = createSession({ ask: answer, parts: PARTS });
  await session.start();
  session.show('connect');
  assert.doesNotMatch(drawing.draw(session, answer), /id="complete-/, 'without a project there is nothing written');
  await session.chooseProject();
  const page = drawing.draw(session, answer);
  assert.match(page, /acme\.example[\s\S]*Variable with the token[\s\S]*JIRA_READ_TOKEN[\s\S]*Still to write[\s\S]*Project on that platform/);
  assert.equal(page.match(/id="complete-/g).length, 1, 'only for a platform that has a place in the configuration');
  assert.doesNotMatch(page, />Connected</);
  assert.doesNotMatch(page, /<x-textinput|role="textbox"/i, 'there is nowhere to type a credential');
});

test('the check of a platform is offered only where the app can make it, and shows its command first', async () => {
  const shared = guidesFor(readGuides(JSON.parse(await readFile(inKernel('data/integrations.json'), 'utf8'))), 'windows');
  const checked = { id: 'github', state: 'not-connected', why: 'check-failed', checkedAt: '2026-12-24T15:00:00.000Z' };
  const answer = async (command) => ({ ok: true, data: { ...ANSWERS, 'guides.read': shared, 'connections.check': checked }[command] });
  const session = createSession({ ask: answer, parts: PARTS });
  await session.start();
  session.show('connect');
  assert.doesNotMatch(drawing.draw(session, answer), /id="check-/, 'the result belongs to an open project');
  await session.chooseProject();
  const before = drawing.draw(session, answer);
  assert.deepEqual([...before.matchAll(/id="check-([a-z]+)"/g)].map((m) => m[1]), ['github', 'gitlab']);
  assert.match(before, /gh auth status[\s\S]*id="check-github"/);
  assert.doesNotMatch(before, /Checked on/);
  await session.checkConnection('github');
  session.toggleGuide('github');
  const after = drawing.draw(session, answer);
  assert.match(after, /The check of the guide did not pass[\s\S]*Checked on Dec 24, 2026/);
  assert.match(after, /id="source-github-paid-0-/, 'a sentence about a plan has its page beside it');
  assert.equal(new Set([...after.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])).size, [...after.matchAll(/ id="([^"]+)"/g)].length, 'no id is there twice');
});

test('the difference is shown before anything is written, with what is lost, and one button to write', async () => {
  const draft = { ...opened.draft, tenant: 'rooms', tracker: { ...opened.draft.tracker, provider: '' } };
  const { review } = reviewOf(FILE, draft);
  const lost = [{ kind: 'field', name: 'tracker.notes' }, { kind: 'comment', name: '// why' }, { kind: 'secret', name: 'forge.token' }];
  const asked = [];
  const answer = async (command, input) => { asked.push(command); return { ok: true, data: command === 'settings.change' ? input : { ...ANSWERS, 'config.review': { outcome: 'shown', review: { ...review, id: 'one', lost } }, 'config.write': { outcome: 'cancelled' } }[command] }; };
  const session = createSession({ ask: answer, parts: PARTS });
  await session.start();
  await session.chooseProject();
  await session.show('config');
  session.setFormField('tenant', 'rooms');
  assert.match(drawing.draw(session, answer), /not in the file yet/);
  await session.reviewForm();
  const page = drawing.draw(session, answer);
  assert.match(page, /tracker\.notes[\s\S]*\/\/ why[\s\S]*forge\.token[\s\S]*change it on its platform/);
  assert.match(page, /Lines taken out[\s\S]*room-booking[\s\S]*Lines added[\s\S]*rooms/);
  assert.match(page, /id="write-form"[\s\S]*id="close-review"/);
  assert.match(page, /Not checked/);
  assert.doesNotMatch(page, /<x-textinput|id="review-form"/i, 'the form is not beside the difference');
  assert.deepEqual(textsOutsideText(page), []);
  assert.ok(!asked.includes('config.write'));
  session.closeReview();
  assert.match(drawing.draw(session, answer), /id="review-form"/);
  assert.equal(session.getState().form.draft.tenant, 'rooms', 'what was typed is still there');
});

test('every item of a list has its own fields, and no id is there twice', async () => {
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.chooseProject();
  await session.show('config');
  for (const list of ['chat', 'environments.0.approvers', 'environments.1.approvers']) session.addFormItem(list);
  const page = drawing.draw(session, ask);
  for (const id of ['item-environments.1', 'environments.1.url-label', 'environments.1.url', 'chat.0.channel', 'environments.1.approvers.0.accountId']) assert.ok(page.includes(`id="${id}"`), id);
  const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});

test('what the command line says of the file, and that it was not asked, has its words in both languages', async () => {
  const reasons = ['no-check', 'no-file', 'could-not-measure', 'emberdoor', 'claude-late', 'cannot-ask', 'disabled', 'state-unknown', 'other-marketplace', 'too-old', 'node', 'node-old', 'timeout', 'too-much', 'stopped', 'failed'];
  const checks = [{ verdict: 'ready', reason: null, count: 0 }, { verdict: 'findings', reason: null, count: 3 }, ...reasons.map((reason) => ({ verdict: 'not-checked', reason, count: 0 }))];
  for (const language of ['en', 'it']) for (const check of checks) {
    const answers = { ...ANSWERS, 'config.check': check, 'app.state': { ...ANSWERS['app.state'], settings: defaultPreferences(language) } };
    const answer = async (command) => ({ ok: true, data: answers[command] });
    const session = createSession({ ask: answer, parts: PARTS });
    await session.start();
    await session.chooseProject();
    await session.show('config');
    assert.doesNotMatch(drawing.draw(session, answer), /Checked:|Controllato:/, 'nothing is said before it is asked');
    await session.checkForm();
    const page = drawing.draw(session, answer);
    assert.doesNotMatch(page, SHOWN_KEY);
    assert.match(page, check.verdict === 'ready' ? /Checked: the command line found nothing|Controllato: per la riga/ : check.verdict === 'findings' ? /to add: 3|da aggiungere: 3/ : /id="check-form"/);
    const labels = page.match(/>(?:Not checked|Non verificato)</g).length;
    assert.equal(labels, check.verdict === 'not-checked' ? 2 : 1, `${check.verdict} ${check.reason}`);
    if (check.verdict === 'not-checked') assert.doesNotMatch(page, />(?:Checked|Controllato):/, `${check.reason} is no result`);
  }
});

test('the names a team gives to its environments, stages and tests are shown as they are', async () => {
  const { promotions: [first] } = ANSWERS['cycle.read'];
  const own = { source: 'forge', tasks: [{ id: 'T-1', title: 'one', assignee: 'x', stage: 'security-review' }], promotions: [{ ...first, from: 'pre-production', to: 'live-eu', evidence: [{ kind: 'load', result: 'passed' }, { kind: 'chaos', result: 'half-done' }] }] };
  const answer = async (command, input) => ({ ok: true, data: command === 'settings.change' ? input : { ...ANSWERS, 'cycle.read': own }[command] });
  const session = createSession({ ask: answer, parts: PARTS });
  await session.start();
  await session.openExample();
  const page = ['approvals', 'cycle', 'project'].map((view) => { session.show(view); return drawing.draw(session, answer); }).join('');
  for (const name of ['pre-production', 'live-eu', 'security-review', 'load', 'chaos', 'half-done']) assert.match(page, new RegExp(`\\b${name}\\b`), name);
  assert.doesNotMatch(page, /\b(?:environment|stage|evidence|approvals|cycle)\.[a-z]/);
});

test('every state that a page can be in has its words, in both languages', async () => {
  const drawn = [];
  const states = [
    ...['absent', 'gone', 'unreadable', 'newer'].map((state) => ({ 'delivery.read': { ...readDelivery(null), state } })),
    { 'delivery.read': { ...ANSWERS['delivery.read'], pages: [], environments: ['development', 'other', 'their-own'].map((role) => ({ id: role, name: role, role, approval: 'ticket', url: 'https://xn--gthub-n2e.com/', opens: true, unusual: true })) } },
    { 'delivery.read': { ...ANSWERS['delivery.read'], environments: [] } },
    ...['absent', 'newer', 'failed'].map((state) => ({ 'config.open': state === 'absent' ? openForm(null) : closedForm(state) })),
    ...['syntax', 'twice', 'shape', 'schema', 'text', 'size', 'link'].map((code) => ({ 'config.open': closedForm('unreadable', { code, line: 3, field: 'forge' }) })),
    ...[{ comments: 2, strict: false }, { strict: false }, { kept: ['images', 'notes'] }].map((more) => ({ 'config.open': { ...opened, ...more } })),
    ...['passed', 'failed', 'not-measured', 'unreadable'].map((verdict) => ({ 'project.inspect': { claude: found, emberdoor: found, node: found }, 'project.doctor': { verdict, checks: ['ok', 'fail', 'cnm', 'note'].map((status) => ({ status, label: status, detail: '' })), unparsed: [], examined: { folder: '/work/above', here: false } } })),
    ...[['not-set-up', 'new'], ['failed', 'again']].map(([verdict, setUp]) => ({ 'project.inspect': { claude: found, emberdoor: found, node: found }, 'project.doctor': { verdict, setUp, checks: [], unparsed: [], examined: { folder: '/work/above', here: false } } })),
    { 'project.doctor': { verdict: 'passed', checks: [], unparsed: [], examined: null, at: '2026-12-24T10:00:00.000Z' } },
    ...['disabled', 'state-unknown', 'other-marketplace'].map((reason) => ({ 'project.doctor': { verdict: 'not-run', reason, checks: [], unparsed: [], examined: null } })),
    { 'project.doctor': { verdict: 'not-run', reason: 'too-old', checks: [], unparsed: [] }, 'project.inspect': { claude: { state: 'absent' }, emberdoor: { state: 'unknown' }, node: { state: 'old', version: '18.0.0' } } },
    { 'project.inspect': { claude: { state: 'unknown' }, emberdoor: { state: 'absent' }, node: { state: 'unknown' } } },
    { 'project.inspect': { claude: { state: 'found', version: '1.0' }, emberdoor: { state: 'unknown', reason: 'cannot-ask' }, node: found } },
    { 'guides.read': null, 'contributors.read': null, 'about.read': null },
    ...['idle', 'checking', 'current', 'downloading', 'ready', 'downloaded'].map((phase) => ({ 'updates.read': { ...ANSWERS['updates.read'], phase, asOf: '2027-01-02T00:00:00.000Z' } })),
    ...[['off', 'no-key'], ['failed', 'offline'], ['blocked', 'read-only']].map(([phase, reason]) => ({ 'updates.read': { ...ANSWERS['updates.read'], phase, reason, notes: null } })),
  ];
  for (const language of ['en', 'it']) for (const more of states) {
    const answers = { ...ANSWERS, ...more, 'app.state': { ...ANSWERS['app.state'], settings: defaultPreferences(language) } };
    const answer = async (command) => ({ ok: true, data: answers[command] });
    const session = createSession({ ask: answer, parts: PARTS });
    await session.start();
    await session.chooseProject();
    await session.runDoctor();
    await session.restartToUpdate();
    for (const view of EVERY_VIEW) { await session.show(view); drawn.push(drawing.draw(session, answer)); }
    assert.doesNotMatch(readOut(drawn.slice(-EVERY_VIEW.length).join('')), EARLIER_NAME);
  }
  assert.equal(drawn.length, 2 * states.length * EVERY_VIEW.length);
  assert.match(drawn.join(), /their-own/);
  assert.match(drawn.join(), /has letters that can look like others/);
  assert.match(drawn.join(), /All checks passed, but on another folder: \/work\/above\./);
});

test('the earlier name is read only for what was found under it, with how to update', async () => {
  const earlier = { state: 'found', version: '0.3.4', enabled: true, plugin: FORMER.plugin, former: true, marketplace: FORMER.marketplace };
  const updated = { state: 'found', version: '0.3.5', enabled: true, plugin: PRODUCT.plugin, former: false, marketplace: FORMER.marketplace };
  const update = `claude plugin marketplace update ${FORMER.marketplace}`;
  const pages = async (language, plugin, folder, other) => {
    const answers = { ...ANSWERS, 'project.inspect': { claude: found, emberdoor: plugin, node: found }, 'delivery.read': { ...ANSWERS['delivery.read'], folder, other }, 'config.open': { ...opened, folder, other }, 'app.state': { ...ANSWERS['app.state'], settings: defaultPreferences(language) } };
    const answer = async (command) => ({ ok: true, data: answers[command] });
    const session = createSession({ ask: answer, parts: PARTS });
    await session.start();
    await session.chooseProject();
    const drawn = {};
    for (const view of EVERY_VIEW) { await session.show(view); drawn[view] = readOut(drawing.draw(session, answer)); }
    return drawn;
  };
  const all = (drawn) => Object.values(drawn).join('\n');
  for (const language of ['en', 'it']) {
    const old = await pages(language, earlier, FORMER.folder, null);
    assert.ok(old.project.includes(update) && old.project.includes(FORMER.plugin), 'what is there, and how to update it');
    assert.ok(old.config.includes(`${FORMER.folder}/delivery.json`) && old.cycle.includes(`${FORMER.folder}/delivery.json`), 'the folder that the project has');
    const rest = [update, FORMER.plugin, FORMER.folder, `“${FORMER.marketplace}”`, `«${FORMER.marketplace}»`].reduce((text, one) => text.replaceAll(one, ''), all(old));
    assert.doesNotMatch(rest, EARLIER_NAME, `${language}: only as something found`);
    assert.doesNotMatch(all(await pages(language, updated, PRODUCT.folder, null)), EARLIER_NAME, `${language}: an updated plugin, still in the marketplace it was added with`);
    const { project: strange } = await pages(language, { ...earlier, marketplace: PRODUCT.marketplace }, FORMER.folder, null);
    assert.match(strange, /not the usual marketplace|Non è il marketplace abituale/, 'the checks refuse this pair, so the page warns about it');
    assert.ok(!strange.includes(update), 'an update from there would not be ours');
    const both = await pages(language, updated, PRODUCT.folder, FORMER.folder);
    for (const view of ['config', 'cycle']) assert.match(both[view], new RegExp(`delivery\\.json (?:in|anche in) \\${FORMER.folder}\\b[^\\n]*(?:not read|Non viene letto)`), view);
  }
  const none = { ...openForm(null), folder: PRODUCT.folder, other: FORMER.folder };
  const answer = async (command) => ({ ok: true, data: { ...ANSWERS, 'config.open': none, 'delivery.read': { ...readDelivery(null), folder: PRODUCT.folder, other: FORMER.folder } }[command] });
  const session = createSession({ ask: answer, parts: PARTS });
  await session.start();
  await session.chooseProject();
  await session.show('config');
  const page = readOut(drawing.draw(session, answer));
  assert.ok(page.includes(`There is one in ${FORMER.folder}, and nobody reads it`));
  assert.doesNotMatch(page, /does not have the file yet/, 'this is no first start');
});

test('what could not be read is said, and nothing goes on working for ever', async () => {
  let broken = true;
  const answer = async (command) => (broken && ['delivery.read', 'config.open'].includes(command) ? { ok: false, error: 'unexpected' } : ask(command));
  const session = createSession({ ask: answer, parts: PARTS });
  await session.start();
  await session.chooseProject();
  const page = async (view) => { await session.show(view); return drawing.draw(session, answer); };
  assert.match(await page('approvals'), /could not be read/);
  assert.match(await page('config'), /disk did not answer[\s\S]*id="load-form"/);
  broken = false;
  await session.loadForm();
  assert.match(await page('config'), /id="review-form"/);
  assert.doesNotMatch(await page('approvals'), /could not be read/);
});

test('a folder that is gone has no form to fill, and what was typed before stays in sight', async () => {
  let there = false;
  const answer = async (command) => ({ ok: true, data: command === 'delivery.read' && !there ? { ...readDelivery(null), state: 'gone' } : command === 'config.open' ? openForm(null) : ANSWERS[command] });
  const session = createSession({ ask: answer, parts: PARTS });
  await session.start();
  await session.chooseProject();
  const page = async () => { await session.show('config'); return drawing.draw(session, answer); };
  await session.show('connect');
  const connections = readOut(drawing.draw(session, answer));
  assert.match(connections, /folder of this project cannot be reached/);
  assert.doesNotMatch(connections, /does not name this platform/, 'nobody read that');
  const gone = await page();
  assert.match(gone, /folder of this project cannot be reached[\s\S]*id="load-form"/);
  assert.doesNotMatch(gone, /id="review-form"|does not have the file yet/);
  there = true;
  await session.loadForm();
  assert.match(drawing.draw(session, answer), /does not have the file yet[\s\S]*id="review-form"/);
  session.setFormField('tenant', 'payments');
  there = false;
  const typed = await page();
  assert.match(typed, /folder of this project cannot be reached/);
  assert.match(typed, /id="tenant"[\s\S]*What you changed here is not in the file yet/);
  assert.equal(session.getState().form.draft.tenant, 'payments');
  assert.doesNotMatch(typed, /does not have the file yet/);
});

test('every page can be drawn at every width, theme, density and look, with a wait and with none', async () => {
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.chooseProject();
  const { size, less } = drawing;
  const before = { size: { ...size }, less: { ...less } };
  try {
    for (const width of [480, 960, 1280, 1920]) for (const theme of ['light', 'dark']) for (const density of CHOICES.density) for (const plain of [false, true]) {
      Object.assign(size, { width });
      Object.assign(less, { transparency: plain, contrast: plain && theme === 'light' });
      await session.changeSetting('theme', theme);
      await session.changeSetting('density', density);
      for (const view of EVERY_VIEW) {
        await session.show(view);
        const page = drawing.draw(session, ask);
        assert.deepEqual(textsOutsideText(page), []);
        assert.equal(page.includes('id="open-menu"'), width < 640, `${view} at ${width}`);
        assert.equal(page.includes(`id="view-${view}"`), width >= 640 && !INNER_VIEWS.includes(view), `${view} at ${width}`);
      }
    }
  } finally { Object.assign(size, before.size); Object.assign(less, before.less); }
});

test('the stand-in is strict', () => {
  for (const props of [{ className: 'x' }, { 'aria-current': 'page' }, { dataSet: {} }, { onClick() {} }, { role: 'paragraph' }, { style: { display: 'grid' } }, { style: { position: 'sticky' } }, { style: { color: 'red' } }, { style: { padding: '1rem' } }, { style: { backgroundColor: 'var(--x)' } }, { style: { boxShadow: [] } }, { style: { boxShadow: [{ size: 1 }] } }]) {
    assert.throws(() => drawing.drawWrong(props), undefined, JSON.stringify(props));
  }
  assert.deepEqual(textsOutsideText(drawing.drawRaw('loose')), ['loose']);
});

test('both adapters have every part, and no other', async () => {
  const web = await readFile(at('../../src/web/platform.jsx'), 'utf8');
  const body = /export const platform = Object\.freeze\(\{([\s\S]*?)\n\}\);/.exec(web)[1];
  assert.deepEqual([...body.matchAll(/^ {2}(\w+)/gm)].map((m) => m[1]).sort(), [...PLATFORM_PARTS].sort());
  assert.deepEqual(Object.keys(drawing.nativePlatform(ask)).sort(), [...PLATFORM_PARTS].sort());
});
