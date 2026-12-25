/**
 * How the commands reach the services, and the window reaches the commands. Apart from main.mjs so that
 * a test can call the real thing without Electron. Nothing else may answer the window.
 */
import { createApprovals } from '../core/approvals.mjs';
import { limited } from '../core/limit.mjs';
import { outcomeOf } from '../core/outcome.mjs';
import { newsOf } from '../core/part.mjs';
import { ON, PARTS } from '../parts/index.mjs';
import { answer, createCommands, loadFile } from './commands.mjs';

/** Reading something for the page is noted only when it goes wrong, and deleting the log leaves it empty. */
const READS = /\.(?:read|load|state)$/;

/** To be joined: slice C1 owns src/core/no-engine.mjs, and an import of it takes the place of this. It answers as `EngineSide` of interface 3, without an engine to ask. */
const SWITCHED_OFF = Object.freeze({ engine: null, runs: Object.freeze({ of: () => null, watch: () => () => {} }) });

/**
 * The services of the tasks first, then the engine, which needs their approvals: until it is there no task has a run. Both
 * are asked for by name and only when their switch is on, because a package can be without them. No other file does this.
 */
const joinTasksAndEngine = (on, load) => async (given) => {
  let side = SWITCHED_OFF;
  if (!on.tasks) return side;
  const [{ createTaskServices }, { createAdapters }] = await Promise.all([load('services/tasks/index.mjs'), load('computer/tasks/index.mjs')]);
  const tasks = await createTaskServices({ ...given, ...createAdapters(given), runOf: (id) => side.runs.of(id) });
  if (on.engine) side = await (await load('main/engine.mjs')).createEngineSide({ ...given, tasks, switchedOff: SWITCHED_OFF });
  const { engine, runs } = side;
  runs.watch(() => given.tell('task'));
  return { tasks, runs, engine: engine && Object.freeze({ ...engine, start: given.project.changing(engine.start) }) };
};

/**
 * The function that decides goes to the approvals, which ask the person, and to nothing else: a command
 * written tomorrow finds only `read` in the cycle it is given.
 */
export function assemble({ cycle, person, askPerson, parts = PARTS, on = ON, load = loadFile, ...services }) {
  const { read, decide } = cycle;
  const host = { ...services, cycle: Object.freeze({ read }), approvals: createApprovals({ read, decide, person, askPerson: limited(askPerson) }) };
  return createCommands(parts, host, { load, join: joinTasksAndEngine(on, load) });
}

/**
 * Answers our own window only, runs each command once at a time, and notes how it ended. `running` has the
 * names of those that are going on.
 */
export function connect({ ipc, commands, isTrusted, log, note, parts = PARTS, running = new Set() }) {
  const quiet = new Set(parts.flatMap((part) => part.quiet));
  const isNoted = (name, { outcome }) => name !== 'log.clear' && (outcome !== 'done' || !(READS.test(name) || quiet.has(name)));
  /** The answer reaches the person even when the note cannot be written. */
  async function keep(name, reply) {
    const ended = outcomeOf(reply);
    if (isNoted(name, ended)) await note({ operation: name, ...ended }).catch((error) => log('log', error));
    return reply;
  }
  for (const [name, command] of Object.entries(commands)) {
    ipc.handle(name, async (event, input) => {
      if (!isTrusted(event)) return { ok: false, error: 'unexpected' };
      if (running.has(name)) return { ok: false, error: 'busy' };
      running.add(name);
      try { return await keep(name, await answer(command, input, (error) => log(name, error))); } finally { running.delete(name); }
    });
  }
}

/**
 * `tell(name)` says to the window that something has changed: the name and a number, never what changed. The
 * window asks for it, so there is one way for data and it is checked in one place.
 */
export function createNews(send, parts = PARTS) {
  const names = new Set(newsOf(parts));
  let count = 0;
  return (name) => {
    if (!names.has(name)) throw new Error(`no part listens to ${name}`);
    count += 1;
    send(name, count);
  };
}
