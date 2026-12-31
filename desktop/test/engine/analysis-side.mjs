/** The part of the analysis by the team as the tests of it use it: a real git, an engine in memory, no model. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { textToHash } from '../../src/core/tasks/task.mjs';
import { commands } from '../../src/parts/analysisRun/computer.mjs';
import part from '../../src/parts/analysisRun/part.mjs';
import { createDrafts } from '../../src/services/tasks/drafts.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { bundled, FOLDER, panel } from './run-page.mjs';

export const TEAM = ['emberdoor-core:context-broker', 'emberdoor-dev:security-architect'];
export const OK = { program: 'ok', signedIn: 'ok', plugins: 'ok', version: '2.1.358' };
export const at = '2026-12-25T10:00:00Z';
const { sha256 } = createDigest();

export const complete = (s) => { s.say('ready'); s.say('phase-ended', { status: 'completed' }); s.say('run-ended', { ended: 'finished' }); };
export const fileOf = (s) => path.join(s.orders.at(-1).folder, 'docs/tasks/70/analysis.md');

/** A store in which the notes of the runs cannot be written while `isFull(nth)` says so: `nth` is the number of the write. */
export function full(isFull) {
  const { store } = createMemoryStore();
  let writes = 0;
  return { ...store, async write(collection, ...more) { if (collection === 'analysis-runs') { writes += 1; if (isFull(writes)) throw new Error('the disk is full'); } return store.write(collection, ...more); } };
}
export const calm = () => new Promise((go) => { setTimeout(go, 150); });

export function createSide() {
  const made = [];
  let ui;
  async function open({ text = 'The office wants it.', assigned = true, engine: over = {}, available = 'yes', store = createMemoryStore().store, repo } = {}) {
    const s = repo ?? await repository();
    if (!repo) made.push(s);
    let task = taskFrom({ text, assignees: ['583231'], state: 'Todo' });
    const listeners = [];
    const [orders, told, stopped, answers] = [[], [], [], []];
    let [seq, holds, runs] = [0, [], 0];
    const engine = {
      check: async () => OK, holds: () => holds, heldNow: async () => engine.holds(), subscribe: (hear) => { listeners.push(hear); },
      start: async (order) => { orders.push(order); runs += 1; seq = 0; holds = [{ runId: `run-${runs}`, taskId: order.taskId, state: 'running', folder: order.folder }]; return { state: 'started', runId: `run-${runs}` }; },
      stop: async (...one) => { stopped.push(one); return 'stopped'; }, question: async (id) => ({ id, about: 'permission', tool: 'Bash', lines: [{ name: 'command', text: 'npm test' }], whole: true, print: 'p' }),
      answer: async (...one) => { answers.push(one); return 'taken'; }, ...over,
    };
    const project = { folder: () => s.folder, need: () => s.folder, seen: ({ project: asked }) => { assert.equal(asked, s.folder); return s.folder; }, changing: (act) => act };
    const facts = { mapped: ['planned'], analysis: null, delivery: null, me: { provider: 'github', accountId: assigned ? '583231' : '9' }, approvals: [], run: null, unread: [] };
    const drafts = createDrafts({ dataStore: store, project });
    const given = { ...s.given, project, dataStore: store, tell: (name) => told.push(name), tasks: { store: { read: async (id) => (id === task.id ? task : null) }, facts: { read: async () => ({ ...facts, task, taskNow: sha256(textToHash(task)) }) }, drafts }, engine };
    const all = commands(given, { ask: async () => ({ agents: TEAM.map((id) => ({ id, does: 'x', available })) }), stepOf: () => ({ action: assigned ? 'analysis' : 'taskTake' }), now: () => new Date(at) });
    const say = (kind, more = {}) => { seq += 1; if (kind === 'run-ended') holds = []; for (const hear of listeners) hear({ v: 1, runId: `run-${runs}`, taskId: task.id, seq, at, kind, ...more }); };
    const request = (more) => ({ project: s.folder, id: task.id, ...more });
    const start = (more) => all['analysisRun.start'](request({ depth: 'full', choices: {}, note: '', limit: 5, ...more }));
    const read = () => all['analysisRun.read'](request());
    const over_ = async () => { for (let i = 0; i < 400; i += 1) { const now = await read(); if (!['going', 'finishing'].includes(now.run?.state)) return now; await new Promise((go) => { setTimeout(go, 10); }); } throw new Error('it did not finish'); };
    /** What anybody who can write on the platform does between two readings. */
    const change = (more) => { task = { ...task, ...more, fields: { ...task.fields, ...more.fields } }; };
    return { ...s, task, change, all, orders, told, stopped, answers, drafts, store, say, request, start, read, settled: over_, repo: s };
  }
  const page = (s, language) => panel({ ui: ui.ui, part, taskId: s.task.id, language, others: ['engineCheck', 'workspace'], open: (session, id) => session.readAnalysisRun(id),
    all: Object.fromEntries(Object.entries(s.all).map(([name, act]) => [name, (request) => act({ ...request, project: request.project === FOLDER ? s.folder : request.project })])) });
  return {
    open, page,
    async prepare() { ui = await bundled('analysisRun'); },
    async done() { await Promise.all(made.map((one) => one.done())); await ui.remove(); },
  };
}
