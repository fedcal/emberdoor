/**
 * Which recorded steps count. Pure functions. Node standard library only.
 *
 * Nothing is ever taken out of the record. When a fact arrives late and a person asks for it, a step with
 * the cause `reconciled` names an earlier step (`step/<seq>`) and starts again from there: the steps in
 * between stay where they are and no longer count.
 *
 * A step of the cause `assignee` leaves a task in its state and says that somebody else has it now. It is computed
 * from the tracker's history like every other one, and it begins no state.
 *
 * Any other step from a state to the same state is an old form, which nothing writes any more: it said that a
 * result held the release there. Such a record is still read. The release entered no state with that step,
 * and its results are among the ones that have to be there still (lib/results.mjs).
 *
 * One `reconciled` step is written by the engine by itself: when the platform shows late that the checks of a task were not as
 * a step said, it takes the task back to `in_verification` or `in_development`. It names no account, and needs none: it gives nothing.
 *
 *   isAutomatic(step)  -> boolean
 *   isHeld(step)       -> boolean
 *   isReassigned(step) -> boolean
 *   entries(steps)     -> the steps with which a state began
 *   isReconciled(step) -> boolean
 *   keptBy(step)       -> the number of the step it starts again from, or null
 *   counting(steps)    -> the steps that count, in order, without the reconciled ones themselves
 *   reworkSince(steps) -> the time of the last return from a release to development, or null
 *   reconciledIn(steps) ->[{ step, keeps, late: [ref], account }]   what `status` shows
 */
export const RECONCILED = 'reconciled';
const STEP = /^step\/([1-9]\d{0,5})$/;

export const isReconciled = (step) => step.cause.kind === RECONCILED;
export const REASSIGNED = 'assignee';
const stays = (step) => !isReconciled(step) && step.from === step.to;
export const isReassigned = (step) => stays(step) && step.cause.kind === REASSIGNED && step.subject?.kind === 'task';
export const isHeld = (step) => stays(step) && !isReassigned(step);
export const entries = (steps) => steps.filter((s) => !stays(s));
const markOf = (step) => step.evidence.find((e) => e.kind === RECONCILED) ?? null;

export function keptBy(step) {
  const m = STEP.exec(markOf(step)?.ref ?? '');
  return m ? Number(m[1]) : null;
}

export const AUTOMATIC = 'observed';
export const isAutomatic = (step) => isReconciled(step) && markOf(step)?.status === AUTOMATIC && !markOf(step).account && ['in_development', 'in_verification'].includes(step.to);

export const counting = (steps) => steps.reduce((kept, s) => (isReconciled(s) ? kept.filter((k) => k.seq <= keptBy(s)) : [...kept, s]), []);

/** When a rejected release last sent a task back: a change merged before that does not count any more. */
export const reworkSince = (steps) => steps.findLast((s) => s.from === 'in_release' && s.to === 'in_development')?.at ?? null;

export const reconciledIn =(steps) => steps.filter(isReconciled).map((s) => ({
  step: s.seq, keeps: keptBy(s), late: [...new Set(s.evidence.filter((e) => e.kind !== RECONCILED).map((e) => e.ref))], account: markOf(s)?.account ?? null,
}));
