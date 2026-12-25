import { notChecked } from '../../core/delivery-check.mjs';
import { formCommands } from './form-computer.mjs';

/** Each of them is about the project that the page shows, which the request names. */
export const commands = ({ project, delivery, writer, askToWrite, workbench }) => ({
  ...formCommands({ project, delivery, writer, askToWrite }),
  /** Apart from writing: a plugin without this check, or one that says something is missing, holds nothing up. */
  'config.check': async (request) => {
    const folder = project.seen(request);
    // Without a file in this folder the command line looks in those above, and would answer about another project.
    const { text, problem } = await writer.read(folder);
    if (text === null) return notChecked(problem ? 'could-not-measure' : 'no-file');
    return workbench.checkDelivery(folder);
  },
});
