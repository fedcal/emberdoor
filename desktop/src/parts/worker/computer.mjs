import { createHandoffFiles } from '../../computer/engine/handoff-files.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { isTaskId } from '../../core/engine/events.mjs';
import { keyOf, pageOf } from '../../core/engine/handoffs.mjs';

/** The document that a worker delivered, looked at anew. `file` is only compared with the names that the plugin's program gives. */
export function commands({ project, workbench }) {
  const files = createHandoffFiles({ workbench });
  return {
    'worker.read': async (request) => {
      const folder = project.seen(request);
      const { id, file } = request;
      if (!isTaskId(id) || (file !== null && typeof file !== 'string')) throw new CommandError('unexpected');
      const { state, reason, paper } = pageOf(await files.read(folder, keyOf(id)), { file });
      return state === 'read' ? { state, paper } : { state, reason };
    },
  };
}
