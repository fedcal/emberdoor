/**
 * Keeps one page of an import in the records of the tasks (slice T1), given with `found(id)`: `{ id, task, damaged }`. A task that is there keeps what the person wrote.
 * A record that cannot be read, is of a newer app, or is refused by the store, is left as it is and said to be `damaged`. A task outside the
 * choice is updated when it is here, and not added when it is not.
 */
import { keptWith } from '../../core/tasks/github-task.mjs';

/**
 * `guard` throws once another project is open. It is looked at before every call of the store, which takes the folder
 * of the project at the moment it is called. Answers the state of each task by its id: new, present, damaged, absent.
 */
export async function keptPage(store, entries, guard) {
  const wanted = new Map(entries.filter(({ task }) => task).map(({ kind, task }) => [task.id, { kind, task }]));
  guard();
  const found = await Promise.all([...wanted.keys()].map(store.found));
  const states = new Map();
  const records = [];
  for (const { id, task: before, damaged } of found) {
    const { kind, task } = wanted.get(id);
    const state = damaged ? 'damaged' : before ? 'present' : kind === 'task' ? 'new' : 'absent';
    states.set(id, state);
    if (state === 'present') records.push(keptWith(before, task));
    if (state === 'new') records.push(task);
  }
  guard();
  const { refused } = records.length > 0 ? await store.save(records) : { refused: [] };
  // Not kept: what was here before is as it was.
  for (const { id } of refused) states.set(id, 'damaged');
  return states;
}

const AT_ONCE = 100;

/** The ids of the tasks of `repository` that are kept here, and when the oldest of them was read. */
export async function keptOf(store, repository, guard) {
  guard();
  const { tasks } = await store.entries();
  const prefix = `github:${repository}#`.toLowerCase();
  const ids = tasks.map(({ id }) => id).filter((id) => id.toLowerCase().startsWith(prefix));
  let since = null;
  for (let at = 0; at < ids.length; at += AT_ONCE) {
    guard();
    for (const { task } of await Promise.all(ids.slice(at, at + AT_ONCE).map(store.found))) {
      if (task?.readAt && (!since || task.readAt < since)) since = task.readAt;
    }
  }
  return { known: ids, since };
}
