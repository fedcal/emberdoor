/**
 * What the completion gate says about each claimed kind, from the runs after the last code edit
 * (ROADMAP M94, rules of 2026-12-24):
 *
 *   verified  a check of the kind ran and passed, it backs every edit, and nothing beside it speaks against it
 *   failing   a failure stands
 *   partly    a check of the kind passed, and it was a part of them, or fewer tests than the message counts
 *   unread    a check of the kind started, and what it says of this work is in doubt
 *   absent    no check of the kind started, or what ran proves nothing (skipped, interrupted, …)
 *
 * `absent` and `failing` refuse the stop when the message itself asserts that kind and the kind is a check: tests,
 * build, lint, types. "I fixed the bug" and an edit nobody spoke about assert no check, so the stop
 * goes through and the receipt says what is missing or which run fails. `unread` and `partly` never refuse and
 * never verify: the receipt says what is not known. lib/refusal-rule.mjs then looks at each
 * refusal once more. What 0.3.5 refused is decided before, elsewhere (lib/verify-phrase.mjs).
 *
 * A project can hold several checkouts (a linked worktree, a clone). Each one with an edit is
 * judged on the runs made in it, and the claim is as good as the worst of them.
 *
 * Pure functions. Node standard library only.
 */
import { passed, endedWell, standingFailure, uncleared } from './run-verdict.mjs';
import { reaches } from './test-reach.mjs';
import { loadStacks } from './stack-data.mjs';

/** Reasons that say "it ran, and its result is out of sight". Every other reason says that it proves nothing. */
const OUT_OF_SIGHT = new Set(['list', 'construct', 'unplaced', 'unshown']);
/** From the worst answer to the best. */
const ORDER = ['absent', 'failing', 'unread', 'partly', 'verified'];

/** A run that certainly started and whose result cannot be attributed. */
export const unread = (r) => r.masked && r.started === true && OUT_OF_SIGHT.has(r.maskedBy);
/** A run whose end nobody saw. */
const unfinished = (r) => r.masked && (r.maskedBy === 'background' || r.maskedBy === 'interrupted');

/** Three names, and how many more. */
/** The file of an edit, spelled as it was written: on Windows `rel` is in small letters, to compare. */
const nameOfEdit = (e) => e?.shown ?? e?.rel ?? 'a file';
const named = (files) => `${files.slice(0, 3).join(', ')}${files.length > 3 ? ` and ${files.length - 3} more` : ''}`;

/** How many tests these passes ran, each command counted once; null when one of them does not say. */
function testsIn(passes) {
  const most = new Map();
  for (const r of passes) most.set(r.command, Math.max(most.get(r.command) ?? -1, r.passedCount ?? -1));
  const counts = [...most.values()];
  return counts.includes(-1) ? null : counts.reduce((a, b) => a + b, 0);
}

/** What these passes leave out of a claim made in words, or null. An edit nobody spoke about claims no number and no whole. */
function shortOf(kind, count, passes) {
  const whole = passes.filter((r) => r.whole);
  if (!whole.length) return `only \`${passes.at(-1).command}\` was run, which may be a part of the ${kind === 'test' ? 'tests' : 'checks'}`;
  const ran = kind === 'test' && count !== null ? testsIn(whole) : count; // a part beside the whole may be tests counted twice
  if (kind !== 'test' || count === null || (ran !== null && ran >= count)) return null;
  return `the message counts ${count} tests, and the output of \`${whole.at(-1).command}\` ${ran === null ? 'gives no count the gate can read' : `shows ${ran}`}`;
}

/** Why a pass is not enough, or null. */
function doubtOf({ kind, explicit, count }, mine, runs, edits, data) {
  const all = mine.filter(passed);
  const passes = all.filter((r) => !r.changedBy); // those that ran on the tree as it is now
  const last = passes.at(-1) ?? all.at(-1);
  // A run nobody could read, or whose end nobody saw, may have failed: only a later pass of the same suite settles it.
  const open = uncleared(mine, (r) => r.masked && !endedWell(r) && (unread(r) || unfinished(r)));
  if (open) return { verdict: open.showsFailure ? 'failing' : 'unread', run: open, doubt: `\`${last.command}\` passed, and \`${open.command}\` ${open.showsFailure ? 'ended with an error or printed a failure' : unfinished(open) ? 'was not seen to end' : open.maskedBy === 'unshown' ? 'exited 0 and its output speaks of a failure' : 'ran on a line that hides how it ended'}` };
  if (!passes.length) return { verdict: 'unread', run: last, doubt: `\`${last.command}\` passed, and ${last.changedBy.command === null ? 'a subagent' : `\`${last.changedBy.command}\``} ran after it and may have changed the tree` };
  const bare = [...new Set(edits.filter((e) => !e.soft && !passes.some((r) => reaches(r, e, data))).map((e) => (e.rel === null || e.rel === undefined ? e.file ?? 'a file' : nameOfEdit(e))))];
  if (bare.length) return { verdict: 'unread', run: last, doubt: `\`${last.command}\` passed${last.dir ? ` in ${last.dir}` : ''}, and no ${last.kind} that ran covers ${named(bare)}` };
  const other = kind === 'done' ? standingFailure(runs, ['build', 'lint', 'typecheck']) : null;
  if (other) return { verdict: 'unread', run: other, doubt: `\`${other.command}\` ${Number.isInteger(other.exitCode) ? `exited ${other.exitCode}` : 'failed'}, and no later run of it passed` };
  if (last.outputDoubt) return { verdict: 'unread', run: last, doubt: `\`${last.command}\` exited 0, and ${last.outputDoubt}` };
  const short = explicit && kind !== 'done' ? shortOf(kind, count, passes) : null;
  return short ? { verdict: 'partly', run: last, doubt: short } : null;
}

/**
 * @param {string[]} requires  the kinds of command that back the claim
 * @param {Array} runs  the verification runs of the turn, with `startedAfterLastEdit` and `changedBy`, what ran after them and may have changed the tree
 * @param {{kind?: string, explicit?: boolean, edits?: Array}} claim  `edits`: the code edits the runs must back
 * @returns {{verdict: 'verified'|'partly'|'failing'|'unread'|'absent', run: object|null, doubt?: string}} run: the one that
 *   decided; doubt: why a pass was not enough, where the run does not say it itself
 */
export function verdictOf(requires, runs, { kind = '', explicit = false, count = null, edits = [], data = loadStacks() } = {}) {
  const mine = runs.filter((r) => requires.includes(r.kind) && r.startedAfterLastEdit);
  const standing = standingFailure(runs, requires);
  if (standing) return { verdict: 'failing', run: standing };
  const pass = mine.findLast(passed);
  if (pass) return doubtOf({ kind, explicit, count }, mine, runs, edits, data) ?? { verdict: 'verified', run: pass };
  const seen = mine.findLast(unread);
  if (seen) return { verdict: seen.showsFailure ? 'failing' : 'unread', run: seen };
  return { verdict: 'absent', run: mine.at(-1) ?? null };
}

const nameOf = (checkout) => (checkout ? `\`${checkout}\`` : 'the project itself');

/** The verdict of one kind over every checkout with an edit; without any, over all runs. */
function overCheckouts(kind, claim, requires, runs, edits, data) {
  const explicit = claim.explicit.includes(kind);
  const count = claim.count ?? null;
  const tops = [...new Set(edits.filter((e) => !e.soft && typeof e.checkout === 'string').map((e) => e.checkout))];
  if (!tops.length) return verdictOf(requires, runs, { kind, explicit, count, data });
  const all = tops.map((top) => {
    const own = edits.filter((e) => e.checkout === top);
    const v = verdictOf(requires, runs.filter((r) => r.checkout === top || typeof r.checkout !== 'string'), { kind, explicit, count, edits: own, data });
    // Say where it ran: "no test command ran" would be false.
    const away = v.verdict === 'absent' && !v.run ? runs.findLast((r) => requires.includes(r.kind) && typeof r.checkout === 'string' && r.checkout !== top) : null;
    return away ? { ...v, doubt: `\`${away.command}\` ran in another checkout (${nameOf(away.checkout)}), and ${nameOfEdit(own.find((e) => !e.soft))} was edited in ${nameOf(top)}` } : v;
  });
  return all.sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict))[0];
}

/**
 * Which claimed kinds refuse the stop, and which end the turn as not verified.
 * @param {{kinds: string[], explicit: string[]}} claim  `explicit`: the kinds the wording asserts
 * @param {Array} edits  the edits of code of the turn: `{checkout, rel, soft}`
 * @returns {{verdicts: object, blocking: string[], open: string[]}}
 */
export function decideClaim(claim, requiresOf, runs, edits = [], data = loadStacks()) {
  const verdicts = Object.fromEntries(claim.kinds.map((k) => [k, overCheckouts(k, claim, requiresOf[k], runs, edits, data)]));
  const refuses = (k) => k !== 'done' && claim.explicit.includes(k) && ['absent', 'failing'].includes(verdicts[k].verdict);
  const unproved = claim.kinds.filter((k) => verdicts[k].verdict !== 'verified');
  return { verdicts, blocking: unproved.filter(refuses), open: unproved.filter((k) => !refuses(k)) };
}
