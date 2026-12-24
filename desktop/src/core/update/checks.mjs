/** Checks, one at a time. What one that began on another channel says is of no use, so it is then made again. */
import { runCheck } from './check.mjs';
import { UpdateProblem } from './problem.mjs';

const reasonOf = (error) => (error instanceof UpdateProblem ? error.reason : 'unexpected');

/** `set` publishes each step, `ready` holds the verified package, and `version()` is the one the page speaks of. */
export function createChecks(ports, prefs, { set, ready, version }) {
  let running = null;
  let turn = 0;

  async function attempt(manual) {
    await prefs.load();
    const reason = ports.off();
    if (reason) { set({ phase: 'off', reason }); return; }
    if (!manual && !prefs.get().enabled) return;
    const began = turn;
    const tell = (next) => { if (began === turn) set(next); };
    ready.hold(null);
    const found = await runCheck(ports, prefs, { manual, set: tell }).catch((error) => {
      if (!(error instanceof UpdateProblem)) ports.log(error);
      tell({ phase: 'failed', reason: reasonOf(error), version: version() });
      return null;
    });
    if (began === turn) ready.hold(found);
    else await attempt(manual);
  }

  return Object.freeze({
    check({ manual = false } = {}) {
      running ??= attempt(manual).finally(() => { running = null; });
      return running;
    },
    /** Another channel was chosen: nothing that was found counts any more. */
    forget() { turn += 1; ready.hold(null); set({}); },
  });
}
