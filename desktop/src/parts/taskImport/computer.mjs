/**
 * Importing from GitHub: reads with computer/tasks/github-read.mjs, which only asks, and keeps each page as it arrives
 * in the records of the tasks (slice T1). Where a reading stopped is kept in memory: the next one goes on from there,
 * and its numbers are added to the same ones.
 */
import { createGithubRead } from '../../computer/tasks/github-read.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plain } from '../../core/plain.mjs';
import { NewerFormat } from '../../services/records.mjs';
import { keptOf, keptPage } from './keep.mjs';
import { emptyTally, tallied, withRest } from './tally.mjs';

/** A reading can make many calls, and they count for the person: a page that asks again and again is stopped. */
const SELDOM = { most: 5, within: 60_000 };

const canKeep = (store) => ['entries', 'read', 'save'].every((name) => typeof store?.[name] === 'function');
const failed = (reason) => ({ ended: 'failed', reason, until: null, counts: null, open: null, canResume: false });
const guardOf = (left) => () => { if (left.aborted) throw new CommandError('other-project'); };
const repositoryOf = (place) => place.split('/projects/')[0];

/** The records with `found`, which tells a record that cannot be read from one that is not there. */
function recordsOf(store) {
  async function found(id) {
    try {
      return { id, task: await store.read(id), damaged: false };
    } catch (error) {
      if (!(error instanceof NewerFormat) && error.message !== 'task-damaged') throw error;
      return { id, task: null, damaged: true };
    }
  }
  return { entries: () => store.entries(), save: (tasks) => store.save(tasks), found };
}

function outcomeOf(run, ended, reason, until, moved = false) {
  const { counts, damaged, noComments, open } = run.tally;
  return {
    ended, reason, until, moved, at: run.at, counts, damaged, noComments: noComments.size, open,
    canResume: run.next !== null, source: run.choice.place.includes('/projects/') ? 'project' : 'issues',
  };
}

/**
 * One reading of the list, the first of a run or one that goes on. Each page is kept before the next is asked for, so
 * what arrived is here also when the reading ends badly. Answers the run as it is now, and what to say of it.
 */
async function readOnce(run, { platform, store, signal, left, progress }) {
  const guard = guardOf(left);
  const keys = { earlier: run.tally.keys, now: new Set() };
  let now = run;
  let unkept = null;
  let [paged, bare] = [false, false];
  async function keep(entries) {
    const states = await keptPage(store, entries, guard);
    now = { ...now, tally: tallied(now.tally, entries, states, keys) };
    progress(now.tally.counts.new + now.tally.counts.present);
  }
  const entriesOf = (tasks) => tasks.map((task) => ({ key: task.id, kind: 'task', task }));
  /** A platform that cannot tell what each thing was gives the tasks of the page, and no entries. */
  async function onPage({ tasks, entries, from }) {
    paged = true;
    bare = !entries;
    try { await keep(entries ?? entriesOf(tasks)); } catch (error) { if (!left.aborted) unkept = { from }; throw error; }
  }
  let answer;
  try {
    guard();
    const filter = { much: run.choice.much, from: run.next, since: run.since, known: run.known };
    answer = await platform.list(run.choice.place, filter, onPage, signal);
  } catch (error) {
    guard();
    if (!unkept) throw error;
    const stopped = { ...now, next: unkept.from ?? run.next };
    return { run: stopped, outcome: outcomeOf(stopped, 'part', 'not-kept', null) };
  }
  guard();
  if (answer.state === 'not-read') return { run, outcome: run.next ? outcomeOf(run, 'part', answer.reason, null) : failed(answer.reason) };
  // One that never called `onPage` gives its tasks only here.
  if (!paged) await keep(entriesOf(answer.value));
  if (bare || !paged) now = { ...now, tally: withRest(now.tally, answer.rest) };
  now = { ...now, at: answer.at, next: answer.rest?.next ?? null };
  // A list that changed while it was read is never said to be finished.
  const moved = Boolean(answer.rest?.moved);
  const ended = answer.state === 'ok' && !moved ? 'done' : 'part';
  return { run: now, outcome: outcomeOf(now, ended, answer.reason ?? null, answer.rest?.until ?? null, moved) };
}

/**
 * The reading that goes on and the run it belongs to, which stays until another one starts: it says where to go on from.
 * One reading at a time. The stop of the person, or another project, ends it.
 */
function createImporter({ project, tasks, tell }, platform) {
  let run = null;
  let last = null;
  let [going, read] = [null, 0];

  /** The project is the one that is open now, before anything is waited for. */
  async function alone(act) {
    if (going) throw new CommandError('busy');
    const stop = new AbortController();
    const left = project.left();
    going = stop;
    try { return await act(left, AbortSignal.any([stop.signal, left])); } finally { going = null; }
  }

  async function reading(from, left, signal) {
    // Told after each page that was kept, so that the list grows while the import goes on.
    const progress = (count) => { read = count; tell('taskImport'); tell('tasks'); };
    read = from.tally.counts.new + from.tally.counts.present;
    try {
      const ended = await readOnce(from, { platform, store: recordsOf(tasks.store), signal, left, progress });
      ({ run, outcome: last } = ended);
      return last;
    } finally { tell('task'); }
  }

  return Object.freeze({
    start: (folder, choice) => alone(async (left, signal) => {
      run = null;
      const kept = await keptOf(recordsOf(tasks.store), repositoryOf(choice.place), guardOf(left));
      return reading({ folder, choice, ...kept, next: null, at: null, tally: emptyTally() }, left, signal);
    }),
    async resume(folder) {
      if (run?.folder !== folder || !run.next) throw new CommandError('unexpected');
      return alone((left, signal) => reading(run, left, signal));
    },
    stop: () => going?.abort(),
    state: () => ({ running: going !== null, read }),
    lastOf: (folder) => (run?.folder === folder ? last : null),
  });
}

/** Nothing is asked when there is nowhere to keep what would come, or no repository to ask about. */
async function waysOf(folder, { tasks, delivery }, { places, count }) {
  if (!canKeep(tasks.store)) return { state: 'no-store' };
  const { state, repository } = await delivery.read(folder);
  if (state !== 'found' || !repository) return { state: 'no-platform' };
  const answer = await places();
  if (answer.state === 'not-read') return { state: 'failed', reason: answer.reason };
  const issues = answer.value.find(({ kind }) => kind === 'issues');
  return {
    state: 'read', repository: plain(repository), at: answer.at, reason: answer.reason ?? null,
    many: issues && count ? await count(issues.id) : { recent: null, all: null },
    places: answer.value.map(({ id, name, kind }) => ({ id, name: plain(name), kind })),
  };
}

export function commands(given, { platform: platformOf = createGithubRead } = {}) {
  const { project, tasks } = given;
  const platform = platformOf(given);
  const asks = { places: limited(platform.places, SELDOM), count: platform.count };
  const importer = createImporter(given, platform);
  const start = limited(async (folder, { place, much }) => {
    if (!canKeep(tasks.store)) return failed('no-store');
    if (typeof place !== 'string' || !['recent', 'all'].includes(much)) throw new CommandError('unexpected');
    return importer.start(folder, { place, much });
  }, SELDOM);

  return {
    'taskImport.ways': async (request) => {
      const folder = project.seen(request);
      const ways = await waysOf(folder, given, asks);
      return ways.state === 'read' ? { ...ways, last: importer.lastOf(folder) } : ways;
    },
    'taskImport.start': async (request) => start(project.seen(request), request),
    'taskImport.resume': async (request) => importer.resume(project.seen(request)),
    'taskImport.stop': async (request) => { project.seen(request); importer.stop(); return {}; },
    'taskImport.state': async (request) => { project.seen(request); return importer.state(); },
  };
}
