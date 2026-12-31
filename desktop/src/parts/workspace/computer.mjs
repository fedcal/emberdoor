import { CommandError } from '../../core/command-error.mjs';
import { emptyPlaces, enter, shownOf } from '../../core/engine/places.mjs';

const MINUTE_MS = 60_000;
function eachMinute(act) {
  const timer = setInterval(act, MINUTE_MS);
  timer.unref();
  return () => clearInterval(timer);
}

/** The project that a folder belongs to: its main checkout. A folder of which nobody can say it counts as itself, for now. */
function createHomes(homeOf) {
  const known = new Map();
  return (folder) => {
    if (!known.has(folder)) known.set(folder, homeOf(folder).catch(() => { known.delete(folder); return folder; }));
    return known.get(folder);
  };
}

/** The folder in which each run works, from what the engine holds: the run knows it, and the page that is open does not. */
function createFolders(engine) {
  let all = new Map();
  return {
    look() { all = new Map([...all, ...engine.holds().map(({ runId, folder }) => [runId, folder])]); },
    of: (runId) => all.get(runId) ?? null,
    forget(runId) { all = new Map([...all].filter(([id]) => id !== runId)); },
  };
}

/** The page says for how long a program is at work. While one is held it is told each minute, also when nobody is heard. */
function createClock({ engine, everyMinute, act }) {
  let end = null;
  return () => {
    if (engine.holds().length > 0) { end ??= everyMinute(act); return; }
    end?.();
    end = null;
  };
}

/**
 * Listens to the engine for as long as the app is open, so the desks are there also when the page is opened late. Each
 * project has desks of its own, and a last fact of its own. A run belongs to the project of its folder; a seat, which names
 * no run, to the one that is open, from which the change of the team was read.
 */
export function commands({ project, engine, runs, tell, everyMinute = eachMinute }) {
  const all = new Map();
  const homeOf = createHomes(runs.homeOf);
  const folders = createFolders(engine);
  let last = Promise.resolve();
  const mindTheTime = createClock({ engine, everyMinute, act: () => tell('workspace') });

  async function put(news, folder) {
    const home = await homeOf(folder);
    const before = all.get(home) ?? emptyPlaces();
    const next = enter(before, news);
    if (next === before) return;
    all.set(home, next);
    tell('workspace');
  }
  /** One after the other: finding a project takes a moment, and the news of a run count in their order. */
  const queue = (news, folder) => { if (folder !== null) last = last.then(() => put(news, folder)).catch(() => console.error('workspace: news-not-taken')); };
  engine.subscribe((news) => {
    folders.look();
    mindTheTime();
    if (news.kind === 'holds-changed') { tell('workspace'); return; }
    queue(news, folders.of(news.runId));
    if (news.kind === 'run-ended') folders.forget(news.runId);
  });
  // What an earlier start of the app has left can be held already, without any news.
  folders.look();
  mindTheTime();
  runs.seats((news) => queue(news, project.folder()));

  /** Those of this project, and those of which nobody knows the folder: they could be in any. */
  async function heldIn(home) {
    const held = engine.holds();
    const homes = await Promise.all(held.map(({ folder }) => (folder === null ? home : homeOf(folder))));
    return held.filter((_, i) => homes[i] === home);
  }
  return {
    'workspace.read': async (request) => {
      const folder = project.folder();
      if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
      if (folder === null) return shownOf(emptyPlaces());
      const [home] = await Promise.all([homeOf(folder), last]);
      const held = await heldIn(home);
      return shownOf(all.get(home) ?? emptyPlaces(), held);
    },
  };
}
