/** The screens drawn with no DOM, on a strict stand-in for React Native and with a second adapter. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { emptyConfig } from '../../src/core/config.mjs';
import { readContributors } from '../../src/core/contributors.mjs';
import { guidesFor, readGuides } from '../../src/core/guides.mjs';
import { PLATFORM_LIMITS } from '../../src/core/platform-limits.mjs';
import { createSession, MORE_VIEWS, VIEWS } from '../../src/core/session.mjs';
import { PLATFORM_PARTS } from '../../src/ui/platform.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const guides = guidesFor(readGuides(JSON.parse(await readFile(at('../../src/data/guides.fixture.json'), 'utf8'))), 'windows');
let directory;
let drawing;

before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'foundry-native-'));
  const bundle = await rolldown({ input: at('../native/entry.jsx'), platform: 'node', resolve: { alias: { 'react-native': at('../native/react-native.mjs') } }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'entry.mjs'), format: 'esm' });
  await bundle.close();
  drawing = await import(pathToFileURL(path.join(directory, 'entry.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

const cycle = createDemoCycle();
const found = { state: 'found', version: '1.0', enabled: true };
const ANSWERS = {
  'app.state': { settings: { language: 'en', theme: 'system' }, person: 'maria', project: null }, 'limits.read': PLATFORM_LIMITS, 'guides.read': guides, 'about.read': { notices: 'MIT' }, 'log.read': [{ at: '2026-12-24T10:00:00.000Z', operation: 'project.doctor', outcome: 'refused', reason: 'too-old' }], 'contributors.read': readContributors(JSON.parse(await readFile(at('../../src/data/contributors.fixture.json'), 'utf8'))),
  'cycle.read': cycle.read(), 'project.choose': { name: 'payments', path: '/work/payments' }, 'config.load': { state: 'unreadable', config: { ...emptyConfig(), approvers: [{ name: '', contact: '' }] } },
  'project.inspect': { claude: found, foundry: { state: 'found', enabled: false }, node: { state: 'absent' } },
  'project.doctor': { verdict: 'failed', checks: [{ status: 'fail', label: 'one', detail: 'more' }], unparsed: ['odd'] },
  'config.save': { errors: [{ field: 'approvers.0.name', code: 'required' }, { field: 'approvers', code: 'approver-needed' }, { field: 'tenant.id', code: 'slug' }] },
};
const ask = async (command, input) => ({ ok: true, data: command === 'settings.change' ? input : ANSWERS[command] });

/** React Native stops the app when a text is outside a Text. */
function textsOutsideText(markup) {
  const open = [];
  const found = [];
  for (const [, closing, tag, text] of markup.matchAll(/<(\/?)([\w-]+)[^>]*>([^<]*)/g)) {
    if (closing) open.pop(); else open.push(tag);
    if (text !== '' && open.at(-1) !== 'x-text') found.push(text);
  }
  return found;
}

test('there is no DOM here', () => assert.deepEqual([typeof document, typeof window], ['undefined', 'undefined']));

test('every screen can be drawn with React Native alone, empty and full, in both languages', async () => {
  const session = createSession(ask);
  await session.start();
  const look = () => VIEWS.map((view) => { session.show(view); return drawing.draw(session, ask); });
  const pages = [...look()];
  await session.chooseProject();
  await session.runDoctor();
  await session.save();
  session.toggleGuide('example');
  pages.push(...look());
  await session.changeSetting('language', 'it');
  pages.push(...look());
  session.toggleNotices();
  for (const view of MORE_VIEWS) { await session.show(view); pages.push(drawing.draw(session, ask)); }
  assert.match(pages.at(-2), /persone sono inventate[\s\S]*Ha creato Foundry[\s\S]*codice, documentazione[\s\S]*Example Person/);
  assert.match(pages.at(-1), /Non è affiliato ad Anthropic[\s\S]*Creata da federicocalo\.dev[\s\S]*MIT/);
  for (const page of pages) {
    assert.deepEqual(textsOutsideText(page), []);
    assert.doesNotMatch(page, /\b(app|project|connect|config|approvals|doctor|invalid|error|limit|about|contributors|log|zoom|screen)\.[a-z]+[\w.-]*\b(?=<)/, 'a missing text shows its key');
  }
  assert.match(pages[7], /Version 1\.8\.0: acceptance to production/);
  assert.match(pages[10], /id="config-errors"/);
  assert.match(pages[11], /Approvazioni/);
});

test('the page says what the app does not check, and where a link leads', async () => {
  const promotions = ANSWERS['cycle.read'].promotions.map((p) => (p.page ? { ...p, page: 'https://login.invalid/release' } : p));
  const config = { ...emptyConfig(), tools: { ...emptyConfig().tools, repository: { url: 'https://github.com/acme/pay', credential: { store: '', name: '' } } } };
  const drawn = async ({ source, marketplace, repository = config }) => {
    const answers = { ...ANSWERS, 'cycle.read': { ...ANSWERS['cycle.read'], source, promotions }, 'config.load': { state: 'saved', config: repository }, 'project.inspect': { ...ANSWERS['project.inspect'], foundry: { ...found, marketplace } } };
    const answer = async (command, input) => ({ ok: true, data: command === 'settings.change' ? input : answers[command] });
    const session = createSession(answer);
    await session.start();
    await session.chooseProject();
    return Object.fromEntries(['project', 'approvals'].map((view) => { session.show(view); return [view, drawing.draw(session, answer)]; }));
  };
  const wrong = await drawn({ source: 'forge', marketplace: 'somebody-else' });
  assert.match(wrong.approvals, /Named approvers\. This app does not check them/);
  assert.match(wrong.approvals, /This page is on login\.invalid, and the repository in your configuration is on github\.com/);
  assert.match(wrong.project, /somebody-else[\s\S]*This is not the usual marketplace of Foundry/);
  const right = await drawn({ source: 'forge', marketplace: 'foundry', repository: { ...config, tools: { ...config.tools, repository: { url: 'https://login.invalid/acme', credential: { store: '', name: '' } } } } });
  assert.doesNotMatch(right.approvals, /and the repository in your configuration is on/);
  assert.match(right.approvals, /Opens login\.invalid in your browser/);
  assert.match((await drawn({ source: 'demo', marketplace: 'foundry' })).approvals, /a page for examples: this release is invented/);
  assert.doesNotMatch(right.project, /not the usual marketplace/);
});

test('the stand-in is strict', () => {
  for (const props of [{ className: 'x' }, { 'aria-current': 'page' }, { dataSet: {} }, { onClick() {} }, { role: 'paragraph' }, { style: { display: 'grid' } }, { style: { position: 'sticky' } }, { style: { color: 'red' } }, { style: { padding: '1rem' } }, { style: { backgroundColor: 'var(--x)' } }]) {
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
