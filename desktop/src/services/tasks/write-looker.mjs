/** The two ways out of a write that nobody knows the end of: the app looks, or a person did. Neither of them sends anything. */
import { CommandError } from '../../core/command-error.mjs';
import { letGoDialog } from '../../core/tasks/write-dialog.mjs';
import { callFrom, FORGOTTEN_MS, isSettled, resultOf, sentAtOf, unknownCall } from '../../core/tasks/write-rules.mjs';

/** A program from before the restart may still send: nobody can say what happened while it is there. */
const isStillRunning = (keeper, { writeId, program, attempts }, writer) => keeper.running.has(writeId)
  || (program !== null && keeper.now().getTime() - Date.parse(attempts.at(-1)) < FORGOTTEN_MS && Boolean(writer?.isRunning(program)));

async function lookOnce(keeper, writeId) {
  const record = await keeper.find(writeId);
  if (!record) throw new CommandError('unexpected');
  const at = record.calls.findIndex(({ outcome }) => outcome === 'unknown');
  if (at < 0) return resultOf(record);
  const call = record.calls[at];
  const as = (entry, more = {}) => ({ ...record, ...more, calls: record.calls.with(at, entry) });
  const writer = keeper.writerOf(record.change);
  if (!writer) return resultOf(as({ ...call, reason: 'program-missing' }));
  if (isStillRunning(keeper, record, writer)) return resultOf(as({ ...call, detail: 'still-running' }));
  const { change, account, attempts } = record;
  let answer = null;
  try { answer = await writer.look({ change, writeId, account, done: record.calls.slice(0, at), call, sentAt: sentAtOf(attempts) }); } catch { /* It says nothing: still unknown. */ }
  const found = callFrom(call, answer);
  // What the first answer made is not forgotten because a later reading did not find it.
  const entry = call.made && !found.made ? { ...found, made: call.made } : found;
  const next = as(entry, entry.outcome === 'unknown' ? {} : { attempts: [], program: null });
  try { await keeper.put(next); } catch { return resultOf(as(unknownCall(call, 'not-allowed', 'not-kept'))); }
  await keeper.settle(next).catch(() => {});
  return resultOf(next);
}

/** Two looks at the same write at the same time are one. */
export function createLook(keeper) {
  const going = new Map();
  return function look(writeId) {
    if (!going.has(writeId)) going.set(writeId, lookOnce(keeper, writeId).finally(() => going.delete(writeId)));
    return going.get(writeId);
  };
}

export const createLetGo = ({ keeper, askToConfirm }) => async function letGo(writeId) {
  if (writeId === null) {
    if (await keeper.list() !== null) return 'not-there';
    if (!await askToConfirm(letGoDialog(null))) return 'cancelled';
    await keeper.begin();
    return 'let-go';
  }
  const record = await keeper.find(writeId);
  if (!record) return 'not-there';
  if (isStillRunning(keeper, record, keeper.writerOf(record.change))) return 'still-running';
  if (!isSettled(record.attempts, keeper.now())) return 'too-early';
  if (!await askToConfirm(letGoDialog(record))) return 'cancelled';
  // A look may have found out while the dialog was open.
  const still = await keeper.find(writeId);
  if (!still) return 'not-there';
  await keeper.settle(still, { letGo: keeper.time() });
  return 'let-go';
};
