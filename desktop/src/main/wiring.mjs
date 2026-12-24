/**
 * How the commands reach the services, and the window reaches the commands. Apart from main.mjs so that
 * a test can call the real thing without Electron.
 */
import { createApprovals } from '../core/approvals.mjs';
import { answer, createCommands } from './commands.mjs';

/**
 * The function that decides goes to the approvals, which ask the person, and to nothing else: a command
 * written tomorrow finds only `read` in the cycle it is given.
 */
export function assemble({ cycle, person, askPerson, ...services }) {
  const { read, decide } = cycle;
  return createCommands({ ...services, cycle: Object.freeze({ read }), approvals: createApprovals({ read, decide, person, askPerson }) });
}

/** Answers our own window only, and runs each command once at a time. */
export function connect({ ipc, commands, isTrusted, log }) {
  const running = new Set();
  for (const [name, command] of Object.entries(commands)) {
    ipc.handle(name, async (event, input) => {
      if (!isTrusted(event)) return { ok: false, error: 'unexpected' };
      if (running.has(name)) return { ok: false, error: 'busy' };
      running.add(name);
      try { return await answer(command, input, (error) => log(name, error)); } finally { running.delete(name); }
    });
  }
}
