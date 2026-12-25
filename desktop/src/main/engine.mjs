/**
 * The engine with its adapter, as an `EngineSide` (interface 3 of docs/requirements/app-tasks-interfaces.md): it puts together
 * the port, Claude Code behind it, what looks at a result, and the dialogs of the system. It makes the one check of the app.
 *
 * What the parts get as `engine` is the port with three calls that ask the person first: `start` before the first run in a
 * project, `answer` before a yes, and `release` before a folder is freed. Each can answer `declined`.
 */
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { createEngineCheck } from '../computer/engine/check.mjs';
import { createBranch } from '../computer/engine/claude/branch.mjs';
import { createHandoffs } from '../computer/engine/claude/handoffs.mjs';
import { createClaudeProgram } from '../computer/engine/claude/index.mjs';
import { ORDER_VARIABLE } from '../computer/engine/claude/options.mjs';
import { readProject } from '../computer/engine/claude/project.mjs';
import { createQuestions } from '../computer/engine/claude/questions.mjs';
import { createResults } from '../computer/engine/claude/results.mjs';
import { createTrace } from '../computer/engine/claude/trace.mjs';
import { locateNode } from '../computer/locate.mjs';
import { timeOf } from '../core/engine/events.mjs';
import { createEngine } from '../core/engine/port.mjs';
import { when } from '../core/when.mjs';
import { createAnswer } from '../services/engine/allow.mjs';
import { createApproved } from '../services/engine/approved.mjs';
import { createFirstRun } from '../services/engine/first-run.mjs';
import { createRelease } from '../services/engine/release.mjs';
import { createRuns } from '../services/engine/runs.mjs';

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
export function createPort({ describe, directory, engineCheck, sources, read, approved, asks, start }) {
  const branch = createBranch({ describe });
  const readerFor = createTrace({ describe, mainOf: branch.mainOf });
  const node = async () => (await locateNode(await describe({ project: null }))).program ?? null;
  const program = createClaudeProgram({
    check: engineCheck.check, describe, directory, sources, note, start, project: read,
    questions: asks ? createQuestions({ node, note }) : null, handoffs: createHandoffs({ readerFor, note }),
  });
  const results = createResults({ branch, readerFor });
  const print = (text) => createHash('sha256').update(text).digest('hex');
  return { program, port: createEngine({ program, clock, newId: randomUUID, print, approved, ...results, note }) };
}

/** Until slice C11 reads `team.json` nobody can say who was brought into a team, so no seat is taken or freed for it. */
const teamOf = async () => { throw new Error('nobody reads the team yet'); };

export async function createEngineSide({ electron, dataStore, workbench, tasks, about, askToConfirm, settings, onQuit }, { asks = ASKS, start } = {}) {
  const describe = (about) => workbench.describe(about);
  const engineCheck = createEngineCheck({ describe });
  const branch = createBranch({ describe });
  const read = async (folder) => { const main = await branch.mainOf(folder); return { main, variable: ORDER_VARIABLE, ...await readProject({ folder, main }) }; };
  const firstRun = createFirstRun({ read, dataStore, askToConfirm });
  const directory = () => path.join(electron.app.getPath('userData'), 'engine-processes');
  const { program, port } = createPort({ describe, directory, engineCheck, sources: firstRun.sources, read, approved: createApproved((id) => tasks.facts.read(id)), asks, start });
  onQuit(program.close);

  const now = () => timeOf(Date.now());
  const time = (at) => when(at, settings.get().language);
  const engine = Object.freeze({
    ...port,
    async start(order) {
      const reason = await firstRun.before(order?.folder).catch(() => { note('project-not-read'); return 'failed'; });
      return reason === null ? port.start(order) : Object.freeze({ state: 'no', reason });
    },
    answer: createAnswer({ engine: port, askToConfirm }),
    release: createRelease({ engine: port, history: tasks.history, dataStore, askToConfirm, person: about.person, now, time }),
  });
  const { runs } = createRuns({
    engine: port, factsOf: (id) => tasks.facts.read(id), teamOf, note,
    onRecord: (listener) => dataStore.subscribe(({ collection, id }) => { if (TASKS.test(collection) && typeof id === 'string') listener(id); }),
  });
  return { engine, runs, engineCheck };
}
