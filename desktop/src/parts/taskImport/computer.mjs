/**
 * Importing from GitHub: reads with computer/tasks/github-read.mjs, which only asks, and keeps what arrived through the
 * records of the tasks (slice T1: a store with `list()` and `save(task)`). Where a reading stopped is kept in memory:
 * the next one goes on from there, and its numbers are added to the same ones.
 */
import { createGithubRead } from '../../computer/tasks/github-read.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plain } from '../../core/plain.mjs';
import { keptWith } from '../../core/tasks/github-task.mjs';

/** A reading can make many calls, and they count for the person: a page that asks again and again is stopped. */
const SELDOM = { most: 5, within: 60_000 };
const PASSED = ['drafts', 'leftOut', 'outside', 'unseen', 'duplicates', 'received'];

const canKeep = (store) => typeof store?.list === 'function' && typeof store.save === 'function';
const failed = (reason) => ({ ended: 'failed', reason, until: null, counts: null, open: null, canResume: false });

/** The counts of the readings so far with those of one more. A task that an earlier one had is a copy, not a new one. */
function countedWith(run, tasks, given) {
  // `rest` is what this adapter adds to interface 2.1: without it, what came is all that is known.
  const rest = given ?? { received: tasks.length, drafts: 0, leftOut: 0, outside: 0, unseen: 0, duplicates: 0 };
  const fresh = tasks.filter(({ id }) => !run.seen.has(id));
  const present = fresh.filter(({ id }) => run.before.has(id)).length;
  const counts = { ...run.counts, new: run.counts.new + fresh.length - present, present: run.counts.present + present };
  for (const name of PASSED) counts[name] += rest[name];
  counts.duplicates += tasks.length - fresh.length;
  return { fresh, counts };
}

const startOf = (folder, choice, before) => ({
  folder, choice, before, seen: new Set(), next: null, open: null,
  counts: { new: 0, present: 0, drafts: 0, leftOut: 0, outside: 0, unseen: 0, duplicates: 0, received: 0 },
});

function outcomeOf(run, ended, reason, until) {
  return { ended, reason, until, counts: run.counts, open: run.open, canResume: run.next !== null, source: run.choice.place.includes('/projects/') ? 'project' : 'issues' };
}

/** Keeps the tasks one after the other. One that is there keeps what the person wrote. */
async function keep(store, known, tasks) {
  for (const task of tasks) await store.save(known.has(task.id) ? keptWith(known.get(task.id), task) : task);
}

/**
 * The reading that goes on and the run it belongs to, which stays until another one starts: it says where to go on from.
 * One reading at a time. The stop of the person, or another project, ends it.
 */
function createImporter({ project, tasks, tell }, platform) {
  let run = null;
  let last = null;
  let [going, read] = [null, 0];

  async function ended(from, answer) {
    if (answer.state === 'not-read') {
      last = from.next ? outcomeOf(from, 'part', answer.reason, null) : failed(answer.reason);
      return last;
    }
    const { fresh, counts } = countedWith(from, answer.value, answer.rest);
    const known = new Map((await tasks.store.list()).map((task) => [task.id, task]));
    await keep(tasks.store, known, fresh);
    const open = from.open ?? fresh.find(({ id }) => !from.before.has(id))?.id ?? null;
    run = { ...from, counts, open, next: answer.rest?.next ?? null, seen: new Set([...from.seen, ...fresh.map(({ id }) => id)]) };
    last = outcomeOf(run, answer.state === 'ok' ? 'done' : 'part', answer.reason ?? null, answer.rest?.until ?? null);
    tell('task');
    return last;
  }

  async function reading(from) {
    if (going) throw new CommandError('busy');
    const stop = new AbortController();
    const left = project.left();
    going = stop;
    const before = from.seen.size;
    read = before;
    try {
      const onPage = (count) => { read = before + count; tell('taskImport'); };
      const answer = await platform.list(from.choice.place, { much: from.choice.much, from: from.next }, onPage, AbortSignal.any([stop.signal, left]));
      if (left.aborted) throw new CommandError('other-project');
      return await ended(from, answer);
    } finally { going = null; }
  }

  return Object.freeze({
    async start(folder, choice) {
      const before = new Set((await tasks.store.list()).map(({ id }) => id));
      run = null;
      return reading(startOf(folder, choice, before));
    },
    async resume(folder) {
      if (run?.folder !== folder || !run.next) throw new CommandError('unexpected');
      return reading(run);
    },
    stop: () => going?.abort(),
    state: () => ({ running: going !== null, read }),
    lastOf: (folder) => (run?.folder === folder ? last : null),
  });
}

/** Nothing is asked when there is nowhere to keep what would come, or no repository to ask about. */
async function waysOf(folder, { tasks, delivery }, places) {
  if (!canKeep(tasks.store)) return { state: 'no-store' };
  const { state, repository } = await delivery.read(folder);
  if (state !== 'found' || !repository) return { state: 'no-platform' };
  const answer = await places();
  if (answer.state === 'not-read') return { state: 'failed', reason: answer.reason };
  return {
    state: 'read', repository: plain(repository), at: answer.at, reason: answer.reason ?? null,
    places: answer.value.map(({ id, name, kind }) => ({ id, name: plain(name), kind })),
  };
}

export function commands(given, { platform: platformOf = createGithubRead } = {}) {
  const { project, tasks } = given;
  const platform = platformOf(given);
  const places = limited(platform.places, SELDOM);
  const importer = createImporter(given, platform);
  const start = limited(async (folder, { place, much }) => {
    if (!canKeep(tasks.store)) return failed('no-store');
    if (typeof place !== 'string' || !['recent', 'all'].includes(much)) throw new CommandError('unexpected');
    return importer.start(folder, { place, much });
  }, SELDOM);

  return {
    'taskImport.ways': async (request) => {
      const folder = project.seen(request);
      const ways = await waysOf(folder, given, places);
      return ways.state === 'read' ? { ...ways, last: importer.lastOf(folder) } : ways;
    },
    'taskImport.start': async (request) => start(project.seen(request), request),
    'taskImport.resume': async (request) => importer.resume(project.seen(request)),
    'taskImport.stop': async (request) => { project.seen(request); importer.stop(); return {}; },
    'taskImport.state': async (request) => { project.seen(request); return importer.state(); },
  };
}
