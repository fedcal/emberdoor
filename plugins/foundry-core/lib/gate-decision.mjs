/**
 * What the completion gate says about each claimed kind, from the runs after the last code edit
 * (ROADMAP M94, rule of 2026-12-24):
 *
 *   verified  a check of the kind passed, and no failure stands
 *   failing   a failure stands
 *   unread    a check of the kind started, shows no failure, and its result cannot be attributed
 *   absent    no check of the kind started, or what ran proves nothing (skipped, interrupted, …)
 *
 * `absent` blocks whatever the wording is. `failing` blocks a kind the wording claims; when only the
 * edit claims it, the stop goes through and the person is told which run fails. `unread` never blocks and
 * never verifies: the person is told what could not be read. The rule asks what happened, not how
 * the message is worded, because four rounds of longer word lists did not converge.
 *
 * Pure functions. Node standard library only.
 */
import { passed, standingFailure } from './run-verdict.mjs';

/** Reasons that say "it ran, and its result is out of sight". Every other reason says that it proves nothing. */
const OUT_OF_SIGHT = new Set(['list', 'construct', 'unplaced']);

/** A run that certainly started and whose result cannot be attributed. */
export const unread = (r) => r.masked && r.started === true && OUT_OF_SIGHT.has(r.maskedBy);

/**
 * @param {string[]} requires  the kinds of command that back the claim
 * @param {Array} runs  the verification runs of the turn, with `startedAfterLastEdit`
 * @returns {{verdict: 'verified'|'failing'|'unread'|'absent', run: object|null}} run: the one that decided
 */
export function verdictOf(requires, runs) {
  const mine = runs.filter((r) => requires.includes(r.kind) && r.startedAfterLastEdit);
  const standing = standingFailure(runs, requires);
  if (standing) return { verdict: 'failing', run: standing };
  const pass = mine.findLast(passed);
  if (pass) return { verdict: 'verified', run: pass };
  const seen = mine.findLast(unread);
  if (seen) return { verdict: seen.showsFailure ? 'failing' : 'unread', run: seen };
  return { verdict: 'absent', run: mine.at(-1) ?? null };
}

/**
 * Which claimed kinds block, and which end the turn as not verified.
 * @param {{kinds: string[], explicit: string[]}} claim  `explicit`: the kinds the wording names
 * @returns {{verdicts: object, blocking: string[], open: string[]}}
 */
export function decideClaim(claim, requiresOf, runs) {
  const verdicts = Object.fromEntries(claim.kinds.map((k) => [k, verdictOf(requiresOf[k], runs)]));
  const blocks = (k) => verdicts[k].verdict === 'absent' || (verdicts[k].verdict === 'failing' && claim.explicit.includes(k));
  const unproved = claim.kinds.filter((k) => verdicts[k].verdict !== 'verified');
  return { verdicts, blocking: unproved.filter(blocks), open: unproved.filter((k) => !blocks(k)) };
}
