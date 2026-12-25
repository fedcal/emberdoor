/**
 * Claude Code as an `EngineProgram` (interface 3 of docs/requirements/app-tasks-interfaces.md, ADR-0014): the person's own
 * program, not modified, with their account. The app has no sign-in, and reads and keeps no credential.
 *
 * AN ID WORKS ONCE. From the moment a stop is asked for it, or a start was asked with it, no process is started with it. A
 * stop that comes while a start goes on is looked at in the same step as the launch, and again before the work is given.
 */
import { locateClaude } from '../../locate.mjs';
import { argumentsOf, isSession, SOURCES } from './options.mjs';
import { inOrder } from './in-order.mjs';
import { createMarks } from './marks.mjs';
import { createRun } from './run.mjs';
import { createWorkers } from './workers.mjs';

const no = (reason) => Object.freeze({ state: 'no', reason });

/** What is known to be wrong forbids a start, and what is not known does not (interface 3.1). */
function refusedBy({ program, signedIn, plugins }) {
  if (program === 'too-old') return 'too-old';
  if (program === 'missing') return 'program-missing';
  if (signedIn === 'missing') return 'signed-out';
  return plugins === 'missing' ? 'plugins-missing' : null;
}

/** What has to be true before a process is started, and the program to start: `{ reason }` or `{ program, env }`. */
async function lookBefore({ check, project, describe, note }, { runId, order }) {
  if (!isSession(runId) || (order.resume !== null && !isSession(order.resume))) return { reason: 'failed' };
  const reason = refusedBy(await check(order.folder));
  if (reason) return { reason };
  if ((await project(order.folder)).setsOrder.length > 0) { note('project-sets-order'); return { reason: 'failed' }; }
  const machine = await describe({ project: order.folder });
  const { program = null } = await locateClaude(machine);
  return program === null ? { reason: 'program-missing' } : { program, env: machine.env };
}

/** One run with what it has besides its process: its workers, its questions and the handoffs that it writes. */
function assemble({ marks, note, limits, questions, handoffs }, { runId, order, say: tell }) {
  const watching = handoffs?.watch({ runId, order, say: tell }) ?? null;
  const { say, over } = watching === null ? { say: tell, over: async () => {} } : inOrder({ say: tell, look: watching.look });
  const workers = createWorkers({ say });
  const asked = questions?.open({ runId, workerOf: workers.ofCall, say }) ?? null;
  const close = async (isCut) => { await asked?.close(); await over(isCut); await watching?.close(isCut); };
  const run = createRun({ runId, order, say, marks, note, limits, follow: (message) => { workers.hear(message); watching?.hear(message); }, close });
  /** What has to be there before the launch, and the file of the question tool. */
  const prepare = async () => { await watching?.ready; return await asked?.config() ?? null; };
  return { run, close, prepare };
}

/** `start` of the port, for one run. Whatever goes wrong after the launch, the process is ended before the answer. */
function createStarting(given, { runs, spent }) {
  async function open(run, runId) {
    let wrong = 'failed';
    try { wrong = await run.open(); } catch { given.note('mark-not-written'); }
    if (wrong === null && !spent.has(runId) && run.work()) return Object.freeze({ state: 'started' });
    await run.end(spent.has(runId) ? 'stopped' : wrong ?? 'failed');
    return no(wrong ?? 'failed');
  }
  return async (asked) => {
    const { runId, order } = asked;
    const { reason, program, env } = await lookBefore(given, asked);
    if (reason) return no(reason);
    const { run, close, prepare } = assemble(given, asked);
    let isLaunched = false;
    try {
      const sources = await given.sources(order.folder);
      if (!SOURCES.includes(sources)) return no('failed');
      const args = argumentsOf({ runId, order, sources, config: await prepare() });
      // From here to the launch nothing waits: a stop comes before, and nothing is started, or after, and finds the process.
      isLaunched = !spent.has(runId) && run.launch({ program, args, env, start: given.start, times: given.times });
      if (!isLaunched) return no('failed');
      runs.set(runId, run);
    } finally { if (!isLaunched) await close(true); }
    run.gone().then(() => runs.delete(runId));
    return open(run, runId);
  };
}

/**
 *   check(project)      the one check of the app (computer/engine/check.mjs)
 *   describe(about)     what the workbench knows of this computer
 *   directory           where the files of the processes are kept
 *   project(folder)     what the project brings (project.mjs), just before a start
 *   sources(folder)     'all' or 'user': what the person has chosen for the settings of the project
 *   questions           what puts the questions of a run to the person (questions.mjs), or null: then what needs a yes is refused
 *   handoffs            what tells the handoffs of a run (handoffs.mjs), or null
 *   note(name)          a name for the log
 */
export function createClaudeProgram({ check, directory, questions = null, handoffs = null, ...given }) {
  const marks = createMarks(directory);
  const [used, spent, runs] = [new Set(), new Set(), new Map()];
  const begin = createStarting({ ...given, check, marks, questions, handoffs }, { runs, spent });

  return Object.freeze({
    check,
    async start(asked) {
      if (used.has(asked.runId) || spent.has(asked.runId)) return no('failed');
      used.add(asked.runId);
      return begin(asked);
    },
    answer: async (questionId, reply) => questions?.answer(questionId, reply) ?? 'too-late',
    tell: async (runId, text) => runs.get(runId)?.tell(text) ?? 'over',
    async stop(runId, when) {
      const run = runs.get(runId);
      if (when !== 'now') { run?.last(); return; }
      spent.add(runId);
      if (run) await run.end('stopped');
      else if (!await marks.isGone(runId)) throw new Error('a program of an earlier start is still there');
    },
    /** Those of this start of the app are not named: the port holds them itself. */
    left: async () => (await marks.left()).filter(({ runId }) => !runs.has(runId)),
    forget: (runId) => marks.forget(runId),
    /** When the app closes: what it has started ends with it. */
    async close() { await Promise.allSettled([...runs].map(([runId, run]) => { spent.add(runId); return run.end('stopped'); })); },
  });
}
