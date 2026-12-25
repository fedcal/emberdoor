/** The two ways out of a write that nobody knows the end of: the app looks, or a person did. Neither of them sends anything. */
import { CommandError } from '../../core/command-error.mjs';
import { letGoDialog } from '../../core/tasks/write-dialog.mjs';
import { callFromLook, FORGOTTEN_MS, isSettled, isTimeKnown, resultOf, sentAtOf, unknownCall } from '../../core/tasks/write-rules.mjs';

/** A program from before the restart may still send: nobody can say what happened while it is there. */
const isStillRunning = (keeper, { writeId, program }, writer) => keeper.running.has(writeId) || (program !== null && Boolean(writer?.isRunning(program)));
/**
 * After an hour its number may be that of another program. The app goes on concluding nothing, and a person may decide.
 *
 * When the date of the attempt cannot be used, the hour is counted from the start of this run of the app, by a clock that nobody can
 * set. A program that is not in `running` was started before this run, so the count never begins too early, and nobody waits longer.
 * It is not a shorter time, because the limit of a program is a timer of the app that started it: when that app has gone, nothing
 * ends the program, and nobody can show that it has stopped sending.
 */
function mayStillSend(keeper, record, writer) {
  if (!isStillRunning(keeper, record, writer)) return false;
  if (keeper.running.has(record.writeId)) return true;
  const since = isTimeKnown(record.attempts, keeper.now()) ? keeper.now().getTime() - Date.parse(record.attempts.at(-1)) : keeper.uptime();
  return since < FORGOTTEN_MS;
}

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
  const { numbers: known, isWhole } = await keeper.known(record, call.what);
  const say = (one) => ({ ...resultOf(one), ...(isWhole ? {} : { historyNotRead: true }) });
  try { answer = await writer.look({ change, writeId, account, done: record.calls.slice(0, at), call, sentAt: sentAtOf(attempts), known }); } catch { /* It says nothing: still unknown. */ }
  const entry = callFromLook(call, answer, isTimeKnown(attempts, keeper.now()));
  const next = as(entry, entry.outcome === 'unknown' ? {} : { attempts: [], program: null });
  try { await keeper.put(next); } catch { return say(as(unknownCall(call, 'not-allowed', 'not-kept'))); }
  await keeper.settle(next).catch(() => {});
  return say(next);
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
  if (mayStillSend(keeper, record, keeper.writerOf(record.change))) return 'still-running';
  const timeKnown = isTimeKnown(record.attempts, keeper.now());
  if (timeKnown && !isSettled(record.attempts, keeper.now())) return 'too-early';
  if (!await askToConfirm(letGoDialog(record, { timeKnown }))) return 'cancelled';
  // A look may have found out while the dialog was open.
  const still = await keeper.find(writeId);
  if (!still) return 'not-there';
  await keeper.settle(still, { letGo: keeper.time() });
  return 'let-go';
};
