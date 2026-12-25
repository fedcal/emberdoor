/**
 * The writes on a platform that are not over: those whose end nobody knows, and those that stopped half way. One document in
 * the app's own data, so that after a restart nothing is sent twice. It has texts of tasks, as the reading copies have (T27).
 *
 * One list and not a file for each: when it cannot be read, nobody can say that nothing is unknown, and nothing may be sent.
 */
import { isWrite } from '../../core/tasks/write-rules.mjs';
import { createRecords } from '../records.mjs';

export const OPEN_WRITES = 'task-writes';

export function createOpenWrites(store) {
  const isList = (value) => Array.isArray(value) && value.every(isWrite);
  const records = createRecords(store, { collection: OPEN_WRITES, format: 1, isWhole: isList });
  let last = Promise.resolve();
  const inTurn = (work) => { const turn = last.then(work); last = turn.catch(() => {}); return turn; };
  /** The list, or null when it cannot be read. */
  async function read() {
    const { state, value } = await records.load();
    if (state === 'absent') return [];
    return state === 'found' && isList(value) ? value : null;
  }
  const change = (next) => inTurn(async () => {
    const list = await read();
    if (list === null) throw new Error('the list of the open writes cannot be read');
    await records.save(undefined, next(list));
  });

  return Object.freeze({
    list: () => inTurn(read),
    /** The new record takes the place of the one with its writeId. It rejects when it is not on the disk. */
    async put(record) {
      if (!isWrite(record)) throw new Error('this record would make the list one that cannot be read');
      await change((list) => [...list.filter(({ writeId }) => writeId !== record.writeId), record]);
    },
    drop: (gone) => change((list) => list.filter(({ writeId }) => writeId !== gone)),
    /** Begins anew. The one that could not be read stays beside it, and one of a newer app is never replaced. */
    begin: () => inTurn(async () => { await records.load(); await records.save(undefined, []); }),
  });
}
