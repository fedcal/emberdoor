/**
 * Starts a program of a platform that the person installed and signed in to. The app gives it no token.
 *
 * It starts in the person's own folder and not in the project: such a program can take settings from the folder it is
 * in, and a project can come from anyone. For the same reason a program that is in the project is not started.
 */
import { readVariable } from './environment.mjs';
import { findProgram } from './locate.mjs';

/** How a program reaches the place where Linux keeps sign-ins. Addresses on this computer, not secrets. */
const SESSION = ['DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR'];
/**
 * They never stop to ask, do not look for a newer version of themselves, and do not tell their maker that they were
 * used: `gh` does unless it is told not to (`gh help environment`, 2.105.0).
 */
const SILENT = Object.freeze({ GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_TELEMETRY: 'false', NO_PROMPT: 'true', GLAB_CHECK_UPDATE: 'false' });

/**
 * `(args, { timeoutMs, signal }) => ended` for the program with this name, or null when it is not on this computer.
 * `project` is the folder of the open project, or null.
 */
export async function ownProgram(name, { describe, env, project }) {
  const machine = await describe({ project });
  const program = await findProgram([machine.platform === 'win32' ? `${name}.exe` : name], machine);
  if (!program) return null;
  const session = Object.fromEntries(SESSION.map((key) => [key, readVariable(env, key)]).filter(([, value]) => value !== undefined));
  return (args, { timeoutMs, signal }) => machine.run(program, args, { cwd: machine.home, env: { ...machine.env, ...session, ...SILENT }, timeoutMs, signal });
}
