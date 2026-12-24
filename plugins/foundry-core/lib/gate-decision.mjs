/**
 * What the completion gate says about each claimed kind, from the runs after the last code edit
 * (ROADMAP M94, rule of 2026-12-24):
 *
 *   verified  a check of the kind passed, it backs every edit, and nothing beside it speaks against it
 *   failing   a failure stands
 *   unread    a check of the kind started, and what it says of this work is in doubt
 *   absent    no check of the kind started, or what ran proves nothing (skipped, interrupted, …)
 *
 * `absent` blocks whatever the wording is. `failing` blocks a kind the wording claims; when only the
 * edit claims it, the stop goes through and the person is told which run fails. `unread` never blocks and
 * never verifies: the person is told what could not be read. The rule asks what happened, not how
 * the message is worded, because four rounds of longer word lists did not converge.
 *
 * A project can hold several checkouts (a linked worktree, a clone). Each one with an edit is
 * judged on the runs made in it, and the claim is as good as the worst of them.
 *
 * Pure functions. Node standard library only.
 */
import { passed, standingFailure, uncleared, isNarrow } from './run-verdict.mjs';

/** Reasons that say "it ran, and its result is out of sight". Every other reason says that it proves nothing. */
const OUT_OF_SIGHT = new Set(['list', 'construct', 'unplaced']);
/** From the worst answer to the best. */
const ORDER = ['absent', 'failing', 'unread', 'verified'];

/** A run that certainly started and whose result cannot be attributed. */
export const unread = (r) => r.masked && r.started === true && OUT_OF_SIGHT.has(r.maskedBy);
/** A run whose end nobody saw. */
const unfinished = (r) => r.masked && (r.maskedBy === 'background' || r.maskedBy === 'interrupted');

/** Does a run in its directory check this file? The top of the checkout covers all of it; a directory below covers itself. */
const covers = (run, edit) => !run.dir || run.dir === run.checkout || typeof edit.rel !== 'string' || edit.rel.startsWith(`${run.dir}/`);

/** Why a pass is not enough, or null. */
function doubtOf({ kind, explicit }, mine, runs, edits) {
  const passes = mine.filter(passed);
  const last = passes.at(-1);
  // A run nobody could read, or whose end nobody saw, may have failed: only a later pass of the same suite settles it.
  const open = uncleared(mine, (r) => r.masked && (unread(r) || unfinished(r)));
  if (open) return { verdict: open.showsFailure ? 'failing' : 'unread', run: open, doubt: `\`${last.command}\` passed, and \`${open.command}\` ${open.showsFailure ? 'ended with an error or printed a failure' : unfinished(open) ? 'was not seen to end' : 'ran on a line that hides how it ended'}` };
  const bare = edits.find((e) => !e.soft && !passes.some((r) => covers(r, e)));
  if (bare) return { verdict: 'unread', run: last, doubt: `\`${last.command}\` passed in ${last.dir}, and ${bare.rel} is outside it` };
  if (kind === 'test' && explicit && passes.every((r) => isNarrow(r.command))) return { verdict: 'unread', run: last, doubt: `only \`${last.command}\` was run, which is a part of the tests` };
  const other = kind === 'done' ? standingFailure(runs, ['build', 'lint', 'typecheck']) : null;
  if (other) return { verdict: 'unread', run: other, doubt: `\`${other.command}\` ${Number.isInteger(other.exitCode) ? `exited ${other.exitCode}` : 'failed'}, and no later run of it passed` };
  return null;
}

/**
 * @param {string[]} requires  the kinds of command that back the claim
 * @param {Array} runs  the verification runs of the turn, with `startedAfterLastEdit`
 * @param {{kind?: string, explicit?: boolean, edits?: Array}} claim  `edits`: the code edits the runs must back
 * @returns {{verdict: 'verified'|'failing'|'unread'|'absent', run: object|null, doubt?: string}} run: the one that
 *   decided; doubt: why a pass was not enough, where the run does not say it itself
 */
export function verdictOf(requires, runs, { kind = '', explicit = false, edits = [] } = {}) {
  const mine = runs.filter((r) => requires.includes(r.kind) && r.startedAfterLastEdit);
  const standing = standingFailure(runs, requires);
  if (standing) return { verdict: 'failing', run: standing };
  const pass = mine.findLast(passed);
  if (pass) return doubtOf({ kind, explicit }, mine, runs, edits) ?? { verdict: 'verified', run: pass };
  const seen = mine.findLast(unread);
  if (seen) return { verdict: seen.showsFailure ? 'failing' : 'unread', run: seen };
  return { verdict: 'absent', run: mine.at(-1) ?? null };
}

const nameOf = (checkout) => (checkout ? `\`${checkout}\`` : 'the project itself');

/** The verdict of one kind over every checkout with an edit; without any, over all runs. */
function overCheckouts(kind, claim, requires, runs, edits) {
  const explicit = claim.explicit.includes(kind);
  const tops = [...new Set(edits.filter((e) => !e.soft && typeof e.checkout === 'string').map((e) => e.checkout))];
  if (!tops.length) return verdictOf(requires, runs, { kind, explicit });
  const all = tops.map((top) => {
    const own = edits.filter((e) => e.checkout === top);
    const v = verdictOf(requires, runs.filter((r) => r.checkout === top || typeof r.checkout !== 'string'), { kind, explicit, edits: own });
    // Say where it ran: "no test command ran" would be false.
    const away = v.verdict === 'absent' && !v.run ? runs.findLast((r) => requires.includes(r.kind) && typeof r.checkout === 'string' && r.checkout !== top) : null;
    return away ? { ...v, doubt: `\`${away.command}\` ran in another checkout (${nameOf(away.checkout)}), and ${own.find((e) => !e.soft).rel ?? 'a file'} was edited in ${nameOf(top)}` } : v;
  });
  return all.sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict))[0];
}

/**
 * Which claimed kinds block, and which end the turn as not verified.
 * @param {{kinds: string[], explicit: string[]}} claim  `explicit`: the kinds the wording names
 * @param {Array} edits  the edits of code of the turn: `{checkout, rel, soft}`
 * @returns {{verdicts: object, blocking: string[], open: string[]}}
 */
export function decideClaim(claim, requiresOf, runs, edits = []) {
  const verdicts = Object.fromEntries(claim.kinds.map((k) => [k, overCheckouts(k, claim, requiresOf[k], runs, edits)]));
  const blocks = (k) => verdicts[k].verdict === 'absent' || (verdicts[k].verdict === 'failing' && claim.explicit.includes(k));
  const unproved = claim.kinds.filter((k) => verdicts[k].verdict !== 'verified');
  return { verdicts, blocking: unproved.filter(blocks), open: unproved.filter((k) => !blocks(k)) };
}
