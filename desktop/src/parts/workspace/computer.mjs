import { CommandError } from '../../core/command-error.mjs';
import { emptyPlaces, enter, shownOf } from '../../core/engine/places.mjs';

/**
 * Listens to the engine for as long as the app is open, so the desks are there also when the page is opened late. A task
 * belongs to the project that was open when it was first heard of: another project does not show its desks.
 */
export function commands({ project, engine, runs, tell }) {
  let places = emptyPlaces();
  const homes = new Map();
  function hear(news) {
    const next = enter(places, news);
    if (next === places) return;
    places = next;
    if (!homes.has(news.taskId)) homes.set(news.taskId, project.folder());
    tell('workspace');
  }
  engine.subscribe(hear);
  // What stands in for the engine does not have it yet (interface 3.10): then no seat is ever taken or freed.
  runs.seats?.(hear);
  return {
    'workspace.read': async (request) => {
      const folder = project.folder();
      if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
      return shownOf(places, (taskId) => homes.get(taskId) === folder);
    },
  };
}
