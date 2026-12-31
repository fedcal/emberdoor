/**
 * The folders in which a program may still be at work (interface 3.9), for the page of a task: those of the task, and those of
 * which nobody knows the task or the folder, because they are in the way of every start. Nothing frees one but the program that
 * goes, or a person in the dialog of the system.
 */
import { CommandError } from '../../core/command-error.mjs';

const DOUBT = 'may-still-run';
const STOPPED = ['stopped', 'over'];

export function commands({ project, engine, tell }, { now = () => new Date() } = {}) {
  /** The runs that were heard of since the app was opened. The others were left by an earlier start: those can only be looked at. */
  const ours = new Set();
  /** When a stop was last asked for in vain, by run. */
  const tried = new Map();

  const hear = () => { for (const { runId, state } of engine.holds()) if (state !== DOUBT) ours.add(runId); };
  engine.subscribe((news) => {
    if (news.runId) ours.add(news.runId);
    hear();
    if (['holds-changed', 'run-ended'].includes(news.kind)) tell('runHeld');
  });

  const heldFor = (id) => engine.holds().filter(({ state, taskId, folder }) => state === DOUBT && (taskId === id || taskId === null || folder === null));
  const shown = (id) => heldFor(id).map(({ folder, phase, runId, since }) => ({ folder, phase, runId, since, because: ours.has(runId) ? 'no-answer' : 'left', tried: tried.get(runId) ?? null }));
  function heldBy(request) {
    project.seen(request);
    const hold = heldFor(request.id).find(({ runId }) => runId === request.runId);
    if (!hold) throw new CommandError('held-no-more');
    return hold;
  }
  const answer = (id, outcome, { folder }) => { tell('task'); return { outcome, folder, holds: shown(id) }; };

  return {
    'runHeld.read': async (request) => { project.seen(request); return { holds: shown(request.id) }; },
    'runHeld.stop': async (request) => {
      const hold = heldBy(request);
      const said = await engine.stop(hold.runId, 'now').catch(() => 'not-known');
      if (!STOPPED.includes(said)) tried.set(hold.runId, now().toISOString());
      return answer(request.id, STOPPED.includes(said) ? 'stopped' : 'no-answer', hold);
    },
    'runHeld.release': async (request) => {
      const hold = heldBy(request);
      // The service fails when the line of the history could not be written: then nothing was freed.
      const said = await engine.release(hold.folder, { runId: hold.runId }).catch(() => 'not-written');
      return answer(request.id, said, hold);
    },
  };
}
