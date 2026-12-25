/**
 * The records of the tasks (interface 1.1) of the project that is open, in the app's own data and never in the project.
 *
 *   entries()     -> { tasks: [{ id, key }], whole }. `whole` is false when the list itself was damaged once: then some may be missing
 *   read(id)      -> the task, or null for one that is not here. One that is here and cannot be read throws `task-damaged`,
 *                    and one from a newer app throws NewerFormat: neither is ever said to be gone
 *   save(tasks, { without })   whole records, new ones and new readings -> { repaired: [id], refused: [{ id, key, problems }] }.
 *                 One that is not whole is refused alone, so whoever saves looks at `refused`: those are not kept. `repaired` lost
 *                 only names of nobody in them. It throws when the disk fails, and then what was not written is not in the list.
 *                 `without` are ids of tasks that are only here and go away when the others are written: one that has moved to a
 *                 platform takes the place of its old self in one step, and the list never misses it. When any is refused, none goes
 *   forget()      deletes all of this project that has a name here, with what was left beside it
 *   folders(), copyFrom(from, to), dropCopied(from, to)   for a folder that was renamed or moved: store-folders.mjs
 *
 * The files say nothing of which task they have, and a damaged one cannot say it either. So their names are in a list of
 * their own, one for each project, which is written first: a task is never on the disk without being named. While they are
 * being written, the new ones are in `writing` too. One of those without a file was never written, because the disk was full
 * or the app was stopped: it is not a task. One without a file that is not in `writing` was there once, so it is damaged.
 */
import { CommandError } from '../../core/command-error.mjs';
import { problemsOf, TASK_FORMAT, withOwnNames } from '../../core/tasks/task.mjs';
import { createRecords, NewerFormat } from '../records.mjs';
import { createFolders } from './store-folders.mjs';

const LISTS = 'task-lists';
const LIST_FORMAT = 1;
/**
 * As many files as are open at the same time. Each is on the disk before its name changes to the real one, and that wait is
 * nearly all the time that saving takes: one wait for several needs them in one file, and there one damage would hide them all.
 */
const AT_ONCE = 50;
const NONE = Object.freeze({ tasks: [], whole: true, writing: [] });

const isEntry = (one) => typeof one?.id === 'string' && typeof one.key === 'string';
const isList = (value) => Array.isArray(value?.tasks) && value.tasks.every(isEntry) && typeof value.whole === 'boolean' && (value.writing === undefined || (Array.isArray(value.writing) && value.writing.every((id) => typeof id === 'string')));
const isTheTask = ({ state, value, aside }, id) => state === 'found' && !aside && value?.id === id && problemsOf(value).length === 0;
const entryOf = ({ id, key }) => ({ id, key });
const parted = (all, size) => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));

/** Those that can be kept, and by name those that were put right or cannot be: one that is wrong takes no other one with it. */
function sorted(tasks) {
  const all = tasks.map((task) => ({ task, problems: problemsOf(task) }));
  // A name is only for the eye, so one that is of nobody here goes away and the task stays.
  const isOnlyNames = ({ problems }) => problems.length === 1 && problems[0] === 'names';
  return {
    good: all.flatMap((one) => (one.problems.length === 0 ? one.task : isOnlyNames(one) ? withOwnNames(one.task) : [])),
    repaired: all.filter(isOnlyNames).map(({ task }) => task.id),
    refused: all.filter((one) => one.problems.length > 0 && !isOnlyNames(one)).map(({ task, problems }) => ({ id: task?.id ?? null, key: task?.key ?? null, problems })),
  };
}

/** One after the other: two that add to the list at the same time would each write it without the other's. */
function oneByOne() {
  let last = Promise.resolve();
  return (act) => { const now = last.then(act); last = now.catch(() => {}); return now; };
}

/** What is on the disk of the project in `folder`, whichever is open. */
function createFiles(dataStore, digest) {
  const lists = createRecords(dataStore, { collection: LISTS, format: LIST_FORMAT });
  const known = new Map();
  /** The name of a folder on every system, so without the colon of the digest. One reader for each, which knows what it read last. */
  function recordsOf(folder) {
    const collection = `tasks-${digest.sha256(folder).replace(/^.*:/, '').slice(0, 32)}`;
    if (!known.has(collection)) known.set(collection, { collection, ...createRecords(dataStore, { collection, format: TASK_FORMAT }) });
    return known.get(collection);
  }

  async function listOf(folder) {
    const { state, value, aside } = await lists.load(folder);
    if (state === 'absent') return NONE;
    if (state === 'found' && !aside && isList(value)) return { ...NONE, ...value };
    // One from a newer app is left as it is: saving is refused, and what can be read is still shown.
    const found = await dataStore.list(recordsOf(folder).collection);
    return { tasks: found.map(({ value: task }) => task).filter(isEntry).map(entryOf), whole: false, writing: [] };
  }

  /** The list without those that were never written, or are not yet. `isOpen`: a save has not ended, or was cut before it could say so. */
  async function writtenOf(folder) {
    const { tasks, whole, writing } = await listOf(folder);
    const { collection } = recordsOf(folder);
    const never = new Set();
    for (const ids of parted(writing, AT_ONCE)) for (const [id, { state }] of await dataStore.readAll(collection, ids)) if (state === 'absent') never.add(id);
    return { tasks: tasks.filter(({ id }) => !never.has(id)), whole, isOpen: writing.length > 0 };
  }

  async function read(folder, id) {
    const records = recordsOf(folder);
    let found = await records.load(id);
    if (found.state === 'absent') {
      const { tasks, writing } = await listOf(folder);
      if (writing.includes(id) || !tasks.some((one) => one.id === id)) return null;
      // It may have been written between the two readings.
      found = await records.load(id);
    }
    if (found.state === 'newer') throw new NewerFormat(id);
    if (!isTheTask(found, id)) throw new CommandError('task-damaged');
    return found.value;
  }

  async function remove(folder) {
    const { collection } = recordsOf(folder);
    for (const { id } of (await listOf(folder)).tasks) await dataStore.remove(collection, id);
    await dataStore.remove(LISTS, folder);
  }

  return { lists, recordsOf, writtenOf, read, remove };
}

/** `write(folder, tasks, without)`: the list is written before and after new names, and after when one was left open. Otherwise not at all. */
function writerOf({ lists, recordsOf, writtenOf }, dataStore) {
  /** The ids of those that were written, and what stopped it, or null. */
  async function writeRecords(folder, tasks) {
    const done = [];
    for (const some of parted(tasks, AT_ONCE)) {
      // A new reading of a platform takes the place of the last one; what a person wrote here is never replaced unseen.
      const { written, error } = await recordsOf(folder).saveAll(some.map((task) => ({ id: task.id, value: task, replaces: task.source.provider !== 'local' }))).catch((reason) => ({ written: [], error: reason }));
      done.push(...written);
      if (error) return { done, error };
    }
    return { done, error: null };
  }

  return async function write(folder, tasks, without = []) {
    const { isOpen, ...before } = await writtenOf(folder);
    const had = new Set(before.tasks.map(({ id }) => id));
    const fresh = tasks.filter(({ id }) => !had.has(id));
    const named = (some) => [...before.tasks, ...some.map(entryOf)];
    if (fresh.length > 0) await lists.save(folder, { ...before, tasks: named(fresh), writing: fresh.map(({ id }) => id) });
    const { done, error } = await writeRecords(folder, tasks);
    const written = new Set(done);
    const gone = error ? [] : before.tasks.filter(({ id }) => without.includes(id)).map(({ id }) => id);
    const now = named(fresh.filter(({ id }) => written.has(id))).filter(({ id }) => !gone.includes(id));
    // When this fails `writing` stays, and says the same: the next save puts it right.
    const isTold = fresh.length > 0 || isOpen || gone.length > 0 ? await lists.save(folder, { ...before, tasks: now, writing: [] }).then(() => true, () => false) : true;
    if (error) throw error;
    if (gone.length === 0) return;
    // The list first: a record without its name is not a task, and a name without its record is a damaged one.
    if (!isTold) throw new CommandError('task-not-written');
    for (const id of gone) await dataStore.remove(recordsOf(folder).collection, id).catch(() => {});
  };
}

export function createStore({ dataStore, project, digest }) {
  const files = createFiles(dataStore, digest);
  const { writtenOf, read, remove } = files;
  const write = writerOf(files, dataStore);
  const inTurn = oneByOne();
  return Object.freeze({
    ...createFolders({ dataStore, lists: files.lists, listed: LISTS, isKnown: ({ format, value }) => format === LIST_FORMAT && isList(value), files, write, inTurn }),
    async entries() {
      const folder = project.folder();
      const { tasks, whole } = folder ? await writtenOf(folder) : NONE;
      return { tasks, whole };
    },
    read: async (id) => { const folder = project.folder(); return folder ? read(folder, id) : null; },
    async save(tasks, { without = [] } = {}) {
      const folder = project.need();
      const { good, repaired, refused } = sorted(tasks);
      if (!without.every((id) => id.startsWith('local:'))) throw new Error('only a task of this computer can go away');
      // A platform can name a task twice in one reading: the last one holds.
      const once = [...new Map(good.map((task) => [task.id, task])).values()];
      const gone = refused.length > 0 ? [] : without;
      if (once.length > 0 || gone.length > 0) await inTurn(() => write(folder, once, gone));
      return { repaired, refused };
    },
    async forget() {
      const folder = project.need();
      await inTurn(() => remove(folder));
    },
  });
}
