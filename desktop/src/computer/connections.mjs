/**
 * Makes the check of a guide on this computer: starts the platform's own program, with the words of the guide, and looks
 * at how it ended. What it printed is not read. The program has its own sign-in; the app gives it no token and asks it for none.
 */
import { CHECKS, checkOf, resultOf } from '../core/connection.mjs';
import { ownProgram } from './own-program.mjs';

const BUDGET_MS = 30_000;

/** `describe` answers what the workbench knows of this computer; `env` is the app's own. */
export function createConnections({ describe, env, now = () => new Date().toISOString() }) {
  return Object.freeze({
    /**
     * `{ state, why, checkedAt }`, or null when this app has no check for the guide: then nothing is started. `project` is
     * the folder of the open project, or null.
     */
    async check(guide, project = null) {
      if (checkOf(guide) === null) return null;
      const { program: name, args } = CHECKS[guide.id];
      const start = await ownProgram(name, { describe, env, project });
      return { ...resultOf(start && await start([...args], { timeoutMs: BUDGET_MS })), checkedAt: now() };
    },
  });
}
