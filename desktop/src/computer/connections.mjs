/**
 * Makes the check of a guide on this computer: starts the platform's own program, with the words of the guide, and looks
 * at how it ended. What it printed is not read. The program has its own sign-in; the app gives it no token and asks it for none.
 *
 * It starts in the person's own folder and not in the project: `glab` takes settings from the folder it is in, and a
 * project can come from anyone.
 */
import { CHECKS, checkOf, resultOf } from '../core/connection.mjs';
import { readVariable } from './environment.mjs';
import { findProgram } from './locate.mjs';

const BUDGET_MS = 30_000;
/** How a program reaches the place where Linux keeps sign-ins. Addresses on this computer, not secrets. */
const SESSION = ['DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR'];
/** They never stop to ask, and do not look for a newer version of themselves. */
const SILENT = { GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', NO_PROMPT: 'true', GLAB_CHECK_UPDATE: 'false' };

/** `describe` answers what the workbench knows of this computer; `env` is the app's own. */
export function createConnections({ describe, env, now = () => new Date().toISOString() }) {
  const session = Object.fromEntries(SESSION.map((name) => [name, readVariable(env, name)]).filter(([, value]) => value !== undefined));
  return Object.freeze({
    /** `{ state, why, checkedAt }`, or null when this app has no check for the guide: then nothing is started. */
    async check(guide) {
      if (checkOf(guide) === null) return null;
      const { program: name, args } = CHECKS[guide.id];
      const machine = await describe();
      const program = await findProgram([machine.platform === 'win32' ? `${name}.exe` : name], machine);
      const ended = program && await machine.run(program, [...args], { cwd: machine.home, env: { ...machine.env, ...session, ...SILENT }, timeoutMs: BUDGET_MS });
      return { ...resultOf(ended), checkedAt: now() };
    },
  });
}
