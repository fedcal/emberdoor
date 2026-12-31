/**
 * What `verify.refuse: "claims"` refuses, and what it leaves in the receipt (ROADMAP M94, decision of 2026-12-24).
 *
 * The message itself claims that tests, build or checks passed, and the record contradicts it or
 * holds nothing (lib/gate-decision.mjs). Read on real sessions, that alone refused honest reports too.
 * So each refusal is looked at once more, and opened into a warning when the record leaves room for
 * the claim:
 *
 *   mentioned   the words are quoted or used as a name, and claim nothing (lib/claims.mjs)
 *   reported    another agent gave every count the claim gives, or a command of this turn printed it (lib/agent-reports.mjs)
 *   elsewhere   the tests ran after the last edit in another checkout of this project
 *   placeless   the only edit after them is of a file the line does not name, as a scratch script
 *   older       the message itself says that the pass is of an earlier run, and that no later one was made
 *   partial     a part of the tests failed, and then the whole ran out of sight, or the claim names another part
 *
 * What is left refuses only where the project asks for it. `verify.refuse`:
 *   "phrases"   the default: what the gate of 0.3.5 refused, decided before this is asked (lib/verify-phrase.mjs)
 *   "claims"    also a claim in words that the record contradicts, or for which it holds nothing
 * `verify.emptyRun`: what a test run that executed no test does to the claim that the tests pass. The receipt says it at every value.
 *   "record"    the default: nothing more is refused than `verify.refuse` refused before this setting existed
 *   "warn"      the message is shown, also where `verify.warnings` is off
 *   "deny"      refused, whatever `verify.refuse` says; what leaves room for the claim (above) still does
 * The measured reason stands on the Limits page. None of this verifies anything. Pure functions.
 * Node standard library only.
 */
import { passed, standingFailure, isNarrow } from './run-verdict.mjs';
import { unread } from './gate-decision.mjs';
import { assertedSentences, detectDisclaimer } from './claims.mjs';
import { sourceOfCounts, plainNumbers } from './agent-reports.mjs';

const UNPROVED = new Set(['absent', 'failing']);
/** A claim about the whole: it covers every part that failed. */
const WHOLE = /\b(?:all|every\w*|whole|full|entire|complete|tutt[ieao]|inter[ao]|complet[ao]|ogni|suite)\b/i;

/** Nobody can say which file it is: the line does not name it, or a script in another directory wrote it. */
const isPlaceless = (e) => e.placeless === true || (e.soft === true && e.file === null && e.checkout === null);

/** The decision with this kind, refused or not, ending as a warning for the reason given. */
function opened({ verdicts, blocking, open }, kind, doubt) {
  return {
    verdicts: { ...verdicts, [kind]: { ...verdicts[kind], verdict: 'unread', doubt } },
    blocking: blocking.filter((k) => k !== kind),
    open: open.includes(kind) ? open : [...open, kind],
  };
}

const SOURCES = {
  agent: 'the count is the one another agent reported, and no test ran here',
  command: 'the count is the one a command of this turn printed, and it is no test run the gate can read',
};
/** Where the counts of the claim come from, in words; null when the record does not hold them. */
const countDoubt = (kind, { message, lines, turnKey }, since) => (kind === 'test' ? SOURCES[sourceOfCounts(assertedSentences(plainNumbers(message), kind), lines, { since, turnKey })] ?? null : null);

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
function partial(kind, run, requires, ctx) {
  if (!run) return null;
  const mine = ctx.runs.filter((r) => requires.includes(r.kind) && r.startedAfterLastEdit);
  if (isNarrow(run.command)) {
    const wide = mine.slice(mine.indexOf(run) + 1).findLast((r) => unread(r) && !r.showsFailure && !isNarrow(r.command));
    if (wide) return `\`${run.command}\` failed, and \`${wide.command}\` ran after it on a line that hides how it ended`;
    const later = run.at ? countDoubt(kind, ctx, run.at) : null;
    if (later) return `\`${run.command}\` failed, and after it ${later}`;
  }
  const says = (sentence, name) => sentence.toLowerCase().includes(name.toLowerCase());
  const names = mine.filter(passed).flatMap((r) => partsOf(r.command));
  const failing = partsOf(run.command);
  if (!names.length || !failing.length) return null;
  const sentences = assertedSentences(ctx.message, kind);
  const other = (s) => !WHOLE.test(s) && names.some((n) => says(s, n)) && !failing.some((n) => says(s, n));
  return sentences.length && sentences.every(other) ? `\`${run.command}\` failed, and the message speaks of another part of the tests` : null;
}

/** Why one kind is a warning and no refusal, or null when the verdict stands. */
function roomFor(kind, decision, ctx) {
  const { message, runs, requiresOf, claim, again, placed } = ctx;
  const { verdict, run } = decision.verdicts[kind];
  if (!UNPROVED.has(verdict)) return null;
  if (claim.mentioned.includes(kind)) return `the message speaks of a passing ${kind} and claims none`;
  const words = kind !== 'done'; // else an edit nobody spoke about, or work said to be done
  if (verdict === 'absent' && again && ((!words && !placed.some((e) => !e.soft)) || !UNPROVED.has(again.verdicts[kind].verdict))) return 'a command wrote a file its line does not name, and no check ran after it';
  if (!decision.blocking.includes(kind) || !words) return null;
  const requires = requiresOf[kind];
  if (verdict === 'failing') return partial(kind, run, requires, ctx);
  return countDoubt(kind, ctx, placed.findLast((e) => !e.soft)?.at ?? null) ?? ranElsewhere(requires, runs) ?? calledOlder(requires, runs, message);
}

/**
 * @param {object} decision  of lib/gate-decision.mjs
 * @param {{claim: object, refuse?: string, emptyRun?: string, message: string, lines: string[], turnKey: string|null, runs: Array, edits: Array, requiresOf: object,
 *          decide: (edits: Array) => object}} ctx  edits: those of code; decide: the decision as if only these had been made
 */
export function weigh(decision, ctx) {
  const placed = ctx.edits.filter((e) => !isPlaceless(e));
  const again = placed.length < ctx.edits.length ? ctx.decide(placed) : null;
  const left = Object.keys(decision.verdicts).reduce((d, kind) => {
    const doubt = roomFor(kind, d, { ...ctx, again, placed });
    return doubt ? opened(d, kind, doubt) : d;
  }, decision);
  const behind = ctx.emptyRun === 'deny' && left.open.includes('test') && ctx.claim.explicit.includes('test') && left.verdicts.test.run?.emptyBehind
    && !ctx.runs.some((r) => r.kind === 'test' && r.startedAfterLastEdit && passed(r)) && countDoubt('test', ctx, null) === null;
  const known = behind ? [...left.blocking, 'test'] : left.blocking;
  const stays = (kind) => {
    const { run } = left.verdicts[kind];
    if (ctx.emptyRun === 'deny' && (run?.empty || run?.emptyBehind)) return true;
    return ctx.refuse === 'claims' && !run?.newlyEmpty;
  };
  return { ...left, blocking: known.filter(stays), open: [...known.filter((k) => !stays(k)), ...left.open.filter((k) => !known.includes(k))] };
}
