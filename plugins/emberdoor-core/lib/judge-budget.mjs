/**
 * One amount of work for the whole judgement of a command. A hook that runs past its time limit gives no
 * answer, so a gate must stop itself well before: it answers that the command is too large to judge.
 *
 * Every loop that grows with the command calls step() with what it is about to do, about one step for each
 * character or word it reads. A gate starts the count with startBudget(); without it step() does nothing, so the
 * readers can be used where there is no limit to keep. The clock is asked after CLOCK_EVERY steps and at each question
 * to the disk, whose length no step says: a short command that asks the disk nothing is never refused because the
 * machine is slow, and one that does ask is, after DISK_MS. Node standard library only.
 */

/**
 * Twice what the heaviest of 47,900 recorded commands takes: 5.7 million, and 99.9% take less than 2.1 million
 * (measured 2026-12-25). test/judge-budget.test.mjs holds that ordinary long commands take less than half.
 *
 * This is the limit that ends a judgement, on a slow machine too: of the long commands tried, the slowest took 0.4 s
 * on the machine they were measured on, and 2.1 s with that machine so busy that a plain loop took four times as long.
 * The clock below is for a machine that stands still.
 */
export const MAX_STEPS = 12_000_000;
/** From the start of the process, which is what the hook's own limit counts from: 15 s in hooks/hooks.json. */
export const MAX_MS = 5000;
/** The same, at a question to the disk: later, so that ordinary work on a slow disk is still answered. */
export const DISK_MS = 10_000;
const CLOCK_EVERY = 100_000;

let budget = null;
let spent = 0; // by the last judgement, kept after its end

/**
 * @param {(past: 'steps'|'time') => void} refuse gives the answer of the gate and ends the process
 * @param {{ maxSteps?: number, maxMs?: number, diskMs?: number, now?: () => number }} [limits]
 */
export function startBudget(refuse, { maxSteps = MAX_STEPS, maxMs = MAX_MS, diskMs = DISK_MS, now = () => performance.now() } = {}) {
  budget = { refuse, maxSteps, maxMs, diskMs, now, used: 0, clockAt: CLOCK_EVERY };
  spent = 0;
}
export function stopBudget() {
  const used = budget?.used ?? 0;
  budget = null;
  return used;
}
/** The steps of the judgement that goes on, or of the last one. */
export const stepsUsed = () => spent;

/** A question to the disk takes as long as reading this many characters, and longer where a scanner watches the files. */
const DISK_STEPS = 200;
export function stepDisk(count = 1) {
  step(count * DISK_STEPS);
  if (budget && budget.now() > budget.diskMs) refuseTooLarge('time');
}

/** The milliseconds left to a judgement, for what is not counted in steps: a program the gate starts. */
export const timeLeft = () => (budget ? budget.maxMs - budget.now() : MAX_MS - performance.now());
/** The limit of one git command of a gate, in whole milliseconds: Node refuses a fraction, and a clock gives one. */
export const gitLimit = () => Math.floor(Math.max(200, Math.min(4000, timeLeft() - 300)));

/** `past`: the caller has met a limit of its own. */
export function refuseTooLarge(past = 'steps') {
  const { refuse } = budget ?? {};
  budget = null; // the answer itself is not counted
  refuse?.(past);
  throw new Error('the command is too large to judge');
}

/**
 * `run()` with as many steps of its own, on the same clock: work that a rule adds does not use up what the others had.
 * Past the steps the answer is `whenPast`; past the time the whole judgement ends as ever.
 */
export function withOwnSteps(run, whenPast) {
  if (!budget) return run();
  const outer = budget;
  const past = new Error('the steps of this part are used up');
  budget = { ...outer, used: 0, clockAt: CLOCK_EVERY, refuse: (what) => { if (what === 'steps') throw past; outer.refuse(what); } };
  try {
    return run();
  } catch (err) {
    if (err !== past) throw err;
    return whenPast;
  } finally {
    budget = outer;
    spent = outer.used;
  }
}

/** Ask before doing `count` steps. */
export function step(count = 1) {
  if (!budget) return;
  budget.used += count;
  spent = budget.used;
  if (budget.used > budget.maxSteps) refuseTooLarge('steps');
  if (budget.used < budget.clockAt) return;
  budget.clockAt = budget.used + CLOCK_EVERY;
  if (budget.now() > budget.maxMs) refuseTooLarge('time');
}
