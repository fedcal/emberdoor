/**
 * A clock that a test moves by hand: sixty seconds of silence take no time, and are the same on a busy machine.
 * It has the two parts that `createEngine` asks for, `now` and `after`, and what a test needs to look at them.
 */
export const OPENING = Date.parse('2026-12-25T10:00:00Z');

/** What was started and does not wait for the clock, such as a check that answers at once, goes on before the next moment. */
const rest = () => new Promise((resolve) => { setImmediate(resolve); });

export function handClock(opening = OPENING) {
  let now = opening;
  let waiting = [];
  let started = 0;
  let most = 0;

  const dueBy = (until) => waiting.filter(({ at }) => at <= until).toSorted((one, other) => one.at - other.at)[0];
  return Object.freeze({
    now: () => now,
    after(ms, act) {
      const one = { at: now + ms, act };
      waiting = [...waiting, one];
      started += 1;
      most = Math.max(most, waiting.length);
      return () => { waiting = waiting.filter((other) => other !== one); };
    },
    /** Everything due in the next `ms`, each at its own moment. */
    async advance(ms) {
      const until = now + ms;
      await rest();
      for (let one = dueBy(until); one; one = dueBy(until)) {
        waiting = waiting.filter((other) => other !== one);
        now = Math.max(now, one.at);
        one.act();
        await rest();
      }
      now = until;
    },
    /** The clock of the computer is set to another time: nothing that waits is due for it. */
    set(time) { now = time; },
    /** How many things wait now, the most that ever waited together, and how many were started in all. */
    counts: () => ({ live: waiting.length, most, started }),
  });
}
