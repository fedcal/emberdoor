/**
 * One amount of work for the whole judgement of a command. A hook that runs past its time limit gives no
 * answer, so a gate must stop itself well before: it answers that the command is too large to judge.
 *
 * Every loop that grows with the command calls step() with what it is about to do, about one step for each
 * character or word it reads. A gate starts the count with startBudget(); without it step() does nothing, so the
 * readers can be used where there is no limit to keep. The clock is asked only after CLOCK_EVERY steps: a short
 * command is never refused because the machine is slow. Node standard library only.
 */

/** Far above what an ordinary command takes: test/judge-budget.test.mjs holds the measure. */
export const MAX_STEPS = 60_000_000;
/** From the start of the process, which is what the hook's own limit counts from: 15 s in hooks/hooks.json. */
export const MAX_MS = 7000;
const CLOCK_EVERY = 100_000;

let budget = null;

/**
 * @param {(past: 'steps'|'time') => void} refuse gives the answer of the gate and ends the process
 * @param {{ maxSteps?: number, maxMs?: number, now?: () => number }} [limits]
 */
export function startBudget(refuse, { maxSteps = MAX_STEPS, maxMs = MAX_MS, now = () => performance.now() } = {}) {
  budget = { refuse, maxSteps, maxMs, now, used: 0, clockAt: CLOCK_EVERY };
}
export function stopBudget() {
  const used = budget?.used ?? 0;
  budget = null;
  return used;
}

/** `past`: the caller has met a limit of its own. */
export function refuseTooLarge(past = 'steps') {
  const { refuse } = budget ?? {};
  budget = null; // the answer itself is not counted
  refuse?.(past);
  throw new Error('the command is too large to judge');
}

/** Ask before doing `count` steps. */
export function step(count = 1) {
  if (!budget) return;
  budget.used += count;
  if (budget.used > budget.maxSteps) refuseTooLarge('steps');
  if (budget.used < budget.clockAt) return;
  budget.clockAt = budget.used + CLOCK_EVERY;
  if (budget.now() > budget.maxMs) refuseTooLarge('time');
}
