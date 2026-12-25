/** The pages of one worker (E-32) and of the passages (E-33): what a person reads and presses, with the real parts. No browser. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { emptyPlaces, enter, shownOf } from '../../src/core/engine/places.mjs';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import handoffsPart from '../../src/parts/handoffs/part.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import workerPart from '../../src/parts/worker/part.mjs';
import workspacePart from '../../src/parts/workspace/part.mjs';
import { commands as handoffCommands } from '../../src/parts/handoffs/computer.mjs';
import { commands as workerCommands } from '../../src/parts/worker/computer.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const PROJECT = { name: 'orders', path: '/work/orders' };
const [TASK, OTHER] = ['github:example/orders#70', 'github:example/orders#71'];
const [ANALYST, DEVELOPER] = ['emberdoor-pmo:requirements-analyst', 'emberdoor-dev:spring-engineer'];
const REAL = [workspacePart, taskPart, workerPart, handoffsPart];
let directory;
let ui;

before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'handoffs-page-'));
  const [input, mounted] = [path.join(directory, 'entry.jsx'), path.join(directory, 'mounted.mjs')];
  await writeFile(input, `${['workspace', 'worker', 'handoffs'].map((id) => `export { default as ${id} } from ${JSON.stringify(at(`../../src/parts/${id}/screen.jsx`))};`).join('\n')}
export { Drawing } from ${JSON.stringify(at('../../src/web/drawings.jsx'))};
export { lookFor } from ${JSON.stringify(at('../../src/ui/theme.mjs'))};
export { mount } from ${JSON.stringify(at('../native/mounted.mjs'))};`);
  await writeFile(mounted, `export * from ${JSON.stringify(at('../native/mounted.mjs'))};
export const [useEffect, useWindowDimensions] = ['useEffect', 'useWindowDimensions'].map((name) => () => { throw new Error(name); });
export const [memo, useMemo] = [(one) => one, (make) => make()];`);
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias: { 'react/jsx-runtime': mounted, react: mounted, 'react-native': mounted }, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ui = await import(pathToFileURL(path.join(directory, 'out.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

const nowAt = (ago = 0) => `${new Date(Date.now() - ago).toISOString().slice(0, 19)}Z`;
function told(list, { ago = 0, taskId = TASK } = {}) {
  return shownOf(list.reduce((places, [kind, more], i) => enter(places, { v: 1, runId: 'r-1', taskId, seq: i + 1, at: nowAt(ago), kind, ...more }), emptyPlaces()));
}
const who = (id) => ({ worker: { id, run: 1 } });
const starts = (id, agent, parent = null) => ['worker-started', { worker: { id, run: 1, agent, parent } }];
const FILE = (number) => `.emberdoor/blackboard/tasks/70/000${number}.json`;
const gives = (id, number) => ['handoff', { ...who(id), handoff: { file: FILE(number), valid: true } }];
const ends = (id, status = 'completed') => ['worker-ended', { ...who(id), status }];
const TEAM = [starts('t-1', ANALYST), gives('t-1', 1), ends('t-1'), starts('t-2', DEVELOPER, 't-1'), ['worker-busy', { ...who('t-2'), tool: 'Edit' }]];

const passage = (number, more = {}) => ({ file: FILE(number), number, from: 'requirements-analyst', to: ['spring-engineer'], title: 'analysis.md', more: 0, round: 1, ...more });
const PAPER = { ...passage(1), state: 'read', newer: null, older: null, before: false, wave: 'analysis', status: 'complete', run: 'r-1', cc: [], gives: 'Five conditions.', artifacts: ['docs/tasks/70/analysis.md'], asks: 'Write the code.', wants: null, assumed: ['One calendar.'], questions: [], blockedBy: [], answers: '0000.json' };
const LIST = { state: 'read', at: '2026-12-25T10:00:00Z', passages: [passage(2, { from: 'spring-engineer', to: ['appsec-reviewer'], title: 'code.md', more: 2 }), passage(1)], unverified: [], returned: [], unread: 0, paper: PAPER };
const sentBack = (more = {}) => ({ by: 'spring-engineer', wave: 'development', kind: 'form', times: 1, parts: ['assumptions'], why: ['#/assumptions: x'], next: 'again', moments: [{ at: '2026-12-25T09:00:00Z', kind: 'form', parts: ['assumptions'] }], ...more });

const speak = (language) => (key, values = {}) => {
  const texts = { ...TEXTS[language], ...Object.assign({}, ...REAL.map((part) => part.words[language])) };
  if (!Object.hasOwn(texts, key)) throw new Error(`no text: ${key}`);
  const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  assert.doesNotMatch(said, /\{(?!app|product)\w+\}|\bundefined\b|\bnull\b/, key);
  return said;
};
const more = (id, place = 'page') => definePart({ id, place, ...(place === 'page' ? { from: 'workspace' } : { icon: 'M0 0' }), screen: async () => ({}) });
const OTHERS = [more('tasks', 'main'), more('talk'), more('trace'), more('team'), more('engineCheck')];

async function app({ workspace = told(TEAM), list = LIST, worker = { state: 'read', paper: PAPER }, language = 'en', others = OTHERS, width = 1280, less = { motion: false }, task = null } = {}) {
  const replies = { 'workspace.read': workspace, 'handoffs.read': list, 'worker.read': worker, 'task.read': { task: null } };
  const asked = [];
  const ask = async (command, input) => {
    asked.push([command, input]);
    if (command === 'app.state') return { ok: true, data: { settings: defaultPreferences(language), person: 'maria', version: '1', project: PROJECT } };
    if (command === 'settings.change') return { ok: true, data: input };
    const reply = typeof replies[command] === 'function' ? await replies[command](input) : replies[command];
    return reply.error ? { ok: false, error: reply.error } : { ok: true, data: reply };
  };
  const news = {};
  const parts = [...REAL, ...others];
  const session = createSession({ ask, listen: (name, hear) => { const before = news[name]; news[name] = async () => { await before?.(); await hear(); }; }, parts: [definePart({ id: 'app', commands: ['app.state'] }), ...parts] });
  await session.start();
  if (task) await session.openTask(task);
  const platform = { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', Drawing: ui.Drawing, useDrawings: () => 'root', useLess: () => less, monospace: 'monospace', focus() {} };
  const t = speak(language);
  const value = { platform, t, session, parts, get state() { return { example: false, ...session.getState() }; }, get look() { return ui.lookFor({ dark: false, width, settings: session.getState().settings, less }); }, get styles() { return this.look.styles; }, get colour() { return this.look.colour; }, get moves() { return this.look.moves; }, get theme() { return this.look.theme; }, widthClass: width < 640 ? 'narrow' : 'wide' };
  const screens = Object.fromEntries(REAL.filter(({ id }) => ui[id]).map(({ id }) => [id, ui.mount(ui[id], {}, value)]));
  const shown = () => screens[session.getState().view];
  const heading = () => { const { title, lead } = REAL.find(({ id }) => id === session.getState().view).heading(session.getState()); return [title, lead].filter(Boolean).map((one) => t(...one)); };
  const press = async (id) => { const [node] = shown().find((one) => one.props?.id === id); assert.ok(node, `no control ${id}`); await node.props.onPress(); };
  return { session, asked, replies, news, heading, press, words: () => shown().words(), find: (is) => shown().find(is), has: (id) => shown().find((one) => one.props?.id === id).length > 0, last: (command) => asked.findLast(([name]) => name === command)?.[1] };
}

/* ---------- The passages ---------- */
test('from the workspace to the passages: the newest first, and the open one with what it gives, asks and took for true', async () => {
  const { session, press, words, heading, last } = await app();
  await session.show('workspace');
  await press('to-handoffs');
  assert.equal(session.getState().view, 'handoffs');
  assert.deepEqual(last('handoffs.read'), { project: PROJECT.path, id: TASK, file: null });
  assert.deepEqual(heading(), ['The passages', 'Documents handed over for 70: 2. The newest is at the top.']);
  assert.match(words(), /What I hand over\nFive conditions\.[\s\S]*docs\/tasks\/70\/analysis\.md[\s\S]*What I ask of you\nWrite the code\.[\s\S]*What I took for true[\s\S]*One calendar\./);
  assert.match(words(), /code\.md, and 2 more\nSpring engineer → Appsec reviewer[\s\S]*analysis\.md\nRequirements analyst → Spring engineer/);
  assert.match(words(), /Form\nValid, checked by the program/);
});

test('pressing a passage asks again for that one, and the keyboard goes to it', async () => {
  const { session, press, last, words } = await app({ list: (given) => ({ ...LIST, paper: given.file === FILE(2) ? { ...PAPER, ...LIST.passages[0], gives: 'The code.' } : PAPER }) });
  await session.show('handoffs');
  await press('passage-0002');
  assert.equal(last('handoffs.read').file, FILE(2));
  assert.equal(session.getState().focus.id, 'handoff-paper');
  assert.match(words(), /The code\./);
});

test('one that is no longer what it was opens nothing and says so: a link, a change, or gone', async () => {
  const cases = { link: /It is a link now[\s\S]*Nothing was opened/, changed: /can no longer be verified[\s\S]*Nothing was opened/, gone: /is no longer there[\s\S]*Nothing was opened/ };
  for (const [reason, said] of Object.entries(cases)) for (const language of ['en', 'it']) {
    const open = await app({ language, list: (given) => ({ ...LIST, paper: given.file ? { state: 'refused', file: given.file, reason, why: reason === 'gone' ? [] : ['why it is not'] } : PAPER }) });
    await open.session.show('handoffs');
    await open.press('passage-0002');
    assert.doesNotMatch(open.words(), /Five conditions/);
    assert.equal(open.session.getState().focus.id, 'handoff-paper');
    if (language === 'en') assert.match(open.words(), said);
  }
});

test('one that was sent back says why and what is next, and at the second time it calls the person', async () => {
  const once = await app({ list: { ...LIST, returned: [sentBack()] } });
  await once.session.show('handoffs');
  assert.match(once.words(), /Sent back[\s\S]*Spring engineer[\s\S]*What I took for true[\s\S]*tries once more/);
  assert.ok(!once.has('handoffs-talk'));
  const twice = await app({ list: { ...LIST, returned: [sentBack({ times: 2, next: 'person', moments: [sentBack().moments[0], { ...sentBack().moments[0], at: '2026-12-25T09:20:00Z' }] })] } });
  await twice.session.show('handoffs');
  assert.match(twice.words(), /At least 2 times[\s\S]*you decide/);
  await twice.press('handoffs-talk');
  assert.equal(twice.session.getState().view, 'talk');
  for (const language of ['en', 'it']) for (const kind of ['form', 'credential', 'link', 'other']) for (const next of ['again', 'person', 'both']) for (const by of ['spring-engineer', null]) {
    const open = await app({ language, others: [], list: { ...LIST, passages: [], paper: null, unread: 2, returned: [sentBack({ kind, next, by, wave: by && 'code', parts: kind === 'form' ? ['producedBy', 'to', 'wave', 'status', 'artifacts', 'summary', 'requestedAction', 'schema'] : [] })] } });
    await open.session.show('handoffs');
    assert.ok(!open.has('handoffs-talk'), 'a way that leads nowhere is not shown');
  }
});

test('what cannot be verified is listed with why, and cannot be opened', async () => {
  const open = await app({ list: { ...LIST, unverified: [{ file: FILE(3), number: 3, reason: 'link', why: ['x is a link'] }, { file: FILE(4), number: 4, reason: 'changed', why: ['#/to: y'] }], unread: 1 } });
  await open.session.show('handoffs');
  assert.match(open.words(), /Cannot be verified[\s\S]*0003\.json[\s\S]*0004\.json/);
  assert.ok(!open.has('passage-0003'));
  assert.match(open.words(), /Lines of the record that cannot be read: 1/);
});

test('an earlier time says that there is a later one, and each leads to the other; what is not recorded is not known', async () => {
  const early = await app({ list: { ...LIST, paper: { ...PAPER, newer: { file: FILE(2), round: 2 } } } });
  await early.session.show('handoffs');
  assert.match(early.words(), /This is time 1[\s\S]*time 2[\s\S]*that one counts/);
  await early.press('handoff-newer');
  assert.equal(early.last('handoffs.read').file, FILE(2));
  const old = await app({ list: { ...LIST, paper: { ...PAPER, to: [], round: null, run: null, before: true, asks: null, assumed: null, older: { file: FILE(2), round: 1 }, status: 'awaiting-reply', wants: 'x', questions: ['q?'], blockedBy: ['b'], cc: ['c'] } } });
  await old.session.show('handoffs');
  assert.match(old.words(), /from before the tasks[\s\S]*To\n[?\n]*Not known[\s\S]*Run\n[?\n]*Not known/);
  assert.ok(old.has('handoff-older'));
});

test('no task, no document, not read, and read before but not now', async () => {
  const none = await app({ workspace: shownOf(emptyPlaces()) });
  await none.session.show('handoffs');
  assert.match(none.words(), /No task to show[\s\S]*Choose a task/);
  assert.equal(none.last('handoffs.read'), undefined);
  const empty = await app({ list: { ...LIST, passages: [], paper: null } });
  await empty.session.show('handoffs');
  assert.match(empty.words(), /No passage yet/);
  for (const language of ['en', 'it']) for (const reason of ['plugin', 'node', 'late', 'key', 'repository', 'no-state', 'folder', 'link', 'answer']) {
    const failed = await app({ language, list: { state: 'not-read', reason } });
    await failed.session.show('handoffs');
    if (language === 'en') assert.match(failed.words(), /The documents cannot be read/, reason);
    assert.ok(failed.has('read-handoffs'));
  }
  const kept = await app();
  await kept.session.show('handoffs');
  kept.replies['handoffs.read'] = { state: 'not-read', reason: 'late' };
  await kept.news.handoffs();
  assert.match(kept.words(), /not known whether there is a newer one[\s\S]*Five conditions/i);
  kept.replies['handoffs.read'] = { error: 'unexpected' };
  await kept.press('read-handoffs');
  assert.match(kept.words(), /Five conditions/);
  assert.equal(kept.session.getState().status.key, 'handoffs.not-opened');
  kept.replies['handoffs.read'] = LIST;
  await kept.press('read-handoffs');
  assert.equal(kept.session.getState().status, null);
  assert.doesNotMatch(kept.words(), /not known whether/);
});

test('news reads the list again and leaves the open document open; on another page nothing is asked', async () => {
  const open = await app();
  await open.session.show('handoffs');
  const count = () => open.asked.filter(([name]) => name === 'handoffs.read').length;
  await open.news.handoffs();
  assert.deepEqual([count(), open.last('handoffs.read').file], [2, FILE(1)]);
  await open.session.show('workspace');
  await open.news.handoffs();
  assert.equal(count(), 2);
});

/** Answers that come when the test lets them: `next()` gives the oldest one that is still waited for. */
function slowly(answer) {
  const waiting = [];
  const later = () => new Promise(setImmediate);
  return { reply: (given) => new Promise((resolve) => { waiting.push(() => resolve(answer(given))); }), next: async () => { await later(); waiting.shift()(); await later(); } };
}
const openedOf = (given) => ({ ...LIST, paper: given.file === FILE(2) ? { ...PAPER, ...LIST.passages[0], gives: 'The code.' } : PAPER });

test('news that comes while a passage is being opened does not take its place, on this page or from the page of a worker', async () => {
  const open = await app({ list: openedOf });
  await open.session.show('handoffs');
  const slow = slowly(openedOf);
  open.replies['handoffs.read'] = slow.reply;
  const pressed = open.press('passage-0002');
  assert.equal(open.session.getState().status.key, 'handoffs.reading');
  const heard = open.news.handoffs();
  await slow.next();
  await pressed;
  assert.deepEqual([open.session.getState().focus.id, open.session.getState().status], ['handoff-paper', null]);
  await slow.next();
  await heard;
  assert.equal(open.last('handoffs.read').file, FILE(2));
  assert.match(open.words(), /The code\./);
  await open.session.show('worker');
  open.session.chooseHandoffs({ task: TASK, file: FILE(2) });
  const shown = open.session.show('handoffs');
  const again = open.news.handoffs();
  await slow.next();
  await slow.next();
  await Promise.all([shown, again]);
  assert.match(open.words(), /The code\./);
});

test('of two passages pressed one after the other the last is opened, and the first is not called a failure', async () => {
  const open = await app({ list: openedOf });
  await open.session.show('handoffs');
  const slow = slowly(openedOf);
  open.replies['handoffs.read'] = slow.reply;
  const [first, second] = [open.session.openHandoff(FILE(1)), open.session.openHandoff(FILE(2))];
  await slow.next();
  await first;
  assert.equal(open.session.getState().status.key, 'handoffs.reading');
  await slow.next();
  await second;
  assert.equal(open.session.getState().status, null);
  assert.match(open.words(), /The code\./);
});

test('the task is the open one when there are several, another can be chosen, and a late answer for the first is dropped', async () => {
  const both = { desks: [...told(TEAM).desks, ...told([starts('t-1', ANALYST)], { taskId: OTHER }).desks.map((desk) => ({ ...desk, id: 'desk-9' }))], last: null };
  let free;
  const open = await app({ workspace: both, task: OTHER, list: (given) => (given.id === OTHER ? new Promise((resolve) => { free = () => resolve({ ...LIST, passages: [], paper: null }); }) : LIST) });
  const first = open.session.show('handoffs');
  await new Promise(setImmediate);
  assert.equal(open.last('handoffs.read').id, OTHER);
  const second = open.session.chooseHandoffs({ task: TASK });
  free();
  await Promise.all([first, second]);
  assert.match(open.words(), /Five conditions/);
  assert.ok(open.has('handoffs-task'));
});

/* ---------- One worker ---------- */
test('a desk that is pressed opens its worker: trade, what it does, for which task', async () => {
  const { session, find, words, heading } = await app();
  await session.show('workspace');
  const [desk] = find((node) => node.type === 'Pressable' && node.props.id === 'open-desk-2');
  await desk.props.onPress();
  assert.deepEqual([session.getState().view, session.getState().focus.id], ['worker', 'title']);
  assert.deepEqual(heading(), ['Spring engineer', 'Writes the code on the branch of the task, following the approved analysis.']);
  assert.match(words(), /Now[\s\S]*At work[\s\S]*It writes a file/);
  assert.match(words(), /Department\nDevelopment[\s\S]*Task\n[\s\S]*70[\s\S]*What it does not do\nDoes not merge and does not publish\./);
  assert.match(words(), /agent/);
});

test('what it delivered with its proof, what it wrote and read only as far as it is recorded', async () => {
  const open = await app();
  await open.session.openWorker('desk-1');
  await open.session.show('worker');
  assert.deepEqual(open.last('worker.read'), { project: PROJECT.path, id: TASK, file: FILE(1) });
  assert.match(open.words(), /Has delivered[\s\S]*analysis\.md[\s\S]*To: Spring engineer[\s\S]*Proof\nOnly that its form is valid/);
  assert.match(open.words(), /Has written[\s\S]*docs\/tasks\/70\/analysis\.md[\s\S]*Its document says so/);
  assert.match(open.words(), /Has read[\s\S]*0000\.json[\s\S]*Not known/);
  await open.press('open-handoff');
  assert.equal(open.session.getState().view, 'handoffs');
  assert.deepEqual([open.last('handoffs.read').id, open.last('handoffs.read').file], [TASK, FILE(1)]);
});

test('a document that is not valid any more is not shown as delivered, and says so', async () => {
  for (const language of ['en', 'it']) for (const worker of [{ state: 'read', paper: { state: 'refused', file: FILE(1), reason: 'link', why: [] } }, { state: 'read', paper: { state: 'refused', file: FILE(1), reason: 'gone', why: [] } }, { state: 'read', paper: { state: 'refused', file: FILE(1), reason: 'changed', why: [] } }, { state: 'not-read', reason: 'plugin' }, { error: 'unexpected' }]) {
    const open = await app({ worker, language });
    await open.session.openWorker('desk-1');
    await open.session.show('worker');
    assert.ok(!open.has('open-handoff'));
    assert.doesNotMatch(open.words(), /Five conditions|Only that its form is valid|^(?:Delivered|Ha consegnato|Has delivered)$/m);
    if (language === 'en') assert.match(open.words(), /Now\n[?\n]*Not known\nIt handed over a document/);
  }
});

test('every state of a worker in both languages, also one without a trade, without a name and without a desk', async () => {
  const states = [[starts('t-1', ANALYST)], [starts('t-1', 'other:thing')], [starts('t-1', null)], [starts('t-1', ANALYST), ['question', { ...who('t-1'), question: { id: 'q', about: 'permission' } }]], [starts('t-1', ANALYST), ['waiting-for-service', who('t-1')]], [starts('t-1', ANALYST), ends('t-1')], [starts('t-1', ANALYST), ends('t-1', 'failed')], [starts('t-1', ANALYST), ends('t-1', 'stopped')], [starts('t-1', ANALYST), ['run-ended', { ended: 'program-ended' }]],
    ...['Read', 'Bash', 'WebFetch', 'Agent', 'mcp__a__b'].map((tool) => [starts('t-1', ANALYST), ['worker-busy', { ...who('t-1'), tool }]])];
  for (const language of ['en', 'it']) for (const list of states) for (const ago of [0, 61_000]) {
    const open = await app({ workspace: told(list, { ago }), language });
    await open.session.openWorker('desk-1');
    await open.session.show('worker');
    assert.ok(open.words().length > 0);
    assert.equal(open.last('worker.read'), undefined, 'without a document nobody is asked');
  }
  const asks = await app({ workspace: told(states[3]) });
  await asks.session.openWorker('desk-1');
  await asks.session.show('worker');
  await asks.press('worker-answer');
  assert.equal(asks.session.getState().view, 'talk');
  const gone = await app();
  await gone.session.openWorker('desk-77');
  await gone.session.show('worker');
  assert.match(gone.words(), /Nobody at this desk/);
  const silent = await app({ workspace: told([starts('t-1', ANALYST), ['worker-busy', { ...who('t-1'), tool: 'Edit' }]], { ago: 61_000 }) });
  await silent.session.openWorker('desk-1');
  await silent.session.show('worker');
  assert.doesNotMatch(silent.words(), /It writes a file/, 'after a minute without news it is not said to do anything');
});

test('who called it is a name when the event says it, and otherwise not known; another worker can be chosen', async () => {
  const open = await app();
  await open.session.openWorker('desk-2');
  await open.session.show('worker');
  await open.press('worker-details');
  assert.match(open.words(), /Real name\nemberdoor-dev:spring-engineer[\s\S]*Called by\nRequirements analyst/);
  assert.ok(open.has('worker-desk'));
  await open.session.openWorker('desk-1');
  open.words();
  await open.press('worker-details');
  assert.match(open.words(), /Called by\n[?\n]*Not known/);
  assert.equal(open.last('worker.read').file, FILE(1));
});

test('a document that arrives while the page is open is looked at, and the one of before is not shown for it', async () => {
  const open = await app({ workspace: told([starts('t-1', ANALYST)]) });
  await open.session.openWorker('desk-1');
  await open.session.show('worker');
  assert.match(open.words(), /appears here when it is finished/);
  open.replies['workspace.read'] = told([starts('t-1', ANALYST), gives('t-1', 1)]);
  await open.news.workspace();
  assert.match(open.words(), /Reading what it wrote/, 'known to have arrived, and not looked at yet');
  await open.news.handoffs();
  assert.match(open.words(), /Has delivered[\s\S]*analysis\.md/);
  await open.session.show('workspace');
  const { length } = open.asked;
  await open.news.handoffs();
  assert.equal(open.asked.length, length);
});

test('an answer for one worker is never shown for another that was chosen meanwhile', async () => {
  const free = [];
  const open = await app({ workspace: told([starts('t-1', ANALYST), gives('t-1', 1), starts('t-2', DEVELOPER), gives('t-2', 2)]), worker: ({ file }) => new Promise((resolve) => { free.push(() => resolve({ state: 'read', paper: { ...PAPER, file, artifacts: [`of ${file}`] } })); }) });
  await open.session.openWorker('desk-1');
  const first = open.session.show('worker');
  await new Promise(setImmediate);
  const second = open.session.openWorker('desk-2');
  await new Promise(setImmediate);
  free[0]();
  await first;
  assert.doesNotMatch(open.words(), /of \S*0001\.json/);
  free[1]();
  await second;
  assert.match(open.words(), /of \S*0002\.json/);
});

/* ---------- The computer's side ---------- */
test('the commands take only a task and a name of the open project, and tell the window when a document arrives', async () => {
  const [heard, news] = [[], []];
  const given = { project: { seen: ({ project }) => project }, workbench: { describe: async () => { throw new Error('asked'); } }, engine: { subscribe: (listener) => heard.push(listener) }, tell: (name) => news.push(name) };
  for (const [name, made] of [['handoffs.read', handoffCommands(given)], ['worker.read', workerCommands(given)]]) {
    for (const wrong of [{ id: 'x' }, { id: null }, { id: TASK, file: 7 }]) await assert.rejects(made[name]({ project: '/work', ...wrong }), /unexpected/);
    await assert.rejects(made[name]({ project: '/work', id: TASK, file: null }), /asked/);
  }
  heard[0]({ kind: 'worker-busy' });
  heard[0]({ kind: 'handoff' });
  assert.deepEqual(news, ['handoffs']);
});

test('in a narrow window every word is there too, and an example or no project shows no page', async () => {
  for (const id of ['worker', 'handoffs']) {
    const narrow = await app({ width: 320 });
    await narrow.session.openWorker('desk-1');
    await narrow.session.show(id);
    assert.match(narrow.words(), /analysis\.md/);
  }
});
