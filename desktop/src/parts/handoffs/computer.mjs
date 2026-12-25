import { createHandoffFiles } from '../../computer/engine/handoff-files.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { isTaskId } from '../../core/engine/events.mjs';
import { keyOf, pageOf } from '../../core/engine/handoffs.mjs';

/**
 * What was handed over in a task, looked at anew each time. `file` says which one to open: it is compared with the names that
 * the plugin's program gives, and is never a path that anybody follows.
 */
export function commands({ project, workbench, engine, tell }) {
  const files = createHandoffFiles({ workbench });
  engine.subscribe(({ kind }) => { if (kind === 'handoff') tell('handoffs'); });
  return {
    'handoffs.read': async (request) => {
      const folder = project.seen(request);
      const { id, file = null } = request;
      if (!isTaskId(id) || (file !== null && typeof file !== 'string')) throw new CommandError('unexpected');
      return { ...pageOf(await files.read(folder, keyOf(id)), { file }), at: new Date().toISOString() };
    },
  };
}
