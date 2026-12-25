/**
 * What happened to a task, one line for each thing, on this computer: what was written on a platform and how it ended, and what
 * other parts add. It has texts and names of others, so it is never in the log, and goes with the reading copies (T27).
 *
 *   add(task, { what, id?, … })   the time is put here. A line with the `id` of an earlier one takes its place. It rejects when
 *                                 it is not on the disk, so whoever may not go on without it can stop
 *   read(task)                    { state: 'found' | 'absent' | 'damaged' | 'newer', entries }, the oldest first. `damaged`: some
 *                                 lines, or all, could not be read, and `entries` has the others
 *   forget(task)                  with everything that was left beside it
 *
 * A line that cannot be read stays in the file where it is, so it is told each time until the task is forgotten. When it is the
 * whole file, or the file is gone and only an older copy lies beside it, an empty line (null) takes the place of what was lost: so
 * what is added later never makes the history look whole. Who must not do a thing twice counts on that (write-keeper.mjs).
 *
 * `task` is the id of the task. A write that nobody said a task for is under its own `writeId`.
 */
import { isObject, isToldWrite } from '../../core/tasks/write-rules.mjs';
import { createRecords } from '../records.mjs';

export const HISTORY = 'task-history';

const isLine = (one) => isObject(one) && Number.isFinite(Date.parse(one.at)) && typeof one.what === 'string' && (one.id === undefined || typeof one.id === 'string')
  && (one.what !== 'write' || isToldWrite(one.write));

export function createHistory({ dataStore, now = () => new Date() }) {
  const records = createRecords(dataStore, { collection: HISTORY, format: 1, isWhole: Array.isArray });
  let last = Promise.resolve();
  const inTurn = (work) => { const turn = last.then(work); last = turn.catch(() => {}); return turn; };
  async function read(task) {
    const { state, value, aside } = await records.load(task);
    const own = Array.isArray(value) ? value : [];
    const isLost = aside || state === 'damaged' || (state === 'found' && own !== value);
    const lines = isLost ? [null, ...own] : own;
    const entries = lines.filter(isLine);
    return { state: state === 'found' && entries.length < lines.length ? 'damaged' : state, entries, lines };
  }
  return {
    read: (task) => inTurn(async () => { const { state, entries } = await read(task); return { state, entries }; }),
    add: (task, entry) => inTurn(async () => {
      const line = { at: now().toISOString().replace(/\.\d{3}Z$/, 'Z'), ...entry };
      if (!isLine(line)) throw new Error('this line of the history could not be read again');
      const { lines } = await read(task);
      const at = line.id === undefined ? -1 : lines.findIndex((one) => isLine(one) && one.id === line.id);
      await records.save(task, at < 0 ? [...lines, line] : lines.with(at, line));
    }),
    forget: (task) => inTurn(() => dataStore.remove(HISTORY, task)),
  };
}
