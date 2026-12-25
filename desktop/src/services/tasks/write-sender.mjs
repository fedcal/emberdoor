/**
 * Sends the calls of one write that a person said yes to, one after the other, each one once. A call is on the disk as `unknown`
 * before its adapter starts: whatever happens then, it is not sent again by itself.
 */
import { callFrom, notSent, resultOf, unknownCall } from '../../core/tasks/write-rules.mjs';

/** One call: on the disk as unknown, then sent, then on the disk as it ended. Answers with the record that has it. */
async function sendCall({ keeper, isLeaving, record, call, writer }) {
  const at = record.calls.length;
  const withCall = (entry, more) => ({ ...record, ...more, calls: [...record.calls, entry] });
  if (isLeaving()) return withCall(notSent(call, 'stopped'));
  const stopped = await keeper.stop(record);
  if (stopped) return withCall(notSent(call, 'not-allowed', stopped.detail));
  const { writeId, change, account } = record;
  const attempt = withCall(unknownCall(call, 'unexpected-answer', 'no-answer-yet'), { attempts: [keeper.time()], program: null });
  try { await keeper.put(attempt); } catch { return withCall(notSent(call, 'not-allowed', 'not-kept')); }
  let noted = Promise.resolve();
  let isOver = false;
  // An adapter that says it again after its answer would bring back, as unknown, a call that is over.
  const started = (program) => { if (!isOver) noted = keeper.put({ ...attempt, program }).catch(() => {}); };
  let answer = null;
  try { answer = await writer.write({ change, writeId, account, done: record.calls, call, sentAt: null }, started); } catch { /* It may have been sent: callFrom says unknown. */ }
  isOver = true;
  await noted;
  const entry = callFrom(call, answer);
  const ended = withCall(entry, { attempts: entry.outcome === 'unknown' ? attempt.attempts : [], program: null });
  try { await keeper.put(ended); } catch { return { ...attempt, calls: attempt.calls.with(at, unknownCall(call, 'not-allowed', 'not-kept')) }; }
  return ended;
}

/** `(preview, by) => WriteResult`; `by` is `press` or `rule`. After a call that is not done, the others are not sent. */
export const createSender = ({ keeper, isLeaving }) => async function sendAll({ shown, plan, writer, done }, by) {
  const { writeId, change, task } = shown;
  let record = { writeId, change, task, account: plan.account, by, at: keeper.time(), calls: done, attempts: [], program: null };
  keeper.running.add(writeId);
  keeper.begun.add(writeId);
  try {
    for (const call of plan.calls) {
      const goesOn = record.calls.every(({ outcome }) => outcome === 'done');
      record = goesOn ? await sendCall({ keeper, isLeaving, record, call, writer }) : { ...record, calls: [...record.calls, notSent(call)] };
    }
  } finally { keeper.running.delete(writeId); }
  // Kept with all its calls: without the rest nobody could go on after a restart.
  const isTold = record.calls.some(({ outcome }) => ['done', 'unknown', 'refused'].includes(outcome));
  await (isTold ? keeper.put(record).then(() => keeper.settle(record)) : keeper.drop(writeId)).catch(() => {});
  return resultOf(record);
};
