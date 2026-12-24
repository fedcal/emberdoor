/**
 * How the commands reach the services, and the window reaches the commands. Apart from main.mjs so that
 * a test can call the real thing without Electron.
 */
import { createApprovals } from '../core/approvals.mjs';
import { outcomeOf } from '../core/outcome.mjs';
import { answer, createCommands } from './commands.mjs';

/** Reading something, or changing the size, is noted only when it goes wrong; deleting the log leaves it empty. */
const READS = /\.(?:read|load|state)$|^display\./;
const isNoted = (name, { outcome }) => name !== 'log.clear' && (outcome !== 'done' || !READS.test(name));

/**
 * The function that decides goes to the approvals, which ask the person, and to nothing else: a command
 * written tomorrow finds only `read` in the cycle it is given.
 */
export function assemble({ cycle, person, askPerson, ...services }) {
  const { read, decide } = cycle;
  return createCommands({ ...services, cycle: Object.freeze({ read }), approvals: createApprovals({ read, decide, person, askPerson }) });
}

/** Answers our own window only, runs each command once at a time, and notes how it ended. */
export function connect({ ipc, commands, isTrusted, log, note }) {
  const running = new Set();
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
