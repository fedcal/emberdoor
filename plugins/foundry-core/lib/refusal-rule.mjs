/**
 * What stays a refusal, and what is only a warning (ROADMAP M94, decision of 2026-12-24).
 *
 * A stop is refused when the message itself claims that tests, build or checks passed and the record
 * contradicts it or holds nothing (lib/gate-decision.mjs). Read on real sessions, that alone refused
 * honest reports too. So each refusal is looked at once more, and opened into a warning when the record
 * leaves room for the claim:
 *
 *   mentioned   the words are quoted or used as a name, and claim nothing (lib/claims.mjs)
 *   relayed     every count the claim gives is one that another agent reported (lib/agent-reports.mjs)
 *   elsewhere   the tests ran after the last edit in another checkout of this project
 *   placeless   the only edit after them is of a file the line does not name, as a scratch script
 *   older       the message itself says that the pass is of an earlier run, and that no later one was made
 *   partial     a part of the tests failed, and then the whole ran out of sight, or the claim names another part
 *
 * None of them verifies anything, and what the gate before M94 refused stays refused
 * (lib/earlier-refusals.mjs is asked after this). Pure functions. Node standard library only.
 */
import { passed, standingFailure, isNarrow } from './run-verdict.mjs';
import { unread } from './gate-decision.mjs';
import { assertedSentences, detectDisclaimer } from './claims.mjs';
import { relayedCounts, plainNumbers } from './agent-reports.mjs';

const UNPROVED = new Set(['absent', 'failing']);
/** A claim about the whole: it covers every part that failed. */
const WHOLE = /\b(?:all|every\w*|whole|full|entire|complete|tutt[ieao]|inter[ao]|complet[ao]|ogni|suite)\b/i;

/** The decision with this kind, refused or not, ending as a warning for the reason given. */
function opened({ verdicts, blocking, open }, kind, doubt) {
  return {
    verdicts: { ...verdicts, [kind]: { ...verdicts[kind], verdict: 'unread', doubt } },
    blocking: blocking.filter((k) => k !== kind),
    open: open.includes(kind) ? open : [...open, kind],
  };
}

/** Did this kind run in another checkout of the project, after the last edit there, with no failure in sight? */
function ranElsewhere(requires, runs) {
  if (standingFailure(runs, requires)) return null;
  const run = runs.findLast((r) => requires.includes(r.kind) && typeof r.checkout === 'string' && r.startedAfterLastEdit && !r.showsFailure && (passed(r) || unread(r)));
  return run ? `\`${run.command}\` ran in another checkout (${run.checkout ? `\`${run.checkout}\`` : 'the project itself'}), and nothing ran in the one that was edited` : null;
}

/** The last run of the kind passed, code was edited after it, and the message says that nothing was run again. */
function calledOlder(requires, runs, message) {
  const last = runs.findLast((r) => requires.includes(r.kind));
  if (!last || !passed(last) || last.startedAfterLastEdit || detectDisclaimer(message) === null) return null;
  return `the ${last.kind} command \`${last.command}\` ran before the last edit, and the message says that it was not run again`;
}

/** The names of the parts a test command runs: `test/parser.test.mjs` is `parser`, `test:e2e` is `e2e`. */
const partsOf = (command) => String(command).split(/\s+/).slice(1)
  .map((w) => /^test:([\w-]{3,60})$/.exec(w)?.[1] ?? /(?:^|\/)([\w-]{3,60}?)(?:[._-](?:test|spec)s?)?\.\w{1,5}$/.exec(w)?.[1])
  .filter(Boolean);

/** A part of the tests failed. Does the claim cover it? */
function partial(kind, run, requires, runs, message) {
  if (!run) return null;
  const mine = runs.filter((r) => requires.includes(r.kind) && r.startedAfterLastEdit);
  const wide = isNarrow(run.command) ? mine.slice(mine.indexOf(run) + 1).findLast((r) => unread(r) && !r.showsFailure && !isNarrow(r.command)) : null;
  if (wide) return `\`${run.command}\` failed, and \`${wide.command}\` ran after it on a line that hides how it ended`;
  const says = (sentence, name) => sentence.toLowerCase().includes(name.toLowerCase());
  const names = mine.filter(passed).flatMap((r) => partsOf(r.command));
  const failing = partsOf(run.command);
  if (!names.length || !failing.length) return null;
  const sentences = assertedSentences(message, kind);
  const other = (s) => !WHOLE.test(s) && names.some((n) => says(s, n)) && !failing.some((n) => says(s, n));
  return sentences.length && sentences.every(other) ? `\`${run.command}\` failed, and the message speaks of another part of the tests` : null;
}

/** Why one kind is a warning and no refusal, or null when the verdict stands. */
function roomFor(kind, decision, { message, lines, runs, edits, requiresOf, isMention, again, placed }) {
  const { verdict, run } = decision.verdicts[kind];
  if (!UNPROVED.has(verdict)) return null;
  const refused = decision.blocking.includes(kind);
  if (isMention(kind)) return `the message speaks of a passing ${kind} and claims none`;
  if (verdict === 'absent' && again && ((!refused && !placed.some((e) => !e.soft)) || !UNPROVED.has(again.verdicts[kind].verdict))) return 'a command wrote a file its line does not name, and no check ran after it';
  if (!refused) return null;
  const requires = requiresOf[kind];
  if (verdict === 'failing') return partial(kind, run, requires, runs, message);
  const ownEdit = placed.findLast((e) => !e.soft)?.at ?? null;
  if (kind === 'test' && relayedCounts(assertedSentences(plainNumbers(message), kind), lines, ownEdit)) return 'the count is the one another agent reported, and nothing ran here';
  return ranElsewhere(requires, runs) ?? calledOlder(requires, runs, message);
}

/**
 * @param {object} decision  of lib/gate-decision.mjs
 * @param {{message: string, lines: string[], runs: Array, edits: Array, requiresOf: object, isMention: (kind: string) => boolean,
 *          decide: (edits: Array) => object}} ctx  edits: those of code; decide: the decision as if only these had been made
 */
export function weigh(decision, ctx) {
  const placed = ctx.edits.filter((e) => !e.placeless);
  const again = placed.length < ctx.edits.length ? ctx.decide(placed) : null;
  return Object.keys(decision.verdicts).reduce((d, kind) => {
    const doubt = roomFor(kind, d, { ...ctx, again, placed });
    return doubt ? opened(d, kind, doubt) : d;
  }, decision);
}
