/**
 * What the app did, on this computer only: the time, the name of the operation and how it ended. The person
 * can read it and delete it on the About page. It never leaves the computer.
 */
import { createRecords } from './records.mjs';

const KEPT = 200;

export function createLog(store, { now = () => new Date().toISOString() } = {}) {
  const records = createRecords(store, { collection: 'log', format: 1 });
  let last = Promise.resolve();
  const read = async () => { const { value } = await records.load(); return Array.isArray(value) ? value : []; };
  /** One after the other, so that two operations that end together are both kept. */
  const inTurn = (work) => { const turn = last.then(work); last = turn.catch(() => {}); return turn; };

  return {
    read,
    /** `at` is given only for what happened before this run. */
    note: ({ operation, outcome, reason, at }) => inTurn(async () => records.save(undefined, [...await read(), { at: at ?? now(), operation, outcome, reason }].slice(-KEPT))),
    clear: () => inTurn(() => store.remove('log')),
  };
}
