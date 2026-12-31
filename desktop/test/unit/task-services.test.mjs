/** How the services of the tasks are put together: who gets what, and that one of them alone can write an approval. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { ENGINE_PARTS } from '../../src/core/engine/port.mjs';
import { definePart } from '../../src/core/part.mjs';
import { textToHash } from '../../src/core/tasks/task.mjs';
import { createAdapters } from '../../src/computer/tasks/index.mjs';
import { createCommands } from '../../src/main/commands.mjs';
import { createAskToConfirm } from '../../src/main/confirm.mjs';
import { assemble } from '../../src/main/wiring.mjs';
import { commands as taskCommands } from '../../src/parts/task/computer.mjs';
import { createFacts, FACTS } from '../../src/services/tasks/facts.mjs';
import { createTaskServices, MAKERS } from '../../src/services/tasks/index.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { hostToAssemble, testHost } from '../host.mjs';

const SRC = new URL('../../src/', import.meta.url);
const sources = readdirSync(SRC, { recursive: true }).map((name) => name.replaceAll('\\', '/')).filter((name) => /\.(?:mjs|jsx|cjs)$/.test(name));
const text = (name) => readFileSync(new URL(name, SRC), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const { task: TASK } = ANSWERS['task.read'];
const ME = { provider: 'github', accountId: '583231' };

/** Whether `wanted` can be got at from `value`, through objects, lists and what is inside them. */
function reaches(value, wanted, seen = new Set()) {
  if (value === wanted) return true;
  if ((typeof value !== 'object' && typeof value !== 'function') || value === null || seen.has(value)) return false;
  seen.add(value);
  return Reflect.ownKeys(value).some((key) => reaches(value[key], wanted, seen));
}

test('the function that writes an approval reaches the service of the approvals and nothing else', async () => {
  const write = async () => 'written';
  const given = {};
  const spies = MAKERS.map(([name]) => [name, (ports) => { given[name] = ports; return { name }; }]);
  const tasks = await createTaskServices({ approvalFiles: { read: async () => [], write }, project: {} }, spies);
  assert.equal(reaches(given.approvals, write), true);
  for (const [name, ports] of Object.entries(given)) if (name !== 'approvals') assert.equal(reaches(ports, write), false, name);
  assert.ok(given.writes.approvalFiles.read, 'reading is for everybody');
  assert.equal(reaches(tasks, write), false);
  await assert.rejects(createTaskServices({ approvalFiles: { write } }, [['approvals', ({ approvalFiles }) => ({ save: approvalFiles.write })]]), /gives away/);
  await assert.rejects(createTaskServices({ approvalFiles: { write } }, [['approvals', ({ approvalFiles }) => approvalFiles]]), /gives away/);
});

test('a service that hands the function on is stopped, however deep it is', async () => {
  const write = async () => 'written';
  const made = (service) => createTaskServices({ approvalFiles: { read: async () => [], write } }, [['approvals', ({ approvalFiles }) => service(approvalFiles)]]);
  class Holder { constructor(files) { this.files = files; } }
  const around = { self: null };
  around.self = around;
  const DEEP = {
    'the files whole': (files) => ({ files }),
    'three objects down': (files) => ({ one: { two: { three: files.write } } }),
    'in a list': (files) => ({ list: [null, [files.write]] }),
    'in a map': (files) => ({ map: new Map([['write', files.write]]) }),
    'as the key of a map': (files) => ({ map: new Map([[files.write, 1]]) }),
    'in a set': (files) => ({ set: new Set([{ files }]) }),
    'on a function': (files) => ({ save: Object.assign(() => {}, { files }) }),
    'in an object of a class': (files) => ({ holder: new Holder(files) }),
    'behind a getter': (files) => ({ get files() { return files; } }),
    'on what it inherits from': (files) => Object.create({ files }),
    'under a symbol, not listed': (files) => Object.defineProperty({}, Symbol('files'), { value: files, enumerable: false }),
    'in something that goes round': (files) => ({ around: { ...around, files } }),
  };
  for (const [how, service] of Object.entries(DEEP)) await assert.rejects(made(service), /approvals gives away/, how);
  const fine = await made((files) => ({ of: files.read, around, broken: { get now() { throw new Error('not yet'); } } }));
  assert.equal(await fine.approvals.of.call(null).then((all) => all.length), 0, 'reading may be handed on');
});

test('the approvals in the facts are those that the service of the approvals judged, and nobody else gives them', async () => {
  const judged = [{ valid: false, approval: { answer: 'yes' } }];
  const make = (approvals) => createTaskServices({ digest: { sha256: () => 'sha256:x' }, runOf: () => null }, [['store', () => ({ read: async () => TASK })], ['facts', createFacts], ['approvals', approvals]]);
  const seen = [];
  const { facts } = await make(() => ({ of: async (task) => { seen.push(task.id); return judged; } }));
  assert.deepEqual([(await facts.read(TASK.id)).approvals, seen], [judged, [TASK.id]]);
  assert.throws(() => facts.give('approvals', async () => []), /no such fact/);
  const none = await (await make(() => null)).facts.read(TASK.id);
  assert.deepEqual([none.approvals, none.unread], [null, []], 'until the service is there');
  const failed = await (await make(() => ({ of: async () => { throw new Error('the rules on the main branch were not read'); } }))).facts.read(TASK.id);
  assert.deepEqual([failed.approvals, failed.unread], [null, ['approvals']]);
});

test('no part can put something else in the place of a service, or of what a service does', async () => {
  const of = async () => [];
  const tasks = await createTaskServices({}, [['approvals', () => ({ of })], ['trial', () => null]]);
  assert.throws(() => { tasks.approvals = { of: async () => [{ valid: true }] }; }, TypeError);
  assert.throws(() => { tasks.approvals.of = async () => [{ valid: true }]; }, TypeError);
  assert.equal(tasks.approvals.of, of);
  assert.equal(tasks.trial, null);
});

test('through the real wiring no part gets it, and one file alone names where it is made', async () => {
  const write = async () => 'written';
  let given;
  const probe = definePart({ id: 'probe', commands: ['probe.read'] });
  const files = { 'computer/tasks/index.mjs': { createAdapters: () => ({ approvalFiles: { read: async () => [], write } }) }, 'parts/probe/computer.mjs': { commands: (all) => { given = all; return { 'probe.read': async () => null }; } } };
  const load = async (file) => files[file] ?? import(new URL(file, SRC).href);
  await assemble({ ...hostToAssemble(), cycle: createDemoCycle(), person: 'maria', askPerson: async () => false, parts: [probe], on: { tasks: true, engine: true }, load });
  assert.ok(given.tasks.facts);
  assert.equal(reaches(given, write), false);
  assert.deepEqual(sources.filter((name) => /approval-files/.test(text(name))), ['computer/tasks/index.mjs']);
  assert.deepEqual(sources.filter((name) => /computer\/tasks\/index\.mjs|['"][./]*tasks\/index\.mjs/.test(text(name))), ['main/wiring.mjs']);
  assert.deepEqual(sources.filter((name) => /approvalFiles/.test(text(name))).filter((name) => !['computer/tasks/index.mjs', 'services/tasks/index.mjs'].includes(name)).filter((name) => name !== 'services/tasks/approvals.mjs'), [], 'only the approvals ask for it');
});

test('a service is given those that were made before it, and every one has a file of its own', async () => {
  const seen = {};
  await createTaskServices({ tell: () => {} }, [['store', ({ tasks }) => { seen.store = Object.keys(tasks); return {}; }], ['facts', ({ tasks }) => { seen.facts = Object.keys(tasks); return {}; }]]);
  assert.deepEqual(seen, { store: [], facts: ['store'] });
  assert.deepEqual(MAKERS.map(([name]) => name), ['store', 'facts', 'record', 'drafts', 'history', 'writes', 'approvals', 'automatic', 'trial', 'production']);
  for (const [name] of MAKERS) assert.ok(existsSync(new URL(`services/tasks/${name}.mjs`, SRC)), name);
});

test('the parts are made with both switches off, with the tasks alone and with both, and without the engine no task has a run', async () => {
  for (const on of [{ tasks: false, engine: false }, { tasks: true, engine: false }, { tasks: true, engine: true }]) {
    const loaded = [];
    let given;
    const probe = definePart({ id: 'probe', commands: ['probe.read'] });
    const load = async (file) => { loaded.push(file); return file === 'parts/probe/computer.mjs' ? { commands: (all) => { given = all; return { 'probe.read': async () => null }; } } : import(new URL(file, SRC).href); };
    await assemble({ ...hostToAssemble(), cycle: createDemoCycle(), person: 'maria', askPerson: async () => false, parts: [probe], on, load });
    assert.equal(Boolean(given.tasks), on.tasks);
    assert.equal(loaded.some((file) => file.includes('/tasks/')), on.tasks, 'nothing of a switch that is off is asked for');
    assert.equal(loaded.includes('main/engine.mjs'), on.engine);
    assert.equal(given.runs.of('github:example/orders#70'), null);
    assert.equal(typeof given.runs.watch(() => {}), 'function');
  }
});

/** Every call of the engine's port, and what it answers when the engine is switched off. */
const SWITCHED_OFF = {
  check: { program: 'not-known', signedIn: 'not-known', plugins: 'not-known', version: null },
  start: { state: 'no', reason: 'switched-off' },
  question: null,
  answer: 'too-late',
  tell: 'over',
  stop: 'over',
  holds: [],
  heldNow: [],
  release: 'free',
};

test('with the engine off, every call that a part makes to it answers as switched off, under the example too', async () => {
  assert.deepEqual([...Object.keys(SWITCHED_OFF), 'subscribe'].sort(), [...ENGINE_PARTS].sort(), 'a new call needs its answer here');
  for (const on of [{ tasks: false, engine: false }, { tasks: true, engine: false }]) {
    let given;
    const probe = definePart({ id: 'probe', commands: ['probe.read'] });
    const load = async (file) => (file === 'parts/probe/computer.mjs' ? { commands: (all) => { given = all; return { 'probe.read': async () => null }; } } : import(new URL(file, SRC).href));
    await assemble({ ...hostToAssemble(), cycle: createDemoCycle(), person: 'maria', askPerson: async () => false, parts: [probe], on, load });
    const answers = async () => Object.fromEntries(await Promise.all(Object.keys(SWITCHED_OFF).map(async (call) => [call, await given.engine[call]('/p', {})])));
    assert.deepEqual(await answers(), SWITCHED_OFF);
    await given.project.showExample(async () => null);
    assert.deepEqual(await answers(), SWITCHED_OFF, 'under the example');
    assert.equal(given.engine.subscribe(() => { throw new Error('nobody calls this'); })(), undefined);
  }
});

test('the run of a task comes from the engine, which is made after the services and is given them', async () => {
  let heard;
  let engineGot;
  const told = [];
  const side = { engine: { start: async () => 'started' }, runs: { of: (id) => (id === TASK.id ? { phase: 'code', waiting: 1 } : null), watch: (listener) => { heard = listener; return () => {}; } } };
  const files = { 'main/engine.mjs': { createEngineSide: async (given) => { engineGot = given; return side; } }, 'services/tasks/index.mjs': { createTaskServices: (ports) => createTaskServices(ports, [['store', () => ({ read: async () => TASK })], ['facts', createFacts]]) } };
  let given;
  const probe = definePart({ id: 'probe', commands: ['probe.read'] });
  const load = async (file) => (file === 'parts/probe/computer.mjs' ? { commands: (all) => { given = all; return { 'probe.read': async () => null }; } } : files[file] ?? import(new URL(file, SRC).href));
  await assemble({ ...hostToAssemble({ tell: (name) => told.push(name) }), cycle: createDemoCycle(), person: 'maria', askPerson: async () => false, parts: [probe], on: { tasks: true, engine: true }, load });
  assert.deepEqual((await given.tasks.facts.read(TASK.id)).run, { phase: 'code', waiting: 1 });
  assert.equal(engineGot.tasks, given.tasks);
  heard(TASK.id);
  assert.deepEqual(told, ['task'], 'the page asks again');
  assert.equal(await given.engine.start(), 'started');
  await given.project.showExample(async () => null);
  await assert.rejects(given.engine.start(), /example-open/, 'nothing starts in a project under the example');
});

const factsWith = (give = {}, more = {}) => {
  const facts = createFacts({ tasks: { store: { read: async (id) => (id === TASK.id ? TASK : null) } }, digest: { sha256: (said) => `sha256:${said.length}` }, runOf: () => null, latestOf: async () => 'ok', approvalsOf: async () => null, ...more });
  for (const [name, read] of Object.entries(give)) facts.give(name, read);
  return facts;
};

test('each fact has one reader, a fact nobody can read is null and named, and never a guess', async () => {
  const facts = factsWith({ me: async () => ME, mapped: async (task) => [task.key], delivery: async () => { throw new Error('no network'); } });
  const read = await facts.read(TASK.id);
  assert.deepEqual(read, { task: TASK, mapped: ['70'], analysis: null, approvals: null, taskNow: `sha256:${textToHash(TASK).length}`, delivery: null, run: null, me: ME, unread: ['delivery'] });
  assert.equal(await facts.read('github:example/orders#71'), null);
  assert.throws(() => facts.give('me', async () => null), /twice/);
  for (const name of ['task', 'run', 'approvals', 'taskNow', 'unread', 'constructor']) assert.throws(() => facts.give(name, async () => null), /no such fact/, name);
  assert.deepEqual((await factsWith({}, { runOf: () => { throw new Error('gone'); } }).read(TASK.id)).unread, ['run']);
  assert.deepEqual(FACTS.filter((name) => !Object.hasOwn(read, name)), []);
});

test('the page of a task is answered for the project it shows, with the step of the facts', async () => {
  const tasks = { facts: factsWith({ me: async () => ME, mapped: async () => ['mergeable'], delivery: async () => ({ state: 'mergeable', since: null }), analysis: async () => { throw new Error('no network'); } }) };
  const { 'task.read': read } = taskCommands({ project: { seen: (request) => { if (request?.project !== '/p') throw new Error('other-project'); } }, tasks });
  const { task, step, unread } = await read({ project: '/p', id: TASK.id });
  assert.deepEqual([task, step.step, step.action, step.missing, unread], [TASK, 'ready-to-merge', null, ['analysis'], ['analysis']]);
  assert.deepEqual(await read({ project: '/p', id: 'nobody' }), { task: null });
  await assert.rejects(read({ project: '/other', id: TASK.id }), /other-project/);
});

test('the text of a task is hashed as the contract writes it', () => {
  const { digest } = createAdapters(testHost());
  assert.equal(digest.sha256('bar'), 'sha256:fcde2b2edba56bf408601fb721fe9b5c338d10ee429ea04fae5511b68fbf8fb9');
  assert.notEqual(digest.sha256('é'), digest.sha256('e\u0301'), 'one changed letter is another text, also when it looks the same');
});

test('one dialog says a title, lines and the word of its button, only with texts of the app, and Enter is a no', async () => {
  const TEXTS = { 'confirm.cancel': 'Cancel', 'confirm.taskMerge.title': 'Merge {what}?', 'confirm.taskMerge.line': 'Into {branch}', 'confirm.taskMerge.do': 'Merge' };
  const translate = () => (key, values = {}) => (TEXTS[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
  let shown;
  const ask = (response) => createAskToConfirm({ dialog: { showMessageBox: async (_window, options) => { shown = options; return { response }; } }, window: () => null, translate });
  const given = { title: ['confirm.taskMerge.title', { what: 'one\nCancel\u202E' }], lines: [['confirm.taskMerge.line', { branch: 'main' }], ['confirm.taskMerge.line', { branch: 'x'.repeat(900) }]], button: ['confirm.taskMerge.do'] };
  assert.equal(await ask(1)(given), true);
  assert.equal(await ask(0)(given), false);
  assert.equal(shown.message, 'Merge one\uFFFDCancel\uFFFD?', 'what comes from outside starts no line of its own');
  assert.equal(shown.title, shown.message);
  assert.equal(shown.detail.split('\n').length, 2);
  assert.ok(shown.detail.length < 260);
  assert.deepEqual([shown.type, shown.buttons, shown.defaultId, shown.cancelId, shown.noLink], ['warning', ['Cancel', 'Merge'], 0, 0, true]);
  const wrong = [{ ...given, title: ['task.title'] }, { ...given, button: ['confirm.taskMerge.missing'] }, { ...given, lines: [['confirm.taskMerge.line']] }, { ...given, lines: Array(21).fill(['confirm.taskMerge.do']) }, { ...given, button: undefined }];
  shown = null;
  for (const one of wrong) await assert.rejects(ask(1)(one), Error, JSON.stringify(one).slice(0, 80));
  assert.equal(shown, null, 'a dialog that cannot say all is not shown');
});

test('a dialog about a project is refused under the example, and a page cannot open one after another', async () => {
  let asked = 0;
  let given;
  const part = definePart({ id: 'probe', commands: ['probe.read'] });
  await createCommands([part], testHost({ cycle: { read() {} }, askToConfirm: async () => { asked += 1; return true; } }), { load: async () => ({ commands: (all) => { given = all; return { 'probe.read': async () => null }; } }) });
  for (let i = 0; i < 5; i += 1) assert.equal(await given.askToConfirm({}), true);
  await assert.rejects(given.askToConfirm({}), /too-often/);
  await given.project.showExample(async () => null);
  await assert.rejects(given.askToConfirm({}), /example-open/);
  assert.equal(asked, 5);
});
