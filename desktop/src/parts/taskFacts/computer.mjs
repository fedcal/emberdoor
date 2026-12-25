import { pageOf } from '../../core/tasks/page.mjs';

/** The window says which task; its address is taken from the record that the app has. */
export const commands = ({ project, tasks, openListed }) => ({
  'taskFacts.open': async (request) => {
    project.seen(request);
    return openListed(pageOf((await tasks.store?.read(String(request.id))) ?? null)?.address);
  },
});
