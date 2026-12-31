/**
 * The commands of the answer to an analysis. All of it is in the service (services/tasks/approvals.mjs), which reads everything
 * again and asks the dialog of the system itself: a command never says yes for somebody.
 */
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';

/** More than a person answers, and too few for a page that asks without end: each one can fetch and open a dialog. */
const SELDOM = { most: 20, within: 60_000 };

export function commands({ project, tasks, tell }) {
  const about = (act) => async (request) => {
    project.seen(request);
    const task = await tasks.store.read(String(request.id));
    if (!task) throw new CommandError('task-gone');
    if (!tasks.approvals) throw new CommandError('approvals-not-read');
    project.seen(request);
    return act(task, request);
  };
  /** The step of the task may be another one, whatever came of it. */
  const giving = (act) => limited(about(async (...given) => { try { return await act(...given); } finally { tell('task'); } }), SELDOM);
  return {
    'analysisApproval.read': about((task) => tasks.approvals.look(task)),
    /** The same, after the platform was asked for the answers. By itself, because one command waits for the one before it: a reading would wait for the network. */
    'analysisApproval.ask': about((task) => tasks.approvals.look(task, { ask: true })),
    'analysisApproval.approve': giving((task, { version, document, taskNow }) => tasks.approvals.approve(task, { version, document, taskNow })),
    'analysisApproval.withdraw': giving((task, { reason }) => tasks.approvals.withdraw(task, { reason: typeof reason === 'string' ? reason : '' })),
    'analysisApproval.finish': giving((task) => tasks.approvals.finish(task)),
    'analysisApproval.drop': giving((task) => tasks.approvals.drop(task)),
    'analysisApproval.restore': giving((task) => tasks.approvals.restore(task)),
  };
}
