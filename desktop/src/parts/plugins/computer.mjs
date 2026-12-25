import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plainAll } from '../../core/plain.mjs';

/** Each time starts the login shell and Claude Code twice: a page that asks again and again is stopped. */
const SELDOM = { most: 5, within: 60_000 };

export function commands({ project, plugins }) {
  const read = limited(plugins.read, SELDOM);
  return {
    /** For the project that the page shows, or for none. Nothing that the window says goes into the command. */
    'plugins.look': async (request) => {
      const folder = project.folder();
      if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
      const signal = project.left();
      const found = await read({ folder, signal });
      if (signal.aborted) throw new CommandError('other-project');
      return plainAll(found);
    },
  };
}
