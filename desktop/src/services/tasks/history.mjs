/**
 * What happened to a task, one line for each thing, on this computer: what was written on a platform and how it ended, and what
 * other parts add. It has texts and names of others, so it is never in the log, and goes with the reading copies (T27).
 *
 *   add(task, { what, id?, … })   the time is put here. A line with the `id` of an earlier one takes its place. It rejects when
 *                                 it is not on the disk, so whoever may not go on without it can stop
 *   read(task)                    { state: 'found' | 'absent' | 'damaged' | 'newer', entries }, the oldest first
 *   forget(task)                  with everything that was left beside it
 *
 * `task` is the id of the task. A write that nobody said a task for is under its own `writeId`.
 */
import { createRecords } from '../records.mjs';

export const HISTORY = 'task-history';

export function createHistory({ dataStore, now = () => new Date() }) {
  const records = createRecords(dataStore, { collection: HISTORY, format: 1 });
  let last = Promise.resolve();
  const inTurn = (work) => { const turn = last.then(work); last = turn.catch(() => {}); return turn; };
  async function read(task) {
    const { state, value } = await records.load(task);
    return state === 'found' && !Array.isArray(value) ? { state: 'damaged', entries: [] } : { state, entries: value ?? [] };
  }
  return {
    read: (task) => inTurn(() => read(task)),
    add: (task, entry) => inTurn(async () => {
      const { entries } = await read(task);
      const line = { at: now().toISOString().replace(/\.\d{3}Z$/, 'Z'), ...entry };
      const at = line.id === undefined ? -1 : entries.findIndex(({ id }) => id === line.id);
      await records.save(task, at < 0 ? [...entries, line] : entries.with(at, line));
    }),
    forget: (task) => inTurn(() => dataStore.remove(HISTORY, task)),
  };
}
