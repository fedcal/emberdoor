/** The two switches. Every proof here brings its own pretend parts, so that it holds whatever is on the lists. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { commandsOf, definePart, inPlace, newsOf } from '../../src/core/part.mjs';
import { EMPTY_LIST, holdersOf, idsOf, LIST_FILES, mayChoose, mayReach, partsOf, readSwitches, SWITCHES } from '../../src/core/switches.mjs';
import { emptyLists, filesOfSrc, isShipped, leftOut, refuseOwnChoice, refuseToPackage, shippedWith } from '../../scripts/package.mjs';
import { ANSWER, guard } from '../../scripts/release/guard.mjs';
import { leftInside, switched } from '../../scripts/window.mjs';
import { otherStates } from '../../scripts/test-switches.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const OFF = { format: 1, tasks: false, engine: false };
const ON = { tasks: true, engine: true };
const YES = { allows: true, answeredOn: '2026-12-20', answer: 'Yes, as it was written to us, for this use.' };
const committed = JSON.parse(readFileSync(path.join(APP, 'src', 'data', 'switches.json'), 'utf8'));

const pretend = (id) => definePart({ id, place: 'main', screen: async () => ({}), icon: 'M0 0', commands: [`${id}.read`], words: { en: { [`${id}.title`]: id }, it: {} }, onNews: { [`${id}.changed`]: () => {} } });
const BASE = [pretend('home')];
const LISTS = { tasks: [pretend('tasks')], engine: [pretend('runs')] };
const IDS = idsOf(LISTS);

async function temporary(t) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-switches-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}
async function put(root, file, text) {
  await mkdir(path.dirname(path.join(root, file)), { recursive: true });
  await writeFile(path.join(root, file), text);
}

test('both switches are off as committed', () => assert.deepEqual(committed, OFF));

test('a developer’s choice changes only what it names, and engine needs tasks', () => {
  assert.deepEqual(readSwitches(OFF), { tasks: false, engine: false });
  assert.deepEqual(readSwitches(OFF, { format: 1, tasks: true }), { tasks: true, engine: false });
  assert.deepEqual(readSwitches(OFF, { format: 1, tasks: true, engine: true }), ON);
  assert.throws(() => readSwitches(OFF, { format: 1, engine: true }), /engine needs the switch tasks/);
  assert.throws(() => readSwitches({ ...OFF, engine: true }), /engine needs the switch tasks/);
  for (const wrong of [null, {}, { format: 2, tasks: true, engine: false }, { format: 1, tasks: true }, { ...OFF, tasks: 'yes' }, { ...OFF, other: true }]) assert.throws(() => readSwitches(wrong), /"format": 1/, JSON.stringify(wrong));
  assert.throws(() => readSwitches(OFF, { tasks: true }), /"format": 1/);
});

test('with a switch off there is no page, command, news or text of its parts', () => {
  const of = (tasks, engine) => {
    const parts = partsOf(BASE, LISTS, { tasks, engine });
    return { views: inPlace(parts, 'main'), commands: commandsOf(parts), news: newsOf(parts), texts: parts.flatMap(({ words }) => Object.keys(words.en)) };
  };
  assert.deepEqual(of(false, false), { views: ['home'], commands: ['home.read'], news: ['home.changed'], texts: ['home.title'] });
  assert.deepEqual(of(true, false).views, ['home', 'tasks']);
  assert.deepEqual(of(true, true).commands, ['home.read', 'tasks.read', 'runs.read']);
});

test('only a run of the sources reads a developer’s choice: never a finished app, never the window', () => {
  const node = { getBuiltinModule: () => {}, versions: {}, argv: [], env: {} };
  const electron = { ...node, versions: { electron: '45' } };
  assert.equal(mayChoose(node), true);
  assert.equal(mayChoose({ ...electron, defaultApp: true }), true);
  for (const finished of [electron, { ...electron, argv: ['--tasks'], env: { EMBERDOOR_TASKS: '1' } }, undefined, {}]) assert.equal(mayChoose(finished), false);
});

test('a switch holds its parts and every folder with its name', () => {
  const tasks = ['/src/parts/tasks', '/src/parts/tasks/part.mjs', '/src/core/tasks/order.mjs', '/src/services/tasks', '/src/computer/tasks/github-read.mjs'];
  const engine = ['/src/parts/runs/computer.mjs', '/src/core/engine/port.mjs', '/src/computer/engine'];
  for (const file of tasks) assert.deepEqual(holdersOf(file, IDS), ['tasks'], file);
  for (const file of engine) assert.deepEqual(holdersOf(file, IDS), ['engine'], file);
  for (const file of ['/src/parts/index.mjs', `/src/${LIST_FILES.tasks}`, '/src/parts/tasksOfOthers/part.mjs', '/src/core/engineCheck.mjs', '/src/core/my-tasks.mjs', '/src/core/part.mjs']) assert.deepEqual(holdersOf(file, IDS), [], file);
  // A single file is held by its name, or by being on the list of the switch: no folder has to say it.
  for (const file of ['/src/main/engine.mjs', '/src/services/engine.mjs', '/src/ui/room.jsx', '/src/ui/figures.jsx', '/src/ui/theme/room.mjs']) assert.deepEqual(holdersOf(file, IDS), ['engine'], file);
  for (const file of ['/src/core/tasks.mjs', '/src/ui/task-pieces.jsx', '/src/ui/document.jsx', '/src/ui/theme/document.mjs']) assert.deepEqual(holdersOf(file, IDS), ['tasks'], file);
  assert.equal(shippedWith({ tasks: true, engine: false }, IDS)('/src/main/engine.mjs'), false);
  assert.equal(mayReach('/src/core/engine/a.mjs', '/src/core/tasks/b.mjs', IDS), true, 'engine never goes without tasks');
  assert.equal(mayReach('/src/core/tasks/b.mjs', '/src/core/engine/a.mjs', IDS), false);
  assert.equal(mayReach('/src/main/main.mjs', '/src/core/tasks/b.mjs', IDS), false);
});

test('the package has no file of a switch that is off, and its lists are empty', async (t) => {
  const inside = ['/src/parts/tasks/part.mjs', '/src/core/tasks/order.mjs', '/src/parts/runs/part.mjs', '/src/computer/engine/adapter.mjs', '/src/core/part.mjs', `/src/${LIST_FILES.tasks}`, `/src/${LIST_FILES.engine}`, '/src/data/switches.json'];
  const of = (on) => inside.map(shippedWith(on, IDS));
  assert.deepEqual(of({ tasks: false, engine: false }), [false, false, false, false, true, true, true, true]);
  assert.deepEqual(of({ tasks: true, engine: false }), [true, true, false, false, true, true, true, true]);
  assert.deepEqual(of(ON), inside.map(() => true));
  assert.equal(isShipped('/src/core/tasks/order.mjs'), false, 'as committed');
  const src = await temporary(t);
  for (const name of SWITCHES) await put(src, LIST_FILES[name], `import a from './${name}/part.mjs';\nexport default [a];\n`);
  await emptyLists(src, { tasks: true, engine: false });
  assert.match(await readFile(path.join(src, LIST_FILES.tasks), 'utf8'), /import a/);
  assert.equal(await readFile(path.join(src, LIST_FILES.engine), 'utf8'), EMPTY_LIST);
});

test('packaging says by name which files a switch left out', () => {
  const inside = ['/src/core/part.mjs', '/src/core/tasks/order.mjs', '/src/parts/runs/part.mjs', '/src/parts/tasks/part.mjs', `/src/${LIST_FILES.tasks}`];
  assert.deepEqual(leftOut(inside, { tasks: false, engine: false }, IDS), ['the switch tasks is off and leaves out 2 files:', '  /src/core/tasks/order.mjs', '  /src/parts/tasks/part.mjs', 'the switch engine is off and leaves out 1 files:', '  /src/parts/runs/part.mjs']);
  assert.deepEqual(leftOut(inside, { tasks: true, engine: false }, IDS), ['the switch engine is off and leaves out 1 files:', '  /src/parts/runs/part.mjs']);
  assert.deepEqual(leftOut(inside, ON, IDS), []);
  const sources = filesOfSrc();
  assert.ok(sources.includes('/src/core/tasks/step-of.mjs') && sources.includes('/src/main/main.mjs'));
  assert.deepEqual(sources.filter(isShipped).filter((file) => leftOut(sources, committed).includes(`  ${file}`)), [], 'nothing is said to be out and is in');
});

test('packaging refuses a developer’s choice, and a window built with other switches',async (t) => {
  const app = await temporary(t);
  assert.throws(() => refuseOwnChoice(app), /window/, 'a window that does not say how it was built');
  await put(app, 'build/switches.json', JSON.stringify({ ...OFF, tasks: true }));
  assert.throws(() => refuseOwnChoice(app), /window/);
  await put(app, 'build/switches.json', JSON.stringify(OFF));
  refuseOwnChoice(app);
  await put(app, 'out/switches.json', JSON.stringify(OFF));
  assert.throws(() => refuseOwnChoice(app), /out\/switches\.json/);
});

test('a package to give to others is not made with engine on and no answer', async (t) => {
  const app = await temporary(t);
  await put(app, 'src/data/switches.json', JSON.stringify({ format: 1, ...ON }));
  assert.throws(() => refuseToPackage(['--distribute'], app), /Anthropic/);
  assert.throws(() => refuseToPackage([], app), /window/, 'by hand, for oneself, only the other checks');
  await put(app, ANSWER, JSON.stringify(YES));
  assert.throws(() => refuseToPackage(['--distribute'], app), /window/);
});

test('git ignores the developer’s choice', () => {
  execFileSync('git', ['check-ignore', '-q', '--no-index', 'out/switches.json'], { cwd: APP });
});

test('the window has nothing of a switch that is off', async (t) => {
  const folder = await temporary(t);
  const src = path.join(folder, 'linked');
  await mkdir(path.join(folder, 'real'));
  await symlink(path.join(folder, 'real'), src, 'junction');
  await put(src, 'data/switches.json', JSON.stringify(OFF));
  await put(src, LIST_FILES.tasks, "import tasks from './tasks/part.mjs';\nexport default [tasks];\n");
  await put(src, LIST_FILES.engine, EMPTY_LIST);
  await put(src, 'parts/tasks/part.mjs', "export default 'words-of-the-task-pages';\n");
  await put(src, 'main.mjs', "import on from './data/switches.json' with { type: 'json' };\nimport tasks from './parts/task-parts.mjs';\nimport runs from './parts/engine-parts.mjs';\nconsole.log(on.tasks, tasks, runs);\n");
  const built = async (on) => {
    const bundle = await rolldown({ input: path.join(src, 'main.mjs'), plugins: [switched(src, on)] });
    const { output: [chunk] } = await bundle.generate({ format: 'esm' });
    await bundle.close();
    return chunk;
  };
  const off = await built({ tasks: false, engine: false });
  assert.doesNotMatch(off.code, /words-of-the-task-pages/);
  assert.deepEqual(leftInside(src, off.modules, { tasks: false, engine: false }, IDS), []);
  const on = await built({ tasks: true, engine: false });
  assert.match(on.code, /words-of-the-task-pages/);
  assert.deepEqual(leftInside(src, on.modules, { tasks: false, engine: false }, IDS), ['/src/parts/tasks/part.mjs'], 'and the build would stop');
  await put(src, 'other.mjs', 'console.log(1);\n');
  await assert.rejects(async () => (await rolldown({ input: path.join(src, 'other.mjs'), plugins: [switched(src, { tasks: false, engine: false })] })).generate(), /not built in/);
});

/** A checkout with these switches, and a machine that finds nothing else wrong with the release. */
async function release(t, switches, releasing = true) {
  const root = await temporary(t);
  await put(root, 'src/data/switches.json', JSON.stringify(switches));
  const run = (program, args) => {
    if (args.includes('cat-file')) return 'tag\n';
    if (program !== 'gh') return '';
    return args[1].endsWith('/deployment-branch-policies') ? 'tag desktop-v*\nbranch main\n' : args.at(-1).includes('custom_branch_policies') ? 'true' : '1';
  };
  const warned = [];
  const check = () => guard({ releasing, refName: 'desktop-v0.1.0-beta.1', packaged: '0.1.0-beta.1', sha: 'abc', repository: 'a/b', run, warn: (said) => warned.push(said), root });
  return { root, check, warned };
}

test('a release with engine on is refused until a file names Anthropic’s answer', async (t) => {
  const { root, check } = await release(t, { format: 1, ...ON });
  assert.throws(check, /Anthropic/);
  const answer = YES;
  const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  for (const wrong of ['', '{', '{}', { ...answer, allows: false }, { ...answer, allows: 'true' }, { ...answer, answeredOn: 'soon' }, { ...answer, answer: ' ' }, { ...answer, answer: '?' }, { ...answer, answer: 'yes yes' }, { ...answer, answer: '?????????????????????????????????????????' }, { ...answer, answeredOn: '9999-99-99' }, { ...answer, answeredOn: '2026-02-30' }, { ...answer, answeredOn: tomorrow }, { ...answer, answeredOn: '9999-01-01' }]) {
    await put(root, ANSWER, typeof wrong === 'string' ? wrong : JSON.stringify(wrong));
    assert.throws(check, /Anthropic/, JSON.stringify(wrong));
  }
  await put(root, 'elsewhere.json', JSON.stringify(answer));
  await rm(path.join(root, ANSWER));
  await symlink(path.join(root, 'elsewhere.json'), path.join(root, ANSWER));
  assert.throws(check, /Anthropic/, 'a link is not the file');
  await rm(path.join(root, ANSWER));
  await put(root, ANSWER, JSON.stringify(answer));
  assert.equal(check().release, true);
});

test('engine off asks for no answer, a dry run is refused too, and switches that make no sense stop', async (t) => {
  assert.equal((await release(t, { format: 1, tasks: true, engine: false })).check().release, true);
  const dry = await release(t, { format: 1, ...ON }, false);
  assert.throws(dry.check, /Anthropic/, 'a dry run uploads packages, so a warning is not enough');
  await put(dry.root, ANSWER, JSON.stringify(YES));
  assert.equal(dry.check().release, false);
  assert.throws((await release(t, { format: 1, tasks: false, engine: true })).check, { name: 'Error', message: /engine needs/ });
});

test('a job that has run the tests in the committed state runs them in the other two', async (t) => {
  const folder = await temporary(t);
  await put(path.join(folder, 'src'), 'data/switches.json', JSON.stringify({ format: 1, tasks: false, engine: false }));
  assert.deepEqual(otherStates(folder).map(({ name }) => name), ['tasks on', 'tasks and engine on']);
  await put(path.join(folder, 'src'), 'data/switches.json', JSON.stringify({ format: 1, tasks: true, engine: false }));
  assert.deepEqual(otherStates(folder).map(({ name }) => name), ['both switches off', 'tasks and engine on']);
});
