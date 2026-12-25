/**
 * The third way out of a write that nobody knows the end of: the platform has something that looks the same, and a person says that it
 * is the one that was sent. The app never says so by itself, also when there is only one and every word is equal.
 *
 * Nothing is sent. What the person can point at is what the platform shows at this moment: it is read again before the question, and what
 * was seen before is not enough. One that belongs to another task of this computer is refused, and so is one of which that cannot be told.
 */
import { itIsThisDialog } from '../../core/tasks/write-dialog.mjs';
import { providerOf, resultOf, saidByPerson } from '../../core/tasks/write-rules.mjs';

const isUnknown = ({ outcome }) => outcome === 'unknown';
/** With one of these the look did not reach the platform, and what is beside them was seen before. */
const wasNotRead = ({ reason, detail }) => reason === 'program-missing' || detail === 'still-running';

/** Whether this line of a history says that the number is of the task it is about, by another write than `writeId`. */
const claims = ({ place }, number, writeId) => ({ what, id, write }) => what === 'write' && id !== writeId && write.kind === 'create' && write.place.toLowerCase() === place.toLowerCase() && write.calls[0]?.made === number;

/** `taken`, `taken-not-known`, or null. An imported task that is only a copy of the thing belongs to nobody yet. */
async function whoseIs({ history, store, keeper }, { writeId, change, task }, call, number) {
  const { numbers } = await keeper.known({ writeId, change, task }, call.what);
  if (numbers.includes(number)) return 'taken';
  if (change.kind !== 'create') return null;
  try {
    const own = `${providerOf(change.place)}:${change.place}#${number}`;
    const isClaim = claims(change, number, writeId);
    const { state, entries } = await history.read(own);
    if (entries.some((line) => line.what === 'moved' || isClaim(line))) return 'taken';
    if (state === 'damaged' || state === 'newer') return 'taken-not-known';
    // One that got its number and could not be saved under it is still here under its old key.
    for (const { id } of (await store.entries()).tasks) {
      if (!id.startsWith('local:') || id === task) continue;
      const other = await history.read(id);
      if (other.entries.some(isClaim)) return 'taken';
      if (other.state === 'damaged' || other.state === 'newer') return 'taken-not-known';
    }
    return null;
  } catch { return 'taken-not-known'; }
}

/** `{ answer, result }`: `said`, or why not. `result` is the write as it is known now, and null when it is not on the list. */
export function createItIsThis({ keeper, look, askToConfirm, history, store }) {
  const given = { history, store, keeper };
  /** The end of one after that of the other: two writes are never given the same thing. */
  let turn = Promise.resolve();
  const inTurn = (work) => { const mine = turn.then(work); turn = mine.catch(() => {}); return mine; };

  async function put(writeId, number, seen) {
    const record = await keeper.find(writeId);
    const at = record?.calls.findIndex(isUnknown) ?? -1;
    if (at < 0) return { answer: 'ended', result: record ? resultOf(record) : seen };
    const taken = await whoseIs(given, record, record.calls[at], number);
    if (taken) return { answer: taken, result: resultOf(record) };
    const next = { ...record, attempts: [], program: null, calls: record.calls.with(at, saidByPerson(record.calls[at], number)) };
    try { await keeper.put(next); } catch { return { answer: 'not-kept', result: resultOf(record) }; }
    await keeper.settle(next).catch(() => {});
    return { answer: 'said', result: resultOf(next) };
  }

  return async function itIsThis(writeId, number) {
    if (!await keeper.find(writeId)) return { answer: 'not-there', result: null };
    const result = await look(writeId);
    const call = result.calls.find(isUnknown);
    if (!call) return { answer: 'ended', result };
    if (wasNotRead(call)) return { answer: call.detail === 'still-running' ? 'still-running' : 'gone', result };
    if (!call.candidates?.includes(number)) return { answer: 'gone', result };
    const record = await keeper.find(writeId);
    if (!record) return { answer: 'ended', result };
    const taken = await whoseIs(given, record, call, number);
    if (taken) return { answer: taken, result };
    if (!await askToConfirm(itIsThisDialog(record, { number, after: call.after, isWhole: !result.historyNotRead }))) return { answer: 'cancelled', result };
    return inTurn(() => put(writeId, number, result));
  };
}
