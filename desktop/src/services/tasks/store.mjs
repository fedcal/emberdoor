/**
 * The records of the tasks (interface 1.1) of the project that is open, in the app's own data and never in the project.
 *
 *   entries()     -> { tasks: [{ id, key }], whole }. `whole` is false when the list itself was damaged once: then some may be missing
 *   read(id)      -> the task, or null for one that is not here. One that is here and cannot be read throws `task-damaged`,
 *                    and one from a newer app throws NewerFormat: neither is ever said to be gone
 *   save(tasks)   whole records, new ones and new readings. When it fails, what was not written is not in the list
 *   forget()      deletes all of this project that has a name here, with what was left beside it
 *
 * The files say nothing of which task they have, and a damaged one cannot say it either. So their names are in a list of
 * their own, one for each project, which is written first: a task is never on the disk without being named.
 */
import { CommandError } from '../../core/command-error.mjs';
import { problemsOf, TASK_FORMAT } from '../../core/tasks/task.mjs';
import { createRecords, NewerFormat } from '../records.mjs';

const LISTS = 'task-lists';
const LIST_FORMAT = 1;
/** What a stop in the middle can leave named and not written. */
const AT_ONCE = 50;
const NONE = Object.freeze({ tasks: [], whole: true });

const isEntry = (one) => typeof one?.id === 'string' && typeof one.key === 'string';
const isList = (value) => Array.isArray(value?.tasks) && value.tasks.every(isEntry) && typeof value.whole === 'boolean';
const entryOf = ({ id, key }) => ({ id, key });
const parted = (all, size) => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));

/** One after the other: two that add to the list at the same time would each write it without the other's. */
function oneByOne() {
  let last = Promise.resolve();
  return (act) => { const now = last.then(act); last = now.catch(() => {}); return now; };
}

/**
 * Writes them side by side, because each waits for the disk: 5,000 took 22 seconds on a Mac, and 38 one after the other.
 * The answer has the id and the error of each that could not be written.
 */
async function failuresOf({ load, save }, tasks) {
  const ended = await Promise.allSettled(tasks.map(async (task) => {
    // Read first, so that a new reading of a platform is not taken for a change of another program and copied aside.
    if (task.source.provider !== 'local') await load(task.id);
    await save(task.id, task);
  }));
  return new Map(ended.flatMap(({ status, reason }, i) => (status === 'rejected' ? [[tasks[i].id, reason]] : [])));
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
    if (state === 'found' && !aside && isList(value)) return value;
    // One from a newer app is left as it is: saving is refused, and what can be read is still shown.
    const found = await dataStore.list(recordsOf(folder).collection);
    return { tasks: found.map(({ value: task }) => task).filter(isEntry).map(entryOf), whole: false };
  }

  async function read(folder, id) {
    const { state, value, aside } = await recordsOf(folder).load(id);
    if (state === 'newer') throw new NewerFormat(id);
    if (state === 'found' && !aside && value?.id === id && problemsOf(value).length === 0) return value;
    if (state === 'absent' && !(await listOf(folder)).tasks.some((one) => one.id === id)) return null;
    throw new CommandError('task-damaged');
  }

  /** What was not written goes out of the list again. */
  async function writeSome(folder, some, before) {
    const had = new Set(before.tasks.map(({ id }) => id));
    const fresh = some.filter(({ id }) => !had.has(id));
    const after = { ...before, tasks: [...before.tasks, ...fresh.map(entryOf)] };
    if (fresh.length > 0) await lists.save(folder, after);
    const failed = await failuresOf(recordsOf(folder), some);
    if (failed.size === 0) return after;
    const stays = ({ id }) => had.has(id) || !failed.has(id);
    await lists.save(folder, { ...after, tasks: after.tasks.filter(stays) }).catch(() => {});
    throw [...failed.values()][0];
  }

  async function remove(folder) {
    const { collection } = recordsOf(folder);
    for (const { id } of (await listOf(folder)).tasks) await dataStore.remove(collection, id);
    await dataStore.remove(LISTS, folder);
  }

  return { listOf, read, writeSome, remove };
}

export function createStore({ dataStore, project, digest }) {
  const { listOf, read, writeSome, remove } = createFiles(dataStore, digest);
  const inTurn = oneByOne();
  return Object.freeze({
    entries: async () => { const folder = project.folder(); return folder ? listOf(folder) : NONE; },
    read: async (id) => { const folder = project.folder(); return folder ? read(folder, id) : null; },
    async save(tasks) {
      const folder = project.need();
      const wrong = tasks.flatMap(problemsOf);
      if (wrong.length > 0) throw new Error(`not the record of a task: ${[...new Set(wrong)].join(', ')}`);
      // A platform can name a task twice in one reading: the last one holds.
      const once = [...new Map(tasks.map((task) => [task.id, task])).values()];
      await inTurn(async () => {
        let now = await listOf(folder);
        for (const some of parted(once, AT_ONCE)) now = await writeSome(folder, some, now);
      });
    },
    async forget() {
      const folder = project.need();
      await inTurn(() => remove(folder));
    },
  });
}
