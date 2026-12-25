/**
 * Which task is held by which run, and what makes it free. Two programs must never work in one folder, so a task is
 * held from the moment a start is asked for until it is known that nothing of its run is left. Tables only: who asks a
 * program to start or to stop is the port.
 *
 *   starting   the program was asked to start, and has not answered
 *   ended      it has not answered either, but has said `run-ended`: its program is gone
 *   late       the start took too long. It can still begin, also after a stop that found nothing to stop
 *   working    it has started
 *   leaving    it began, or may have, and nobody waits for it any more: only a stop asked for now, or its last word, frees
 *   free       nothing is left. Such a run is not kept, and nothing that comes of it later counts
 */
const NEXT = Object.freeze({
  starting: { started: 'working', refused: 'free', failed: 'leaving', late: 'late', gone: 'ended' },
  ended: { started: 'working', refused: 'free', failed: 'free', late: 'free' },
  late: { started: 'leaving', refused: 'free', failed: 'leaving', gone: 'free' },
  working: { gone: 'free' },
  leaving: { stopped: 'free', gone: 'free' },
});
export const HOLD_STATES = Object.freeze([...Object.keys(NEXT), 'free']);
/**
 * `started`, `refused` and `failed` are the answer to the start: yes, a clear no, and none that can be read. `late`: none
 * in time. `stopped`: a stop that was asked for while `leaving` has settled. `gone`: the program said `run-ended`.
 */
export const HOLD_NEWS = Object.freeze(['started', 'refused', 'failed', 'late', 'stopped', 'gone']);

/** Each hold is `{ runId, taskId, state }`. A table is never changed: `hold` and `moved` give back another. */
export const NO_HOLDS = Object.freeze([]);
export const hold = (holds, { runId, taskId }) => Object.freeze([...holds, Object.freeze({ runId, taskId, state: 'starting' })]);

export const stateOf = (holds, runId) => holds.find((one) => one.runId === runId)?.state ?? 'free';
export const isHeld = (holds, taskId) => holds.some((one) => one.taskId === taskId);

/** The table after `news` of one run. What the state of that run has no place for changes nothing. */
export function moved(holds, runId, news) {
  if (!HOLD_NEWS.includes(news)) throw new TypeError(`not something that happens to a hold: ${news}`);
  const next = holds.map((one) => (one.runId === runId ? Object.freeze({ ...one, state: NEXT[one.state][news] ?? one.state }) : one));
  return Object.freeze(next.filter(({ state }) => state !== 'free'));
}
