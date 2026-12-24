import { CommandError } from '../../core/command-error.mjs';
import { plainAll } from '../../core/plain.mjs';

export const commands = ({ project, plugins }) => ({
  /** For the project that the page shows, or for none. Nothing that the window says goes into the command. */
  'plugins.look': async (request) => {
    const folder = project.folder();
    if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
    const signal = project.left();
    const found = await plugins.read({ folder, signal });
    if (signal.aborted) throw new CommandError('other-project');
    return plainAll(found);
  },
});
