/**
 * The engine with its adapter, as an `EngineSide` (interface 3 of docs/requirements/app-tasks-interfaces.md): it puts together
 * the port, Claude Code behind it, what looks at a result, and the dialogs of the system. It makes the one check of the app.
 *
 * What the parts get as `engine` is the port with three calls that ask the person first: `start` each time, `answer` before a
 * yes, and `release` before a folder is freed. Each can answer `declined`.
 */
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { readApproved } from '../computer/engine/approved-files.mjs';
import { createEngineCheck } from '../computer/engine/check.mjs';
import { createBranch } from '../computer/engine/claude/branch.mjs';
import { createHandoffs } from '../computer/engine/claude/handoffs.mjs';
import { createClaudeProgram } from '../computer/engine/claude/index.mjs';
import { createQuestions } from '../computer/engine/claude/questions.mjs';
import { createResults } from '../computer/engine/claude/results.mjs';
import { createTrace } from '../computer/engine/claude/trace.mjs';
import { createPlace } from '../computer/engine/place.mjs';
import { locateNode } from '../computer/locate.mjs';
import { timeOf } from '../core/engine/events.mjs';
import { createEngine } from '../core/engine/port.mjs';
import { when } from '../core/when.mjs';
import { createAnswer } from '../services/engine/allow.mjs';
import { createApproved } from '../services/engine/approved.mjs';
import { createRelease } from '../services/engine/release.mjs';
import { createRuns } from '../services/engine/runs.mjs';
import { createStart } from '../services/engine/start.mjs';

/**
 * Whether an agent may ask the person. Off until the trial X2 has seen the question tool work with the real program: until
 * then Claude Code refuses by itself what would need a yes (ADR-0014, first step).
 */
const ASKS = false;
const TASKS = /^task(?:s-|-history$)/;

const clock = Object.freeze({ now: Date.now, after(ms, act) { const timer = setTimeout(act, ms); return () => clearTimeout(timer); } });
/** Names only: nothing that a task, a project or a program said. */
const note = (name) => console.error(`engine: ${name}`);

/** The port in front of the person's own Claude Code. `start` replaces what starts a program: a test, and scripts/engine-trial.mjs, which writes down what the program says. */
export function createPort({ describe, directory, engineCheck, approved, asks, start }) {
  const branch = createBranch({ describe });
  const readerFor = createTrace({ describe, mainOf: branch.mainOf });
  const node = async () => (await locateNode(await describe({ project: null }))).program ?? null;
  const program = createClaudeProgram({
    check: engineCheck.check, describe, directory, note, start,
    questions: asks ? createQuestions({ node, note }) : null, handoffs: createHandoffs({ readerFor, note }),
  });
  const results = createResults({ branch, readerFor });
  const print = (text) => createHash('sha256').update(text).digest('hex');
  return { program, port: createEngine({ program, clock, newId: randomUUID, print, approved, ...results, note }) };
}

/**
 * Who was brought into a team or taken out of it, as the team file of the task says. The reader is given by the part of the
 * team when its commands are made; with that part switched off nobody can say, and no seat is taken or freed.
 */
const teamOf = async (task) => (await import('../computer/engine/team-of.mjs')).teamOf(task);

export async function createEngineSide({ electron, dataStore, workbench, tasks, about, askToConfirm, settings, onQuit }, { asks = ASKS, start } = {}) {
  const describe = (about) => workbench.describe(about);
  const engineCheck = createEngineCheck({ describe });
  const directory = () => path.join(electron.app.getPath('userData'), 'engine-processes');
  const factsOf = (id) => tasks.facts.read(id);
  /** For the seats, which have no page in front of them. */
  const wholeFactsOf = (id) => tasks.facts.read(id, { waits: true });
  const approved = createApproved(factsOf, readApproved, (id) => tasks.approvals.latest(id));
  const { program, port } = createPort({ describe, directory, engineCheck, approved, asks, start });
  onQuit(program.close);

  const now = () => timeOf(Date.now());
  const time = (at) => when(at, settings.get().language);
  const number = (value) => new Intl.NumberFormat(settings.get().language, { maximumFractionDigits: 10 }).format(value);
  const engine = Object.freeze({
    ...port,
    start: createStart({ port, ...createPlace({ describe }), factsOf: (id) => tasks.facts.read(id, { fresh: true }), approved, dataStore, askToConfirm, number, note }),
    answer: createAnswer({ engine: port, askToConfirm }),
    release: createRelease({ engine: port, history: tasks.history, dataStore, askToConfirm, person: about.person, now, time }),
  });
  const { runs } = createRuns({
    engine: port, factsOf: wholeFactsOf, teamOf, note, onDelivery: (listener) => tasks.record?.watch(listener),
    onRecord: (listener) => dataStore.subscribe(({ collection, id }) => { if (TASKS.test(collection) && typeof id === 'string') listener(id); }),
  });
  return { engine, runs: Object.freeze({ ...runs, homeOf: createBranch({ describe }).homeOf }), engineCheck };
}
