import os from 'node:os';
import { GUIDE } from '../../computer/engine/check.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plainAll } from '../../core/plain.mjs';

/** Each time starts the login shell and Claude Code three times. */
const SELDOM = { most: 5, within: 60_000 };

/** `engineCheck` is the one check of the app, made by main/engine.mjs. This part makes none. */
export function commands({ project, openListed, openClaude, engineCheck }) {
  const look = limited((about) => engineCheck.look(about), SELDOM);
  return {
    /** For the project that the page shows, or for none. Nothing that the window says goes into a command. */
    'engineCheck.look': async (request) => {
      const folder = project.folder();
      if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
      const signal = project.left();
      const found = await look({ folder, signal });
      if (signal.aborted) throw new CommandError('other-project');
      return plainAll(found);
    },
    'engineCheck.guide': async () => openListed(GUIDE),
    /** Claude Code itself, in a terminal of the person. The sign-in is between the two of them: this app asks for nothing. */
    'engineCheck.signIn': async () => openClaude(project.folder() ?? os.homedir()),
  };
}
