import { CommandError } from '../../core/command-error.mjs';
import { emptyPlaces, enter, shownOf } from '../../core/engine/places.mjs';

const MINUTE_MS = 60_000;
function eachMinute(act) {
  const timer = setInterval(act, MINUTE_MS);
  timer.unref();
  return () => clearInterval(timer);
}

/** The most news that wait for one folder: beyond it only the end of a run is kept, and then the desks say "not known". */
const MOST_WAITING = 1000;
const isSeat = ({ kind }) => kind.startsWith('seat-');

/** `(folder) => home`, what all the checkouts of its project have in common, or null when nobody can say it now. It is asked again then. */
function createHomes(homeOf) {
  const known = new Map();
  return (folder) => {
    if (!known.has(folder)) known.set(folder, homeOf(folder).catch(() => { known.delete(folder); return null; }));
    return known.get(folder);
  };
}

/** The desks of each project, and the news of the folders of which nobody can say the project yet. */
function createDesks(homeOf) {
  const all = new Map();
  const waiting = new Map();
  /** Whether something of the project is another thing now. */
  function enterAll(home, list) {
    const before = all.get(home) ?? emptyPlaces();
    const next = list.reduce(enter, before);
    all.set(home, next);
    return next !== before;
  }
  function wait(folder, news) {
    const list = waiting.get(folder) ?? [];
    if (list.length < MOST_WAITING || news.kind === 'run-ended') waiting.set(folder, [...list, news]);
    return true;
  }
  /** What waited for a folder, once: in the order in which it was told. */
  function waited(folder) { const list = waiting.get(folder) ?? []; waiting.delete(folder); return list; }
  return {
    async put(news, folder) {
      const home = await homeOf(folder);
      return home === null ? wait(folder, news) : enterAll(home, [...waited(folder), news]);
    },
    async settle() {
      for (const folder of [...waiting.keys()]) {
        const home = await homeOf(folder);
        if (home !== null) enterAll(home, waited(folder));
      }
    },
    /** Those of a project, with the runs that could be of any. A change of the team is shown where it was made. */
    of(home, folder) {
      const unplaced = [...waiting].flatMap(([from, list]) => (from === folder ? list : list.filter((news) => !isSeat(news))));
      return unplaced.reduce(enter, all.get(home) ?? emptyPlaces());
    },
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
  const homeOf = createHomes(runs.homeOf);
  const desks = createDesks(homeOf);
  const folders = createFolders(engine);
  let last = Promise.resolve();
  const mindTheTime = createClock({ engine, everyMinute, act: () => tell('workspace') });

  async function put(news, folder) { if (await desks.put(news, folder)) tell('workspace'); }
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

  /** Those of this project, and those that could be of it: nobody knows their folder, or whose it is, or whose this one is. */
  async function heldIn(home) {
    const held = engine.holds();
    const homes = await Promise.all(held.map(({ folder }) => (folder === null ? null : homeOf(folder))));
    return held.filter((_, i) => home === null || homes[i] === null || homes[i] === home);
  }
  return {
    'workspace.read': async (request) => {
      const folder = project.folder();
      if ((request?.project ?? null) !== folder) throw new CommandError('other-project');
      if (folder === null) return shownOf(emptyPlaces());
      last = last.then(desks.settle);
      const [home] = await Promise.all([homeOf(folder), last]);
      const held = await heldIn(home);
      return shownOf(desks.of(home, folder), held);
    },
  };
}
