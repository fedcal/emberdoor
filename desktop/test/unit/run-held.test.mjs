/** A folder that may still be at work (E-39, REQ-DESK-275): what a person reads, asks for and declares, on the real port and the real release. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../../src/core/engine/port.mjs';
import { STEPS } from '../../src/core/tasks/steps.mjs';
import { commands } from '../../src/parts/runHeld/computer.mjs';
import part from '../../src/parts/runHeld/part.mjs';
import { createRelease } from '../../src/services/engine/release.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { handClock } from '../engine/clock.mjs';
import { bundled, FOLDER, panel } from '../engine/run-page.mjs';
import { print } from '../engine/stand-in.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const TASK = 'jira:example.atlassian.net/PRE#PRE-70';
const WHERE = '/home/luca/emberdoor-work/orders-1a2b3c4d/work/PRE-70';
const left = (more = {}) => ({ folder: WHERE, taskId: TASK, phase: 'code', runId: 'r-old', since: '2026-12-25T10:12:00Z', ...more });
let made;
before(async () => { made = await bundled('runHeld'); });
after(() => made.remove());

/** `rows` are the programs that an earlier start of the app has left. `stops` says how each stop goes. */
async function open(rows, { yes = true, stops = () => new Promise(() => {}), isFull = false, language } = {}) {
  const clock = handClock();
  const { store } = createMemoryStore();
  const dialogs = [];
  const kept = createHistory({ dataStore: store });
  const history = { ...kept, add: async (...one) => { if (isFull) throw new Error('disk full'); return kept.add(...one); } };
  const program = { check: async () => ({}), start: async () => ({ state: 'started' }), answer: async () => 'taken', tell: async () => 'taken', stop: stops, left: async () => rows, forget: async () => {} };
  let id = 0;
  const port = createEngine({ program, clock, newId: () => `r-${(id += 1)}`, print, approved: async () => true, resultsNow: async () => '', delivered: async () => 'passed', branchNow: async () => '', note: () => {} });
  await clock.advance(1);
  const engine = { ...port, release: createRelease({ engine: port, history, dataStore: store, askToConfirm: async (one) => { dialogs.push(one); return typeof yes === 'function' ? yes() : yes; }, person: 'Marta Riva', now: () => '2026-12-25T10:17:00Z', time: (one) => one }) };
  const told = [];
  const all = commands({ project: { seen: () => FOLDER }, engine, tell: (name) => told.push(name) }, { now: () => new Date('2026-12-25T10:16:00Z') });
  const page = await panel({ ui: made.ui, part, all, taskId: TASK, language, open: (session, one) => session.readHeld(one) });
  return { ...page, clock, engine, dialogs, history: kept, told, all };
}
const settle = async (clock, work) => { const done = work(); await clock.advance(10_001); return done; };

test('it is in every step of a task, and draws nothing where no folder is in doubt', async () => {
  assert.deepEqual(part.panel.steps, [...STEPS]);
  assert.equal(part.panel.cards, true, 'no title around nothing');
  assert.equal((await open([])).words(), '');
  assert.equal((await open([left({ taskId: 'jira:example.atlassian.net/PRE#PRE-71' })])).words(), '', 'that of another task is on the page of that task');
});

test('it says since when, in which folder and why, and after a crash it can only look again', async () => {
  const s = await open([left()]);
  assert.match(s.words(), /A folder that is still taken[\s\S]*nothing else starts here[\s\S]*Not known whether it still works[\s\S]*Since when[\s\S]*Dec 25[\s\S]*In which folder[\s\S]*pre-70|PRE-70/);
  assert.match(s.words(), /closed suddenly while Claude Code was working/);
  assert.match(s.words(), /See if it is still there/);
  assert.match(s.words(), /It does not free itself[\s\S]*How to look[\s\S]*Restart the computer/i);
  const italian = await open([left()], { language: 'it' });
  assert.match(italian.words(), /Una cartella ancora occupata[\s\S]*Guarda se c’è ancora[\s\S]*Libera la cartella…/);
});

test('without an answer it stays taken, and the page says when it was tried', async () => {
  const s = await open([left()]);
  await settle(s.clock, () => s.press('held-stop-0'));
  assert.match(s.words(), /No answer[\s\S]*Last try[\s\S]*25/);
  assert.equal(s.engine.holds().length, 1);
});

test('when the program is gone the folder is free, and the page says so', async () => {
  const s = await open([left()], { stops: async () => {} });
  await s.press('held-stop-0');
  assert.deepEqual(s.engine.holds(), []);
  assert.match(s.words(), /The folder is free[\s\S]*Nobody works in that folder any more/);
  assert.ok(s.told.includes('task'), 'the step of the task is another');
});

test('a person frees it in a dialog of the system, the history says who, and what changed has to be read', async () => {
  const s = await open([left()]);
  await s.press('held-release-0');
  assert.equal(s.dialogs.length, 1);
  assert.deepEqual(s.engine.holds(), []);
  const { entries: [line] } = await s.history.read(TASK);
  assert.deepEqual([line.what, line.by, line.folder, line.runId], ['engine-release', 'Marta Riva', WHERE, 'r-old']);
  assert.match(s.words(), /You freed it[\s\S]*Before you start again, read what changed/);
});

test('a no, news that arrives meanwhile and a history that cannot be written leave it as it is', async () => {
  const no = await open([left()], { yes: false });
  await no.press('held-release-0');
  assert.deepEqual([no.engine.holds().length, no.status()], [1, 'runHeld.said.declined']);

  const full = await open([left()], { isFull: true });
  await full.press('held-release-0');
  assert.equal(full.engine.holds().length, 1);
  assert.match(full.words(), /The folder was not freed[\s\S]*could not be written in the history/);

  const busy = await open([left()]);
  busy.engine.release = async () => 'running';
  await busy.press('held-release-0');
  assert.match(busy.words(), /The folder was not freed[\s\S]*the program is at work/);
});

test('two programs are two cards, and each has its own confirmation', async () => {
  const s = await open([left(), left({ runId: 'r-late', since: '2026-12-25T10:14:00Z' })]);
  assert.match(s.words(), /Two programs|2 programs/);
  await s.press('held-release-1');
  assert.deepEqual(s.engine.holds().map(({ runId }) => runId), ['r-old']);
  assert.equal(s.dialogs.length, 1);
  assert.match(s.words(), /The other one may still be at work/);
});

test('what an earlier start left without a task, a folder, a phase or a time is in the way of every task, and is shown on each', async () => {
  const s = await open([{ folder: null, taskId: null, phase: null, runId: null, since: null }]);
  assert.match(s.words(), /Nobody knows which folder[\s\S]*Nobody knows since when|Nobody knows since when[\s\S]*Nobody knows which folder/);
  await s.press('held-release-0');
  assert.deepEqual(s.engine.holds(), []);
});

test('only a run that is shown for this task can be stopped or freed', async () => {
  const s = await open([left()]);
  for (const name of ['runHeld.stop', 'runHeld.release']) await assert.rejects(s.all[name]({ project: FOLDER, id: 'jira:example.atlassian.net/PRE#PRE-71', runId: 'r-old' }), { message: 'held-no-more' });
});
