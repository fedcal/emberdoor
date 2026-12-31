/**
 * What the app adds around the engine: the dialogs that free a folder, allow something and let agents into a project
 * (src/services/engine/), and all of it put together (src/main/engine.mjs), with a program that stands for Claude Code.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as files from '../../src/computer/files.mjs';
import { spawnAlone } from '../../src/computer/run.mjs';
import { createEngineSide } from '../../src/main/engine.mjs';
import { createApproved } from '../../src/services/engine/approved.mjs';
import { readApproved } from '../../src/computer/engine/approved-files.mjs';
import { createClaudeProgram } from '../../src/computer/engine/claude/index.mjs';
import { createMarks } from '../../src/computer/engine/claude/marks.mjs';
import { bornOf } from '../../src/computer/engine/claude/family.mjs';
import { PHASES } from '../../src/core/engine/events.mjs';
import { createEngine } from '../../src/core/engine/port.mjs';
import { createAskToConfirm } from '../../src/main/confirm.mjs';
import { translator } from '../../src/locales/index.mjs';
import WORDS from '../../src/parts/engineCheck/words.mjs';
import { assemble } from '../../src/main/wiring.mjs';
import { loadFile } from '../../src/main/commands.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { definePart } from '../../src/core/part.mjs';
import { hostToAssemble } from '../host.mjs';
import { createAnswer, dialogsOf } from '../../src/services/engine/allow.mjs';
import { createFirstRun } from '../../src/services/engine/first-run.mjs';
import { createRelease, RELEASES } from '../../src/services/engine/release.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { first, isThere, result, until } from '../engine/claude-bench.mjs';
import { createProject, DOCUMENT, TASK, WHOLE } from '../engine/claude-project.mjs';
import { ORDER, print } from '../engine/stand-in.mjs';
import '../engine/seats.checks.mjs';

const RUN = '5f7f3a52-9f0f-4a44-8a7b-0c4d2f6f1b11';
const AT = '2026-12-25T10:00:00Z';
const HOLD = Object.freeze({ folder: '/work/orders', taskId: ORDER.taskId, phase: 'code', runId: RUN, since: AT, state: 'may-still-run' });

/** The texts of the app, with those of the engine also when its switch is off. */
const inWords = (language) => { const t = translator(language); return (key, values = {}) => (Object.hasOwn(WORDS[language], key) ? WORDS[language][key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all)) : t(key, values)); };

/** The real dialog of the app with a window that is not there. `answers`: which button is pressed, one after the other; true is the second. */
function person(answers, language = 'en') {
  const shown = [];
  const given = [...answers];
  const dialog = { async showMessageBox(_window, box) { shown.push(box); const next = given.shift(); return { response: await (typeof next === 'function' ? next() : next) ? 1 : 0 }; } };
  return { shown, askToConfirm: createAskToConfirm({ dialog, window: () => null, translate: () => inWords(language) }) };
}

/** A port with one hold. */
function held(hold = HOLD) {
  let holds = [hold];
  const calls = [];
  return { calls, let: (next) => { holds = next; }, holds: () => holds, async release(folder, given) { calls.push([folder, given]); if (holds.length === 0) return 'free'; holds = []; return 'released'; } };
}
const releaseWith = (engine, askToConfirm, { store = createMemoryStore().store, history = createHistory({ dataStore: store }) } = {}) => ({ store, history, release: createRelease({ engine, history, dataStore: store, askToConfirm, person: 'maria', now: () => AT, time: (at) => at }) });

test('every dialog says the same in both languages', () => {
  const names = (text) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();
  assert.deepEqual(Object.keys(WORDS.en), Object.keys(WORDS.it));
  for (const [key, text] of Object.entries(WORDS.en).filter(([key]) => key.startsWith('confirm.'))) assert.deepEqual(names(text), names(WORDS.it[key]), key);
  for (const phase of PHASES) assert.ok(WORDS.en[`confirm.engine.phase.${phase}`], phase);
});

test('a yes is written in the history of the task, and only then is the folder freed', async () => {
  for (const language of ['en', 'it']) {
    const { shown, askToConfirm } = person([true], language);
    const engine = held();
    const { release, history } = releaseWith(engine, askToConfirm);
    assert.equal(await release(HOLD.folder, { runId: RUN, by: 'somebody else', at: '1999-01-01T00:00:00Z' }), 'released');
    assert.deepEqual(engine.calls, [[HOLD.folder, { runId: RUN, by: 'maria', at: AT }]]);
    assert.deepEqual((await history.read(HOLD.taskId)).entries, [{ at: AT, what: 'engine-release', by: 'maria', folder: HOLD.folder, runId: RUN, since: AT }]);
    const [{ detail, buttons, defaultId, cancelId }] = shown;
    assert.deepEqual([buttons.length, defaultId, cancelId], [2, 0, 0], 'the safe button is the first');
    for (const part of [HOLD.folder, 'PRE-70', AT]) assert.ok(detail.includes(part), part);
  }
});

test('a no, a closed dialog, a dialog that fails and a history that cannot be written free nothing', async () => {
  const failing = { add: async () => { throw new Error('the disk is full'); } };
  const engine = held();
  assert.equal(await releaseWith(engine, person([false]).askToConfirm).release(HOLD.folder, { runId: RUN }), 'declined');
  await assert.rejects(releaseWith(engine, async () => { throw new Error('no window'); }).release(HOLD.folder, { runId: RUN }), /no window/);
  await assert.rejects(releaseWith(engine, person([true]).askToConfirm, { history: failing }).release(HOLD.folder, { runId: RUN }), /disk is full/);
  assert.deepEqual([engine.calls, engine.holds().length], [[], 1]);
});

test('a hold without a task is written in the list of releases, with the same rule', async () => {
  const nowhere = { ...HOLD, folder: null, taskId: null, phase: null, since: null, runId: 'left-1' };
  const memory = createMemoryStore();
  const { shown, askToConfirm } = person([true, true]);
  const { release, store } = releaseWith(held(nowhere), askToConfirm, { store: memory.store });
  assert.equal(await release(null, { runId: 'left-1' }), 'released');
  await releaseWith(held(nowhere), askToConfirm, { store }).release(null, { runId: 'left-1' });
  const line = { at: AT, by: 'maria', folder: null, runId: 'left-1', since: null };
  assert.deepEqual((await store.read(RELEASES)).content.value, [line, line]);
  assert.match(shown[0].detail, /any of them/);
  const engine = held(nowhere);
  const full = { ...store, write: async () => { throw new Error('the disk is full'); } };
  await assert.rejects(releaseWith(engine, person([true]).askToConfirm, { store: full }).release(null, { runId: 'left-1' }), /disk is full/);
  assert.deepEqual(engine.calls, []);
});

test('nobody is asked about what is not in doubt, and what went by itself while the dialog was open is not written', async () => {
  for (const hold of [{ ...HOLD, state: 'running' }, { ...HOLD, runId: 'r-other' }]) {
    const { shown, askToConfirm } = person([]);
    await releaseWith(held(hold), askToConfirm).release(HOLD.folder, { runId: RUN });
    assert.equal(shown.length, 0);
  }
  const nobody = held();
  const asked = person([true]);
  await assert.rejects(createRelease({ engine: nobody, askToConfirm: asked.askToConfirm, person: undefined, dataStore: createMemoryStore().store, now: () => AT, time: (at) => at })(HOLD.folder, { runId: RUN }), /nobody knows/);
  assert.deepEqual([asked.shown, nobody.calls], [[], []]);
  const engine = held();
  const { release, history } = releaseWith(engine, person([() => { engine.let([]); return true; }]).askToConfirm);
  assert.equal(await release(HOLD.folder, { runId: RUN }), 'free');
  assert.deepEqual((await history.read(HOLD.taskId)).entries, []);
});

test('after a crash of the app a program that is still there holds its folder, is not ended by its number, and once released is not named again', { skip: process.platform === 'win32' && 'the time a program began is not read there' }, async (t) => {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-release-')));
  const alone = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', detached: true });
  t.after(async () => { alone.kill('SIGKILL'); await rm(home, { recursive: true, force: true }); });
  const order = { ...ORDER, folder: path.join(home, 'project') };
  await createMarks(home).keep({ runId: RUN, order, pid: alone.pid, born: await bornOf(alone.pid), since: AT });
  // One of a program that is gone is only cleared away.
  await createMarks(home).keep({ runId: 'gone', order, pid: 2 ** 22 + 7, born: null, since: AT });
  const started = [];
  const open = () => {
    const program = createClaudeProgram({ directory: home, check: async () => ({ program: 'missing' }), describe: async () => ({}), note: () => {}, start: (...given) => { started.push(given); return null; } });
    return createEngine({ program, clock: { now: Date.now, after: (ms, act) => { const timer = setTimeout(act, ms); return () => clearTimeout(timer); } }, newId: () => '0c4d2f6f-9f0f-4a44-8a7b-5f7f3a521b11', print, approved: async () => true, resultsNow: async () => '', delivered: async () => 'passed', branchNow: async () => '', note: () => {} });
  };
  const engine = open();
  assert.deepEqual(await engine.start(order), { state: 'no', reason: 'may-still-run' });
  assert.deepEqual(engine.holds(), [{ folder: order.folder, taskId: order.taskId, phase: 'code', runId: RUN, since: AT, state: 'may-still-run' }]);
  await assert.rejects(engine.stop(RUN, 'now'));
  assert.deepEqual([isThere(alone.pid), started], [true, []]);
  assert.equal(await releaseWith(engine, person([true]).askToConfirm).release(order.folder, { runId: RUN }), 'released');
  // The start gets as far as the check of the program, so the folder is free.
  assert.deepEqual([await engine.start(order), engine.holds()], [{ state: 'no', reason: 'program-missing' }, []]);
  const again = open();
  assert.deepEqual([await again.start(order), again.holds(), isThere(alone.pid)], [{ state: 'no', reason: 'program-missing' }, [], true]);
});

const permission = (lines, more = {}) => ({ about: 'permission', tool: 'Bash', whole: true, print: 'p-1', lines, ...more });
function asking(question, answers) {
  const calls = [];
  let reads = 0;
  const { shown, askToConfirm } = person(answers);
  const answer = createAnswer({ askToConfirm, engine: { async question() { reads += 1; return typeof question === 'function' ? question(reads) : question; }, async answer(...given) { calls.push(given); return 'taken'; } } });
  return { answer, calls, shown, reads: () => reads };
}

test('the text in the dialog and what the yes gives back come from one reading of the question', async () => {
  // Another reading would say something else.
  const it = asking((time) => permission([{ name: 'command', text: time === 1 ? 'npm test' : 'rm -rf /' }, { name: 'command', text: 'echo done' }], { print: `p-${time}` }), [true]);
  assert.equal(await it.answer('q-1', { allow: true, shown: 'p-1' }), 'taken');
  assert.deepEqual([it.calls, it.reads()], [[['q-1', { allow: true, shown: 'p-1' }]], 1]);
  assert.deepEqual(it.shown[0].detail.split('\n').slice(0, 2), ['command: npm test', 'command: echo done']);
  assert.match(it.shown[0].title, /Bash/);
});

test('a no in the dialog answers nothing, and what is no yes to a whole permission goes to the port as it is', async () => {
  const no = asking(permission([{ name: 'command', text: 'ls' }]), [false]);
  assert.deepEqual([await no.answer('q-1', { allow: true, shown: 'p-1' }), no.calls], ['declined', []]);
  for (const [question, reply] of [[permission([]), { allow: false }], [permission([], { whole: false }), { allow: true, shown: 'p-1' }], [permission([]), { allow: true, shown: 'p-2' }], [null, { allow: true, shown: 'p-1' }], [{ about: 'choice', whole: true, print: 'p-1' }, { choices: { a: ['b'] }, shown: 'p-1' }]]) {
    const it = asking(question, [true]);
    await it.answer('q-1', reply);
    assert.deepEqual([it.calls, it.shown.length], [[['q-1', reply]], 0]);
  }
});

test('a long permission is shown whole, in several dialogs, or cannot be allowed', async () => {
  const lines = Array.from({ length: 30 }, (_, i) => ({ name: 'content', text: `line ${i} ${'x'.repeat(i === 7 ? 400 : 3)}` }));
  const it = asking(permission(lines), [true, true, true]);
  assert.equal(await it.answer('q-1', { allow: true, shown: 'p-1' }), 'taken');
  const said = it.shown.map(({ detail }) => detail).join('\n').replace(/\n\s+/g, '');
  for (const { text } of lines) assert.ok(said.includes(text), text.slice(0, 10));
  assert.deepEqual([it.shown.length, dialogsOf(permission(lines)).length], [2, 2]);
  const half = asking(permission(lines), [true, false]);
  assert.deepEqual([await half.answer('q-1', { allow: true, shown: 'p-1' }), half.calls], ['declined', []]);
  const long = asking(permission(Array.from({ length: 200 }, () => lines[0])), [true]);
  await assert.rejects(long.answer('q-1', { allow: true, shown: 'p-1' }), /question-too-long/);
  assert.deepEqual([long.shown, long.calls], [[], []]);
});

test('before the first run in a project the person is asked once, and told that nothing of the project counts', async () => {
  const { store } = createMemoryStore();
  const run = (answers, language) => { const { shown, askToConfirm } = person(answers, language); return { shown, before: createFirstRun({ mainOf: async (folder) => folder.replace(/-work$/, ''), dataStore: store, askToConfirm }).before }; };
  for (const [language, words] of [['en', /skills and agents/], ['it', /skill e agenti/]]) {
    const no = run([false], language);
    assert.deepEqual([await no.before('/p-work'), no.shown.length], ['declined', 1]);
    assert.match(no.shown[0].detail, words);
    assert.doesNotMatch(no.shown[0].detail, /brings no|non porta/);
  }
  assert.equal(await run([true]).before('/p-work'), null);
  const same = run([]);
  assert.deepEqual([await same.before('/p'), await same.before('/p-work'), same.shown.length], [null, null, 0]);
  assert.equal(await run([false]).before('/other'), 'declined');
});

test('an approval holds only as a yes to what is there now, all of it read', async () => {
  const sha = (letter) => `sha256:${letter.repeat(64)}`;
  const analysis = { version: 2, document: sha('a'), blocking: 0, missing: [] };
  const FILE = 'docs/tasks/70/approvals/1.json';
  const given = (answer, more, valid = true, file = FILE) => ({ file, valid, approval: { schema: 'approval.v1', subject: { kind: 'analysis', id: '70', version: 2, document: sha('a'), task: sha('b'), ...more }, answer, by: { provider: 'github', accountId: '1' }, ownWork: false, at: AT, enforcement: 'stated' } });
  const task = { id: 'github:example/orders#70', key: '70', source: { provider: 'github' }, fields: { state: { read: 'Done' }, assignees: { read: [] } } };
  const there = { documents: [sha('a')], approval: JSON.stringify(given('yes').approval) };
  const asks = [];
  const holds = (more, approval = FILE, found = there) => createApproved(async () => (more === null ? null : { task, taskNow: sha('b'), analysis, approvals: [given('yes')], delivery: null, mapped: null, run: null, me: null, unread: [], ...more }), async (...asked) => { asks.push(asked); return found; }, async () => 'ok')({ taskId: task.id, approval, folder: '/w' });
  assert.equal(await holds({}), true);
  // The platform, the delivery record and a run say something else, and that is not what is asked.
  assert.equal(await holds({ mapped: ['planned'], delivery: { state: 'cancelled' }, unread: ['delivery'] }), true);
  const not = {
    'no task': null, 'no service of the approvals': { approvals: null }, 'nobody answered': { approvals: [] }, 'not valid': { approvals: [given('yes', {}, false)] }, 'a no after it': { approvals: [given('yes'), given('no')] }, 'taken back': { approvals: [given('yes'), given('withdrawn')] },
    'another analysis': { approvals: [given('yes', { document: sha('c') })] }, 'another text': { approvals: [given('yes', { task: sha('c') })] }, 'a point is open': { analysis: { ...analysis, blocking: 1 } }, 'a part is missing': { analysis: { ...analysis, missing: ['goal'] } }, 'no analysis': { analysis: null }, 'not read': { unread: ['approvals'] },
  };
  for (const [why, more] of Object.entries(not)) assert.equal(await holds(more), false, why);
  // The order names the yes that it goes by, and that has to be the one that counts now.
  const later = { approvals: [given('yes'), given('yes', {}, true, 'docs/tasks/70/approvals/2.json')] };
  assert.deepEqual([await holds(later), await holds(later, 'docs/tasks/70/approvals/2.json')], [false, true]);
  for (const other of ['docs/tasks/70/approvals/7.json', 'docs/tasks/71/approvals/1.json', '../70/approvals/1.json', null]) assert.equal(await holds({}, other), false, String(other));
  assert.equal(await holds({ approvals: [given('yes', {}, true, undefined)] }, 'undefined'), false, 'an answer that names no file proves nothing');
  // The folder of the order has to have the very document and the very answer: another worktree has another.
  assert.deepEqual(asks[0], ['/w', '70', FILE]);
  const no = JSON.stringify(given('no').approval);
  for (const other of [{ documents: [sha('c')] }, { documents: [] }, { approval: null }, { approval: no }, { approval: '{' }]) assert.equal(await holds({}, FILE, { ...there, ...other }), false, JSON.stringify(other));
});

test('the folder of an order is read as it is on the disk, and a line that ends as on Windows changes nothing', async (t) => {
  const { folder, put } = await createProject(t);
  const [NAME, ANSWER] = ['docs/tasks/PRE-70/analysis.md', 'docs/tasks/PRE-70/approvals/1.json'];
  const sha = (text) => `sha256:${createHash('sha256').update(text).digest('hex')}`;
  assert.deepEqual(await readApproved(folder, 'PRE-70', ANSWER), { documents: [sha('# Analysis\n')], approval: null });
  await put(NAME, 'one\r\ntwo\r\n');
  await put(ANSWER, '{}');
  const found = await readApproved(folder, 'PRE-70', ANSWER);
  assert.deepEqual([found.documents.includes(sha('one\ntwo\n')), found.documents.includes(sha('one\r\ntwo\r\n')), found.approval], [true, true, '{}']);
  await put('docs/tasks/PRE-70/analisi.md', 'due');
  assert.deepEqual((await readApproved(folder, 'PRE-70', ANSWER)).documents, [], 'two documents are none');
  assert.deepEqual(await readApproved(folder, 'PRE-71', ANSWER.replace('70', '71')), { documents: [], approval: null });
  if (process.platform === 'win32') return;
  await rm(path.join(folder, ANSWER));
  await symlink(path.join(folder, 'src', 'a.txt'), path.join(folder, ANSWER));
  assert.equal((await readApproved(folder, 'PRE-70', ANSWER)).approval, null, 'a link is not followed');
});

const STAND_IN = fileURLToPath(new URL('../engine/claude.mjs', import.meta.url));

/** The whole side as main.mjs makes it, on a real project, with a program that stands for Claude Code: the real one is never looked for. */
async function wholeSide(t, answers, latest = async () => 'ok') {
  const project = await createProject(t);
  const [bin, scenario, data] = ['bin', 'scenario.json', 'data'].map((name) => path.join(project.home, name));
  await mkdir(bin);
  const claude = path.join(bin, 'claude');
  await writeFile(claude, `#!/bin/sh\n[ "$*" = "auth status" ]\n`);
  await chmod(claude, 0o755);
  await writeFile(scenario, JSON.stringify({ seen: path.join(project.home, 'seen.jsonl'), first: [first()], work: [{ wait: 1_500 }, result(), { leave: true }] }));
  const machine = await project.describe();
  const isFile = async (file) => (path.basename(file).startsWith('claude') ? file === claude : files.isFile(file));
  const workbench = { describe: async () => ({ ...machine, searchPath: `${bin}${path.delimiter}${machine.searchPath}`, files: { ...files, isFile } }) };
  const { shown, askToConfirm } = person(answers);
  const { store } = createMemoryStore();
  const quits = [];
  const started = [];
  const side = await createEngineSide({
    electron: { app: { getPath: () => data } }, dataStore: store, workbench, about: { person: 'maria' }, askToConfirm, settings: { get: () => ({ language: 'en' }) }, onQuit: (act) => quits.push(act),
    tasks: { approvals: { latest }, facts: { read: async () => null }, history: createHistory({ dataStore: store }) },
  }, { start: (file, args, options) => { started.push(file); return spawnAlone(process.execPath, [STAND_IN, scenario, ...args], options); } });
  t.after(() => Promise.all(quits.map((quit) => quit())));
  const events = [];
  side.engine.subscribe((event) => events.push(event));
  return { ...project, ...side, shown, started, claude, events, quits };
}
const UNIX = process.platform === 'win32' && 'the program that stands for Claude Code is a script of a shell';

test('put together: a person lets agents in, a run delivers an analysis, and a phase that needs an approval does not start', { skip: UNIX }, async (t) => {
  const it = await wholeSide(t, [false, true]);
  assert.deepEqual(await it.engine.start(it.order('analysis')), { state: 'no', reason: 'declined' });
  assert.deepEqual([it.started, it.engine.holds()], [[], []]);
  const told = [];
  it.runs.watch((id) => told.push(id));
  const { state, runId } = await it.engine.start(it.order('analysis'));
  assert.deepEqual([state, it.started, it.runs.of(TASK)], ['started', [it.claude], { phase: 'analysis', waiting: 0 }]);
  assert.deepEqual(await it.engine.start(it.order('analysis')), { state: 'no', reason: 'running' });
  await it.put(DOCUMENT, WHOLE);
  await it.hand(1, { run: runId, artifacts: [{ path: DOCUMENT }] });
  await until(() => it.engine.holds().length === 0);
  assert.deepEqual(it.events.filter(({ kind }) => kind === 'phase-ended' || kind === 'run-ended').map(({ kind, status, ended }) => [kind, status ?? ended]), [['phase-ended', 'completed'], ['run-ended', 'finished']]);
  assert.deepEqual([it.runs.of(TASK), told.length > 0, it.shown.length], [null, true, 2]);
  assert.deepEqual(await it.engine.start({ ...it.order('code'), approval: 'docs/tasks/PRE-70/approvals/1.json' }), { state: 'no', reason: 'not-approved' });
  assert.equal(it.started.length, 1);
});

test('put together: before a phase that needs an approval the platform is asked about that task, and without its answer nothing starts', { skip: UNIX }, async (t) => {
  const asked = [];
  const it = await wholeSide(t, [true], async (id) => { asked.push(id); return 'not-fetched'; });
  assert.deepEqual(await it.engine.start({ ...it.order('code'), approval: 'docs/tasks/PRE-70/approvals/1.json' }), { state: 'no', reason: 'platform-not-read' });
  assert.deepEqual([asked, it.started, it.engine.holds()], [[TASK], [], []]);
});

test('put together: when the app closes, what it started ends with it', { skip: UNIX }, async (t) => {
  const it = await wholeSide(t, [true]);
  assert.equal((await it.engine.start(it.order('checks'))).reason, 'not-approved');
  assert.equal((await it.engine.start(it.order('draft'))).state, 'started');
  await Promise.all(it.quits.map((quit) => quit()));
  await until(() => it.engine.holds().length === 0);
  assert.equal(it.events.findLast(({ kind }) => kind === 'run-ended').ended, 'stopped');
});

test('through the real wiring of the app, a folder that a crash left is freed by the person of this computer', async (t) => {
  const data = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-wired-')));
  t.after(() => rm(data, { recursive: true, force: true }));
  // This process stands for the one that was left: it is there, and it began when it began.
  await createMarks(path.join(data, 'engine-processes')).keep({ runId: RUN, order: { ...ORDER, folder: '/work/orders' }, pid: process.pid, born: await bornOf(process.pid), since: AT });
  const { store } = createMemoryStore();
  const { shown, askToConfirm } = person([true]);
  let given;
  const files = { 'computer/tasks/index.mjs': { createAdapters: () => ({}) }, 'parts/probe/computer.mjs': { commands: (all) => { given = all; return { 'probe.read': async () => null }; } } };
  await assemble({
    ...hostToAssemble({ electron: { app: { getPath: () => data } }, dataStore: store, askToConfirm }), cycle: createDemoCycle(), person: 'maria', askPerson: async () => false,
    parts: [definePart({ id: 'probe', commands: ['probe.read'] })], on: { tasks: true, engine: true }, load: async (file) => files[file] ?? loadFile(file),
  });
  await until(() => given.engine.holds().length === 1);
  assert.equal(await given.engine.release('/work/orders', { runId: RUN }), 'released');
  assert.deepEqual([shown.length, given.engine.holds()], [1, []]);
  const [line] = (await given.tasks.history.read(ORDER.taskId)).entries;
  assert.deepEqual([line.what, line.by, line.runId], ['engine-release', 'maria', RUN]);
});
