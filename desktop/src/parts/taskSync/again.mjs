/**
 * Asks once more, a minute later, while there is no network. **It only reads.** What waits to be sent waits for a person,
 * also when the network is back (REQ-DESK-199).
 */
const LATER_MS = 60_000;
const timer = (act) => { const one = setTimeout(act, LATER_MS); one.unref(); return () => clearTimeout(one); };

/** `after(act)` calls `act` once, later, and answers how to call it off: the tests bring their own. */
export function createAgain({ after = timer } = {}) {
  let off = null;
  function stop() { off?.(); off = null; }
  return Object.freeze({
    stop,
    /** Whether it will ask again: the page says so only then. */
    isWaiting: () => off !== null,
    /** `read` once, later, and one at a time. Never when `left` was raised: the project is no longer open. */
    later(read, left) {
      stop();
      if (left.aborted) return;
      const cancel = after(() => { left.removeEventListener('abort', stop); off = null; read(); });
      left.addEventListener('abort', stop, { once: true });
      off = () => { cancel(); left.removeEventListener('abort', stop); };
    },
  });
}
