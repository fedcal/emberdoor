/** The page of the workspace (E-31): what a person reads and presses, and what its figures are asked to move. No browser. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { desk as drawDesk, face, portrait, STATES, TRADES } from '../../../brand/source/figures/index.mjs';
import { emptyPlaces, enter, shownOf } from '../../src/core/engine/places.mjs';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import workspacePart from '../../src/parts/workspace/part.mjs';
import { PALETTE } from '../../src/ui/palette.mjs';
import { PAIRS } from '../../src/ui/theme/room.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const PROJECT = { name: 'orders', path: '/work/orders' };
const TASK = 'github:example/orders#70';
const [ANALYST, DEVELOPER, REVIEWER] = ['emberdoor-pmo:requirements-analyst', 'emberdoor-dev:spring-engineer', 'emberdoor-dev:appsec-reviewer'];
let directory;
let ui;

before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'workspace-page-'));
  const [input, mounted] = [path.join(directory, 'entry.jsx'), path.join(directory, 'mounted.mjs')];
  await writeFile(input, `export { default as Screen } from ${JSON.stringify(at('../../src/parts/workspace/screen.jsx'))};
export * from ${JSON.stringify(at('../../src/ui/figures.jsx'))};
export { Drawing } from ${JSON.stringify(at('../../src/web/drawings.jsx'))};
export { lookFor } from ${JSON.stringify(at('../../src/ui/theme.mjs'))};
export { mount } from ${JSON.stringify(at('../native/mounted.mjs'))};`);
  await writeFile(mounted, `export * from ${JSON.stringify(at('../native/mounted.mjs'))};
export const [useEffect, useWindowDimensions] = ['useEffect', 'useWindowDimensions'].map((name) => () => { throw new Error(name); });`);
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias: { 'react/jsx-runtime': mounted, react: mounted, 'react-native': mounted }, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ui = await import(pathToFileURL(path.join(directory, 'out.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

const nowAt = (ago = 0) => `${new Date(Date.now() - ago).toISOString().slice(0, 19)}Z`;
/** News of one run, all of `ago` milliseconds ago. */
function told(list, ago = 0) {
  const places = list.reduce((before, [kind, more], i) => enter(before, kind.startsWith('seat') ? { v: 1, kind, taskId: TASK, at: nowAt(ago), ...more } : { v: 1, runId: 'r-1', taskId: TASK, seq: i + 1, at: nowAt(ago), kind, ...more }), emptyPlaces());
  return shownOf(places);
}
const starts = (id, agent) => ['worker-started', { worker: { id, run: 1, agent, parent: null } }];
const asks = (id) => ['question', { worker: { id, run: 1 }, question: { id: `q-${id}`, about: 'permission' } }];
const TEAM = [starts('t-1', ANALYST), ['handoff', { worker: { id: 't-1', run: 1 }, handoff: { file: 'docs/tasks/70/analysis.md', valid: true } }], ['worker-ended', { worker: { id: 't-1', run: 1 }, status: 'completed' }], starts('t-2', DEVELOPER), starts('t-3', REVIEWER), asks('t-3')];

const speak = (language) => (key, values = {}) => {
  const texts = { ...TEXTS[language], ...taskPart.words[language], ...workspacePart.words[language] };
  if (!Object.hasOwn(texts, key)) throw new Error(`no text: ${key}`);
  const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  assert.doesNotMatch(said, /\{(?!app)\w+\}|\bundefined\b|\bnull\b/, key);
  return said;
};
const more = (id, place = 'page') => definePart({ id, place, ...(place === 'page' ? { from: 'workspace' } : { icon: 'M0 0' }), screen: async () => ({}), actions: () => (id === 'worker' ? { openWorker: () => {} } : {}) });
const OTHERS = [more('worker'), more('engineCheck'), more('tasks', 'main'), more('talk')];

async function page(answer, { language = 'en', others = OTHERS, state = {}, less = { motion: false }, width = 1280, settings = {} } = {}) {
  const replies = { answer };
  const asked = [];
  const ask = async (command, input) => {
    asked.push([command, input]);
    const data = { 'app.state': { settings: { ...defaultPreferences(language), ...settings }, person: 'maria', version: '1', project: PROJECT }, 'workspace.read': replies.answer, 'settings.change': input, 'task.read': { task: null } }[command];
    return data?.error ? { ok: false, error: data.error } : { ok: true, data };
  };
  const news = {};
  const parts = [workspacePart, taskPart, ...others];
  const session = createSession({ ask, listen: (name, hear) => { news[name] = hear; }, parts: [definePart({ id: 'app', commands: ['app.state'] }), ...parts] });
  await session.start();
  const platform = { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', Drawing: ui.Drawing, useDrawings: () => 'root', useLess: () => less, monospace: 'monospace', focus() {} };
  const value = { platform, t: speak(language), session, parts, get state() { return { example: false, ...session.getState(), ...state }; }, get styles() { return this.look.styles; }, get look() { return ui.lookFor({ dark: false, width, settings: session.getState().settings, less }); }, get colour() { return this.look.colour; }, get moves() { return this.look.moves; }, get theme() { return this.look.theme; }, widthClass: width < 640 ? 'narrow' : 'wide' };
  const screen = ui.mount(ui.Screen, {}, value);
  const figures = () => screen.find((node) => /\bfg-desk\b/.test(node.props?.className ?? '')).map(({ props }) => props);
  const pressed = () => screen.find((node) => node.type === 'Pressable' && node.props.id?.startsWith('open-desk'));
  return { session, screen, words: screen.words, asked, replies, news, figures, pressed, house: () => screen.find((node) => node.props?.ref === 'root')[0], byId: (id) => screen.find((node) => node.props?.id === id)[0] };
}

test('the figures become nodes with every piece and every word of the text, and what no figure has is refused', () => {
  const textOf = (node) => (typeof node === 'string' ? node.replace(/"/g, '&#34;') : `<${node.tag}${Object.entries(node.attributes).map(([name, value]) => ` ${name}="${value}"`).join('')}>${node.children.map(textOf).join('')}</${node.tag}>`);
  const flat = (markup) => markup.replace(/<(\w+)((?:\s+[\w-]+="[^"]*")*)\s*\/>/g, '<$1$2></$1>').replace(/>\s+</g, '><').trim();
  for (const agent of Object.keys(TRADES)) for (const state of Object.keys(STATES)) for (const draw of [drawDesk, face, portrait]) {
    const markup = draw({ agent, word: 'agent', state });
    assert.equal(ui.nodesOf(markup).map(textOf).join(''), flat(markup), `${agent} ${state}`);
  }
  for (const wrong of ['<script></script>', '<g onclick="x"></g>', '<g style="x"></g>', '<a></a>', '<g>', '<g></path>', 'a < b', '<image/>', '<path href="x"/>']) assert.throws(() => ui.nodesOf(wrong), undefined, wrong);
  assert.deepEqual(ui.nodesOf('<g>a &#38; b</g>')[0].children, ['a & b']);
});

test('the house says of each desk who, how and the fact, under a figure with the word "agent"', async () => {
  const { words, figures, house } = await page(told(TEAM));
  assert.equal(figures().length, 3);
  assert.equal(words().match(/^agent$/gm).length, 3);
  assert.match(words(), /Requirements analyst\n✓\nDelivered\ndocs\/tasks\/70\/analysis\.md/);
  assert.match(words(), /Spring engineer\ni\nAt work\nLast news at/);
  assert.match(words(), /Security\nagent\nAppsec reviewer\n!\nWaits for you/, 'security has a room of its own');
  assert.match(words(), /Your desk\nAppsec reviewer: a hand is up[\s\S]*Read and answer/);
  assert.equal(house().props.data.look, 'light');
});

test('every state in both languages, and the two that look the same are told apart in words', async () => {
  const none = [starts('t-1', ANALYST), ['worker-ended', { worker: { id: 't-1', run: 1 }, status: 'completed' }], ['seat-taken', { agent: DEVELOPER }]];
  const english = (await page(told(none))).words();
  assert.match(english, /Has not started\nIs at the desk, and has not started[\s\S]*Just happened/);
  assert.match(english, /Ended\nAt .*, without a document/);
  const endings = ['failed', 'stopped', 'not-known'].map((status) => [starts('t-1', ANALYST), ['worker-ended', { worker: { id: 't-1', run: 1 }, status }]]);
  const cases = [none, TEAM, ...endings, [starts('t-1', null), ['waiting-for-service', { worker: { id: 't-1', run: 1 } }]], [starts('t-1', ANALYST), ['run-ended', { ended: 'program-ended' }]], [starts('t-1', ANALYST), ['run-ended', { ended: 'finished' }]], [starts('t-1', ANALYST), ['run-ended', { ended: 'stopped' }]],
    [starts('t-1', ANALYST), ['handoff', { worker: { id: 't-1', run: 1 }, handoff: { file: 'a.md', valid: false } }]], [['seat-taken', { agent: ANALYST }], ['seat-freed', { agent: ANALYST, because: 'taken-off' }]], [['seat-taken', { agent: ANALYST }], ['seat-freed', { agent: null, because: 'task-ended' }]], []];
  for (const language of ['en', 'it']) for (const view of ['house', 'list']) for (const one of cases) {
    const open = await page(told(one), { language });
    open.session.lookAtWorkspace({ view });
    assert.ok(open.words().length > 0);
  }
});

test('the list says the same as the picture, for six and for forty workers, and each one is reached by keyboard', async () => {
  for (const agents of [[ANALYST, DEVELOPER, REVIEWER, null, ...['technical-writer', 'e2e-engineer']], Object.keys(TRADES).slice(0, 40)]) {
    const answer = told([...agents.map((agent, i) => starts(`t-${i}`, agent && !agent.includes(':') ? `emberdoor-dev:${agent}` : agent)), asks('t-0')]);
    const { session, screen, pressed, words } = await page(answer);
    const facts = (node) => { const all = []; const walk = (one) => { if (one.text !== undefined) all.push(one.text); one.children?.forEach(walk); }; walk(node); return all.filter((text) => text !== 'agent').map((text) => text.trim()); };
    const house = pressed().map((node) => facts(node).join('|')).toSorted();
    assert.equal(house.length, agents.length);
    session.lookAtWorkspace({ view: 'list' });
    const rows = screen.find((node) => node.props?.role === 'row').slice(1).map((node) => { const [who, , sign, state, fact] = facts(node); return [who, sign, state, fact].join('|'); }).toSorted();
    assert.deepEqual(rows, house);
    assert.equal(screen.find((node) => node.type === 'Pressable' && /^Open ./.test(node.props['aria-label'] ?? '')).length, agents.length);
    assert.match(words(), /Department/);
  }
});

test('without news nothing moves: the marks of a figure come from the news of its desk alone', async () => {
  const fresh = (await page(told([starts('t-1', DEVELOPER)]))).figures()[0];
  assert.deepEqual([fresh['data-w'], fresh['data-move'], fresh['data-new'], fresh['data-live']], ['working', 'sit', '', '']);
  assert.ok(Number(fresh['data-since']) > 0);
  const silent = await page(told([starts('t-1', DEVELOPER)], 61_000));
  assert.deepEqual(Object.keys(silent.figures()[0]).filter((name) => /^data-(?:move|new|live|since)$/.test(name)), []);
  assert.match(silent.words(), /Not known\nNo news since/);
  const opened = shownOf(emptyPlaces());
  assert.match((await page(opened)).words(), /The house is dark: nobody is at work[\s\S]*Choose a task/);
});

test('when the program is gone the page does not speak of a long piece of work', async () => {
  const { words } = await page(told([starts('t-1', DEVELOPER), ['run-ended', { ended: 'program-ended' }]]));
  assert.match(words(), /Not known\nHow the work ended is not known[\s\S]*The work broke off/);
  assert.doesNotMatch(words(), /long piece of work/);
});

test('one button stops every movement, as the setting does, and the computer that asks for less needs no button', async () => {
  const open = await page(told(TEAM));
  assert.equal(open.house().props.data.motion, undefined);
  await open.byId('workspace-motion').props.onPress();
  assert.equal(open.session.getState().settings.motion, 'none');
  assert.equal(open.house().props.data.motion, 'none');
  await open.byId('workspace-motion').props.onPress();
  assert.equal(open.session.getState().settings.motion, 'system');
  const less = await page(told(TEAM), { less: { motion: true } });
  assert.equal(less.house().props.data.motion, 'none');
  assert.equal(less.byId('workspace-motion'), undefined);
  const always = await page(told(TEAM), { less: { motion: true }, settings: { motion: 'on' } });
  assert.equal(always.house().props.data.motion, undefined, 'the choice for the app counts more than that of the computer');
  await always.byId('workspace-motion').props.onPress();
  assert.equal(always.session.getState().settings.motion, 'none', 'and what moves can be stopped');
  assert.match(less.words(), /Your computer asks for less motion/);
});

test('another plugin gets no figure of ours, and says so in words', async () => {
  const { figures, words } = await page(told([starts('t-1', 'other:code-reviewer')]));
  assert.equal(figures().length, 0);
  assert.match(words(), /Others\nCode reviewer/);
});

test('news asks for the desks again, a failure keeps those of before, and a way that leads nowhere is not shown', async () => {
  const open = await page(told(TEAM));
  open.replies.answer = { error: 'unexpected' };
  await open.news.workspace();
  assert.match(open.words(), /It was not read again[\s\S]*Requirements analyst/);
  const failed = await page({ error: 'unexpected' });
  assert.match(failed.words(), /Who is at work is not known[\s\S]*Read again[\s\S]*Check the engine/);
  const alone = await page(told(TEAM), { others: [] });
  assert.equal(alone.pressed().length, 0);
  assert.doesNotMatch(alone.words(), /Check the engine|Read and answer|All the passages/);
  assert.equal(workspacePart.count(open.session.getState()), 1);
  assert.deepEqual(workspacePart.heading(open.session.getState()).lead, ['workspace.lead', { working: 1, asking: 1, unknown: 0 }]);
});

test('more tasks are told apart by their key, and can be shown one at a time; in a narrow window there is one column of cards', async () => {
  const [one, two] = [told([starts('t-1', DEVELOPER)]), told([starts('t-1', ANALYST)])];
  const other = two.desks.map((desk) => ({ ...desk, id: 'desk-9', taskId: 'github:example/orders#71' }));
  const open = await page({ desks: [...one.desks, ...other], last: one.last }, { width: 320 });
  assert.match(open.words(), /70: Last news at[\s\S]*71|71: Last news at[\s\S]*70/);
  open.session.lookAtWorkspace({ only: 'github:example/orders#71' });
  assert.equal(open.figures().length, 1);
  open.session.lookAtWorkspace({ only: 'awake' });
  assert.equal(open.figures().length, 2);
});

test('the words on a plate can be read in every theme, and the policy of the page is not loosened', async () => {
  const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [high, low] = [light(a), light(b)].toSorted((x, y) => y - x); return (high + 0.05) / (low + 0.05); };
  for (const [theme, roles] of Object.entries(PALETTE)) for (const [front, back, least] of PAIRS) assert.ok(ratio(roles[front], roles[back]) >= least, `${theme} ${front} on ${back}`);
  assert.doesNotMatch(await readFile(at('../../src/web/drawings.jsx'), 'utf8'), /DOMParser|createPolicy|createContextualFragment|\.style\b/);
});

const PROGRAM = { taskId: TASK, phase: 'analysis', since: null, state: 'running', agents: 'none-yet' };
const programs = (...some) => ({ ...shownOf(emptyPlaces()), programs: some.map((one) => ({ ...PROGRAM, ...one })) });

test('a program at work without an agent is said in words, with its phase and since when, and no house is called dark', async () => {
  const cases = [
    ['en', { since: nowAt(125_000) }, /The program\nClaude Code is working on the analysis, for 2 minutes\. No agent has a desk yet\./],
    ['it', { since: nowAt(125_000) }, /Il programma\nClaude Code sta lavorando all’analisi, da 2 minuti\. Nessun agente è ancora alla sua scrivania\./],
    ['en', { since: nowAt(65_000), phase: 'code' }, /working on the code, for 1 minute\./],
    ['it', { since: nowAt(65_000), phase: 'code' }, /sta lavorando al codice, da 1 minuto\./],
    ['en', { since: nowAt(5_000) }, /for less than a minute\./],
    ['en', { since: nowAt(2 * 3_600_000) }, /working on the analysis, since .*\d/],
    ['en', { agents: 'none-now' }, /No agent is at work now\./],
    ['it', { agents: 'none-now' }, /Nessun agente è al lavoro adesso\./],
    ['en', { state: 'may-still-run', since: '2026-12-25T10:20:00Z' }, /may still be working on the analysis\. It began on Dec 25, 2026, /],
    ['it', { state: 'may-still-run', since: '2026-12-25T10:20:00Z' }, /ancora lavorando all’analisi\. Ha cominciato il 25 dic 2026, /],
    ['en', { state: 'may-still-run', agents: 'some' }, /Claude Code may still be working on the analysis\. Since when is not known\./],
    ['it', { state: 'may-still-run', phase: null, taskId: null }, /Claude Code potrebbe stare ancora lavorando a qualcosa\. Da quando non si sa\./],
  ];
  for (const [language, one, said] of cases) for (const view of ['house', 'list']) {
    const open = await page(programs(one), { language });
    open.session.lookAtWorkspace({ view });
    assert.match(open.words(), said);
    assert.doesNotMatch(open.words(), /house is dark|nobody is at work|casa è spenta/i);
    assert.equal(open.figures().length, 0);
    assert.deepEqual(workspacePart.heading(open.session.getState()).lead, [one.state ? 'workspace.lead.doubt' : 'workspace.lead.program']);
  }
  for (const phase of ['draft', 'analysis', 'analysis-changes', 'tests', 'code', 'documents', 'checks', 'changes', 'prepare-release']) for (const language of ['en', 'it']) assert.ok((await page(programs({ phase }), { language })).words());
});

test('with an agent at work the figure says it, and two programs are told apart by their task', async () => {
  const works = await page({ ...told(TEAM), programs: [{ ...PROGRAM, agents: 'some' }] });
  assert.equal(works.byId('workspace-program'), undefined);
  const two = await page(programs({}, { taskId: 'github:example/orders#71', phase: 'code' }));
  assert.match(two.words(), /70: Claude Code is working on the analysis[\s\S]*71: Claude Code is working on the code/);
  const ended = await page({ ...told(TEAM.slice(0, 3)), programs: [{ ...PROGRAM, agents: 'none-now' }] });
  assert.match(ended.words(), /No agent is at work now/);
  assert.equal(ended.figures().length, 1, 'who has ended keeps the desk');
});

test('a question without a desk looks for the person all the same, and is counted', async () => {
  const open = await page({ ...programs({}), asks: [{ taskId: TASK }] });
  assert.match(open.words(), /Your desk\nThe program has asked something for 70\. The work goes on after your answer\.\nRead and answer/);
  assert.equal(workspacePart.count(open.session.getState()), 1);
  assert.deepEqual(workspacePart.heading(open.session.getState()).lead, ['workspace.lead', { working: 0, asking: 1, unknown: 0 }]);
  assert.match((await page({ ...shownOf(emptyPlaces()), asks: [{ taskId: TASK }] }, { language: 'it' })).words(), /Il programma ha chiesto qualcosa per 70/);
});

test('a document that nobody is named for is told as such, and its desk is not said to have none', async () => {
  const unnamed = (valid) => ['handoff', { handoff: { file: 'docs/a.md', valid } }];
  for (const status of ['completed', 'failed']) {
    const list = [starts('t-1', ANALYST), ['worker-ended', { worker: { id: 't-1', run: 1 }, status }]];
    const { words } = await page(told([...list, unnamed(true)]));
    assert.match(words(), /A document was delivered in this work, and by whom is not known[\s\S]*docs\/a\.md was delivered\. By whom is not known\./);
    assert.doesNotMatch(words(), /without a document/);
    assert.match((await page(told([...list, unnamed(true)]), { language: 'it' })).words(), /da chi non si sa/);
    assert.match((await page(told([...list, unnamed(false)]))).words(), /docs\/a\.md was written, and cannot be verified: it is not delivered/);
  }
});

test('an agent that has delivered and goes on is not said to be nobody', async () => {
  const goesOn = told(TEAM.slice(0, 2));
  assert.deepEqual(goesOn.desks.map(({ state }) => state), ['delivered']);
  const lead = (...agents) => workspacePart.heading({ workspace: { ...goesOn, programs: agents.map((one) => ({ ...PROGRAM, agents: one })) } }).lead;
  assert.deepEqual([lead('some'), lead('none-now', 'some'), lead('none-now')], [['workspace.lead.handed'], ['workspace.lead.handed'], ['workspace.lead.program']]);
  assert.match(speak('en')('workspace.lead.handed'), /has not ended yet/);
  assert.match(speak('it')('workspace.lead.handed'), /non ha ancora finito/);
});

test('when the app could not read the documents of a run it says so, and not that there is none', async () => {
  for (const status of ['completed', 'failed']) {
    const list = [starts('t-1', ANALYST), ['worker-ended', { worker: { id: 't-1', run: 1 }, status }], ['run-ended', { ended: 'finished', unread: true }]];
    const { words } = await page(told(list));
    assert.match(words(), /The app could not read every document of this work/);
    assert.doesNotMatch(words(), /without a document/);
    assert.match((await page(told(list), { language: 'it' })).words(), /L’app non è riuscita a leggere tutti i documenti di questo lavoro/);
  }
});
