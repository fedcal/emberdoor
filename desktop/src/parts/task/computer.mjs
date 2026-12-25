import { stepOf } from '../../core/tasks/step-of.mjs';

/** What everybody who draws the open task needs: its record, its step, and which facts could not be read. Null for a task that the app does not have. */
export const commands = ({ project, tasks }) => ({
  'task.read': async (request) => {
    project.seen(request);
    const known = await tasks.facts.read(String(request.id));
    if (!known) return { task: null };
    return { task: known.facts.task, step: stepOf(known.facts), unread: known.unread };
  },
});
