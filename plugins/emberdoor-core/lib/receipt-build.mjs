/**
 * Rebuild the verification receipt of the turn that is ending, and decide whether its
 * completion claim may stand (ROADMAP M94). Called by hooks/stop-verify.mjs on Stop and
 * SubagentStop, and by evals/verify-gate/ on recorded sessions.
 *
 * The agent asserts nothing here. What it claims is read from its final message; what it ran is
 * read from the transcript (lib/transcript.mjs); what "verified" means comes from the project's
 * stack (lib/stacks.mjs) and `verify.claims`. A claim is verified when, for every kind it claims, a
 * command of a required kind exited 0 after the last edit of the turn, in a form whose exit status
 * is its own, and its output does not contradict the pass; or its runner's complete summary says so.
 * It means that and no more: a check of the claimed kind ran and passed. Where it was a part of the tests, or
 * fewer than the message counts, the word is `partly`. Anything else ends the turn as `not-verified`, and the
 * receipt says what is missing or which run fails. The stop is refused only where `verify.refuse` asks for it,
 * when the message itself claims that tests, build or checks passed and the record contradicts it or holds
 * nothing (lib/gate-decision.mjs, lib/refusal-rule.mjs); what 0.3.5 refused never comes here (lib/verify-phrase.mjs).
 * A step of the CI whose kind nothing names (`check`) is recorded and never verifies: what it proves is not
 * known. An edit of documentation after a passing run does not make the run stale.
 *
 * What triggers the check. Wording in a list refines the claim kind (lib/claims.mjs), but a list
 * is the hole this gate closes, so it is not the trigger alone: a turn that edited a file that is
 * not documentation is treated as a completion claim whatever its final message says
 * (`verify.unrecognised: "claim"`, the default; `"silent"` restores the list-only trigger).
 *
 * git supplies the tree state for the record and never the verdict: when git cannot answer, the
 * receipt says so under `limitations`.
 */
import { isTestFile } from './test-order.mjs';
import { FILTERS, namedByProject, runGit } from './safe-git.mjs';
import { readTail, turnEvents, TAIL_BYTES, TAIL_BYTES_WIDE } from './transcript.mjs';
import { loadStacks, verifyProfile, isNonCode, KINDS } from './stacks.mjs';
import { MAX_BLOCKS } from './receipt.mjs';
import { detectDisclaimer, detectOfferedAnswer, detectReportedFailure, detectClaim, assertedSentences, DEFAULT_CLAIM_REQUIRES } from './claims.mjs';
import { passed, endedWell, standingFailure, isWhole } from './run-verdict.mjs';
import { decideClaim, unread } from './gate-decision.mjs';
import { weigh } from './refusal-rule.mjs';
import { countsIn, plainNumbers } from './agent-reports.mjs';
import { withoutSecrets } from './shown-command.mjs';
import { testOrder, failFirst, tddDecision, looksLikeBugFix, defectRecords } from './test-order.mjs';

export const GATE = 'verify-before-claiming';
export const PRODUCED_BY = 'emberdoor-core/lib/receipt-build.mjs';
const MAX_CHANGED = 200;

const posix = (f) => String(f ?? '').replace(/\\/g, '/');
const isDoc = (file, data) => isNonCode(file, data);

/** What `git status` says; only the commit where the project's settings name a program that status would start. */
function statusLines(root, limitations) {
  if (namedByProject(root, FILTERS)) {
    const commit = runGit(root, ['rev-parse', '--verify', 'HEAD']).trim();
    limitations.push('The changed files are not listed: the git settings of this project name a filter program, which is not started.');
    return [`# branch.oid ${commit}`, '# branch.upstream ?'];
  }
  return runGit(root, ['status', '--porcelain=v2', '--branch', '--untracked-files=all', '--ignore-submodules=dirty']).split('\n');
}

/** Commit, base commit and changed files, or nulls with the reason git could not say. */
export function gitState(root) {
  const out = { commit: null, baseCommit: null, changedFiles: [], limitations: [] };
  let lines;
  try { lines = statusLines(root, out.limitations); } catch (err) {
    out.limitations.push(`git could not be read (${err.code ?? `exit ${err.status}`}); the commit and the changed files are unknown.`);
    return out;
  }
  let upstream = false;
  for (const line of lines) {
    if (line.startsWith('# branch.oid ')) { const oid = line.slice(13).trim(); if (/^[0-9a-f]{7,64}$/.test(oid)) out.commit = oid; continue; }
    if (line.startsWith('# branch.upstream ')) { upstream = true; continue; }
    const fields = { 1: 8, 2: 9, u: 10 }[line[0]];
    let file = null;
    if (line.startsWith('? ')) file = line.slice(2);
    else if (fields) file = line.split(' ').slice(fields).join(' ').split('\t')[0];
    if (file) out.changedFiles.push(posix(file).slice(0, 1000));
  }
  if (out.changedFiles.length > MAX_CHANGED) {
    out.limitations.push(`git reports ${out.changedFiles.length} changed files; the first ${MAX_CHANGED} are listed.`);
    out.changedFiles = out.changedFiles.slice(0, MAX_CHANGED);
  }
  if (!out.commit) out.limitations.push('git has no commit on this branch yet; the receipt is not tied to a commit.');
  if (upstream && out.commit) {
    let base = '';
    try { base = runGit(root, ['merge-base', 'HEAD', '@{upstream}']).trim(); } catch { /* no upstream: said below */ }
    if (/^[0-9a-f]{7,64}$/.test(base)) out.baseCommit = base;
  }
  if (!out.baseCommit) out.limitations.push('The base commit is unknown: the branch has no upstream to compare with.');
  return out;
}

const MANIFEST = /(?:^|\/)(?:package\.json|pyproject\.toml|setup\.cfg|tox\.ini|pytest\.ini|Makefile|pom\.xml|build\.gradle(?:\.kts)?|Cargo\.toml|go\.mod|[\w.-]*(?:jest|vitest|mocha|karma|playwright)[\w.-]*\.config\.\w+)$/;

const MASKED = {
  list: 'ran in a pipeline or a command list that hides its exit code, and no complete summary of a known test runner shows how it ended (run it on its own, or join what follows with &&; in a pipeline, after `set -o pipefail`)',
  construct: 'ran inside something the gate cannot follow — a substitution, a subshell, a condition, a loop, a here-document fed to a shell, `set -n`, `exec`, a trap or an alias (run it as a command of its own)',
  background: 'went to the background — sent there, or moved there when it outlived its time limit — so its exit code was never recorded (run it in the foreground and wait for it)',
  interrupted: 'was interrupted before it ended',
  nonzero: 'ended with a non-zero status that the runtime did not record as an error',
  failure: 'is recorded by the runtime as a run with failing tests',
  empty: 'has an empty result, which is not evidence of a pass',
  unshown: 'exited 0, and its output shows no test that ran (let the script print the summary of its runner, or run the runner itself)',
  neutral: 'was told not to run its checks or to ignore their failures — a skip, filter-to-nothing, dry-run, list, help, version or ignore-failures option',
  rewired: 'ran with a variable or an option that can put another program in its place (PATH, a shell, a preload) the gate does not know',
  elsewhere: 'ran in another directory, outside this project',
  unplaced: 'ran in a directory the command line does not spell out, so the gate cannot tell whether it checked this project (name the directory)',
};

// eslint-disable-next-line no-control-regex
const oneLine = (v, max) => String(v ?? '').replace(/[\ufffe\uffff]/g, '…').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').slice(0, max);

const boundedOrder = (o) => ({ ...o, detail: typeof o.detail === 'string' ? oneLine(o.detail, 500) : o.detail });

/** On a line that hides its result: it may never have run. */
const MAY_NOT_HAVE_RUN = 'is on a line where the gate cannot tell that it ran — what comes before it decides that (run it as a command of its own)';

/** Why the claim of a kind is not verified, in the words of the run that decides. */
function why(requires, runs, lastEdit) {
  const mine = runs.filter((r) => requires.includes(r.kind));
  const standing = standingFailure(runs, requires);
  if (standing?.printedCode) return `\`${standing.command}\` exited ${standing.printedCode}, as its own line printed`;
  if (standing) return standing.failedOutput ? `the output of \`${standing.command}\` reports failed tests` : `\`${standing.command}\` exited ${standing.exitCode}${mine.some((r) => passed(r) && r.startedAfterLastEdit) ? ', and no later run of it or of the whole suite passed' : ''}`;
  const stale = mine.find((r) => r.exitCode === 0 && !r.masked && !r.startedAfterLastEdit);
  if (stale) return `the ${stale.kind} command \`${stale.command}\` ran before the last edit (${oneLine(lastEdit?.file ?? 'a file', 160)}), so it says nothing about the code as it is now`;
  const last = mine.at(-1);
  if (last && !last.startedAfterLastEdit) return `the ${last.kind} command \`${last.command}\` ran before the last edit (${oneLine(lastEdit?.file ?? 'a file', 160)}), so it says nothing about the code as it is now`;
  const failed = mine.find((r, i) => Number.isInteger(r.exitCode) && r.exitCode !== 0 && !mine.slice(i + 1).some(endedWell));
  if (failed) return `\`${failed.command}\` exited ${failed.exitCode}`;
  // The latest one: after it, nothing says more.
  const masked = mine.findLast((r) => r.masked && r.startedAfterLastEdit) ?? mine.find((r) => r.masked);
  if (masked?.emptyBehind) return `\`${masked.command}\` ran, but ${masked.emptyBehind}`;
  if (masked?.showsFailure) return `\`${masked.command}\` ran on a line that ended with an error or printed a failure, and hides whose it is (run it on its own)`;
  if (masked && ['list', 'construct', 'unplaced'].includes(masked.maskedBy) && !unread(masked)) return `\`${masked.command}\` ${MAY_NOT_HAVE_RUN}`;
  if (masked) return masked.maskedBy === 'contradicted' ? `\`${masked.command}\` exited 0, but ${masked.contradiction}` : `\`${masked.command}\` ${MASKED[masked.maskedBy] ?? MASKED.list}`;
  if (mine.length) return `\`${mine[0].command}\` has no recorded result`;
  const others = runs.filter((r) => r.exitCode === 0 && !r.masked);
  return `no ${requires.join(' or ')} command ran in this turn${others.length ? ` (\`${others[0].command}\` is a ${others[0].kind === 'check' ? 'step of the CI whose kind is not known' : `${others[0].kind} command`})` : ''}`;
}

/** Why nothing here can back a claim of these kinds. A stack may be recognised and still not say how it is tested. */
function nothingKnown(profile, needed) {
  if (profile.status === 'not-detected') return 'the project declares no verification command and none could be derived';
  const kinds = needed.join(' or ');
  if (profile.stacks.length) return `${profile.stacks.join(', ')} is recognised here, and nothing says which ${kinds} command proves the work`;
  return `nothing here is known to be a ${kinds} command — no stack was recognised, and no step of the CI names one`;
}

/** The checkout the receipt is about: that of the check that decided, else of the last edit. `others`: the rest of those edited. */
function whereOf(claim, decision, events, data) {
  const edited = events.filter((e) => e.type === 'edit' && !e.soft && typeof e.checkout === 'string' && !isDoc(e.file, data)).map((e) => e.checkout);
  const checkout = edited.at(-1) ?? decision.verdicts[claim.kinds[0]]?.run?.checkout ?? '';
  return { checkout, others: [...new Set(edited)].filter((c) => c !== checkout) };
}

/**
 * How often the gate already refused this stop in this turn. The runtime writes every refusal into
 * the transcript as hook feedback, which no agent can write; the stored receipt keeps the count
 * too, and counts only for the same turn (its `turnStart`). Only a forced continuation
 * (`stop_hook_active`) carries a count: a first stop starts at zero.
 */
function refusalsSoFar(input, turn, previous, priorBlocks) {
  if (previous === undefined) return priorBlocks;
  if (input.stop_hook_active !== true) return 0;
  const sameTurn = previous && (!turn.turnKey || previous.turnStart === turn.turnKey);
  const stored = sameTurn && Number.isInteger(previous.blocks) ? previous.blocks : 0;
  return Math.max(turn.refusals ?? 0, stored);
}

/** What the turn claims: the kinds its words name, and `done` for the edit of code; null when it claims nothing. */
function claimOf(lexical, fromEdits, message) {
  if (!lexical.explicit) return fromEdits ? { kinds: ['done'], explicit: [], source: 'edits', mentioned: [], count: null } : null;
  return {
    kinds: fromEdits ? [...new Set([...lexical.kinds, 'done'])] : lexical.kinds, explicit: lexical.asserted, source: 'lexicon',
    count: Math.max(0, ...countsIn(assertedSentences(plainNumbers(message), 'test').join('\n'))) || null,
    mentioned: lexical.kinds.filter((k) => !lexical.asserted.includes(k) && !(fromEdits && k === 'done')),
  };
}

/**
 * @param {{input: object, root: string, cfg: object, now?: Date, git?: boolean}} args
 * @returns {{outcome: 'silent'|'could-not-measure'|'degraded'|'verified'|'partly'|'not-verified'|'released'|'blocked', receipt: object|null,
 *            reason: string|null, advice: string|null, tdd: 'allow'|'warn'|'deny'}}
 */
export function evaluate({ input, root, cfg, now = new Date(), git = true, tddLevel = null, priorBlocks = 0, previous = undefined }) {
  const event = input.hook_event_name === 'SubagentStop' ? 'SubagentStop' : input.hook_event_name === 'replay' ? 'replay' : 'Stop';
  let message = String(input.last_assistant_message || '');
  let lexical = detectClaim(message);
  // SubagentStop carries no last_assistant_message when the agent ends on a SubagentHandback call
  // (observed, Claude Code 2.1.339): what it reported is then read from its transcript.
  const fromTranscript = message.trim() === '';
  let outside = 0;
  const quiet = (outcome) => ({ outcome, receipt: null, reason: null, advice: null, tdd: 'allow', outside });
  // With no transcript the gate cannot know whether code was edited: that is could-not-measure,
  // whatever the wording — unless only listed wording is checked and this is none of it.
  const unmeasured = () => quiet(lexical.explicit || cfg.verify?.unrecognised !== 'silent' ? 'could-not-measure' : 'silent');
  // A subagent is judged on its own transcript. Without one the parent's would answer for it —
  // the parent's test run backing the subagent's claim — so that is could-not-measure.
  const transcript = event === 'SubagentStop' ? input.agent_transcript_path : input.transcript_path;
  if (event === 'SubagentStop' && !transcript) return quiet('could-not-measure');

  let data;
  let tail;
  try {
    data = loadStacks();
    tail = readTail(transcript);
  } catch {
    return unmeasured();
  }
  const profile = verifyProfile(root, cfg, data);
  data = profile.data; // with the project's own stacks (verify.stacks) ahead of the shipped ones
  const read = (t) => turnEvents(t.lines, { data, profiles: profile.commands, checks: profile.checks, root, cwd: typeof input.cwd === 'string' ? input.cwd : null });
  const settings = cfg.verify ?? {};
  const requiresOf = { ...DEFAULT_CLAIM_REQUIRES, ...(settings.claims ?? {}) };
  /** The checks the project names itself, whole as they are: declared, of its stack, or a step of its CI. */
  const ownCommands = [...KINDS.flatMap((k) => profile.commands[k]), ...profile.checks.map((c) => [c.raw, ...c.args].join(' '))];
  /** The claim of a turn and what backs it, from its events alone. */
  const judge = ({ events, turnKey }) => {
    // The last edit that can change what a check checks: code, or a branch switch. Documentation
    // written after a passing run leaves the run standing (review finding N3).
    let lastEditAt = -1;
    events.forEach((e, i) => { if (e.type === 'edit' && (e.soft || !isDoc(e.file, data))) lastEditAt = i; });
    const editedCode = events.some((e) => e.type === 'edit' && !e.soft && !isDoc(e.file, data));
    // The edit makes its own claim; wording adds to it and never replaces it ("Lint is clean."
    // after an edit still claims the edit is done).
    const claim = claimOf(lexical, editedCode && settings.unrecognised !== 'silent', message);
    // An edit makes the runs of its own checkout stale; one whose place is not known, all of them.
    const edits = events.map((e, i) => ({ ...e, i })).filter((e) => e.type === 'edit' && (e.soft || !isDoc(e.file, data)));
    const together = (a, b) => typeof a !== 'string' || typeof b !== 'string' || a === b;
    // What may have changed the tree after a run puts its pass in doubt; it is no edit, and no pass is stale for it.
    const changedAfter = (e, i) => events.findLast((x, j) => x.type === 'change' && j > i && together(x.checkout, e.checkout)) ?? null;
    const byProfile = (e) => profile.configured.includes(e.kind) && profile.commands[e.kind].some((c) => e.command === c || e.command.startsWith(`${c} `));
    const runsAfter = (own) => events.map((e, i) => (e.type === 'run' ? { ...e, startedAfterLastEdit: !own.some((x) => x.i > i && together(x.checkout, e.checkout)), changedBy: changedAfter(e, i), declared: byProfile(e), whole: isWhole(e, ownCommands) } : null)).filter(Boolean);
    const runs = runsAfter(edits);
    // `check`: a step of the CI whose kind nothing names. It is recorded, and never backs a claim (review finding N5).
    const decide = (own) => decideClaim(claim, requiresOf, runsAfter(own), own, data);
    const decision = claim ? weigh(decide(edits), { claim, refuse: settings.refuse, emptyRun: settings.emptyRun, message, lines: tail.lines, turnKey, runs, edits, requiresOf, decide }) : { verdicts: {}, blocking: [], open: [] };
    // Stack-neutral: did any command at all end without an error after the last edit?
    // Only a command the gate could not classify, or a CI step of no known kind: one it knows to be a lint run is not a maybe-test.
    const ranClean = events.some((e, i) => i > lastEditAt && (e.type === 'shell' || (e.type === 'run' && e.kind === 'check' && !e.masked)) && e.exitCode === 0);
    const failedAfter = runs.some((r) => r.startedAfterLastEdit && Number.isInteger(r.exitCode) && r.exitCode !== 0);
    return { claim, runs, ranClean, failedAfter, editedCode, lastEdit: lastEditAt >= 0 ? events[lastEditAt] : null, decision, unbacked: [...decision.blocking, ...decision.open] };
  };

  const adopt = (t) => { if (fromTranscript) { message = t.finalText; lexical = detectClaim(message); } };
  let turn = read(tail);
  adopt(turn);
  let judged = judge(turn);
  // A claim is settled by the small window only when that window holds the last edit and what
  // followed it: before the edit, nothing counts. Anything else — a block, a turn that seems to
  // claim nothing, a pass with no edit in sight, which an older failure may outrank — is decided
  // only after the wide window was read. So is a refusal of a whole turn: what another agent
  // reported may stand before it.
  if (tail.truncated && (judged.decision.blocking.length || (!turn.reachedTurnStart && !(judged.claim && judged.lastEdit && !judged.unbacked.length)))) {
    try { tail = readTail(transcript, { maxBytes: TAIL_BYTES_WIDE }); } catch { return unmeasured(); }
    turn = read(tail);
    adopt(turn);
    judged = judge(turn);
  }
  if (!turn.parsed) return unmeasured();
  outside = turn.outside ?? 0;
  const complete = turn.reachedTurnStart || !tail.truncated;
  const { events } = turn;
  const { claim, runs, ranClean, failedAfter, lastEdit } = judged;
  let { decision } = judged;
  const { unbacked } = judged;
  priorBlocks = refusalsSoFar(input, turn, previous, priorBlocks);
  // No claim in a window that does not reach the start of the turn is not "no claim".
  if (!claim) return quiet(!complete && settings.unrecognised !== 'silent' ? 'could-not-measure' : 'silent');
  // "The issue has been fixed upstream": work said to be done, in a whole turn where the gate saw no
  // edit and no check. It may be a report of other work, so it is not refused; nobody checked it either.
  if (complete && claim.source === 'lexicon' && decision.verdicts.done?.verdict === 'absent' && claim.kinds.length === 1 && !events.some((e) => e.type === 'edit' || e.type === 'run')) {
    decision = { verdicts: { done: { ...decision.verdicts.done, verdict: 'unread', doubt: 'the gate saw no edit and no check in this turn' } }, blocking: [], open: ['done'] };
  }
  // Work done in another checkout: what was edited is not of this project, and neither is what ran.
  // A command that was told to run nothing (`make -n test`) says nothing about where the work is.
  const asked = runs.filter((r) => claim.kinds.some((k) => requiresOf[k].includes(r.kind)) && r.maskedBy !== 'neutral');
  if (complete && !judged.editedCode && asked.length && asked.every((r) => r.maskedBy === 'elsewhere')) return quiet('could-not-measure');
  // A claim whose run may lie before the window read, in a window with no edit: nothing here can say (review finding M4).
  if (!complete && unbacked.length && !events.some((e) => e.type === 'edit') && !runs.length) return quiet('could-not-measure');
  const requires = KINDS.filter((k) => claim.kinds.some((c) => requiresOf[c].includes(k)));

  const level = tddLevel ?? cfg.tdd?.level ?? 'warn';
  const order = testOrder(events, { complete });
  const proof = failFirst(events, { bugFix: cfg.tdd?.failFirst !== false && looksLikeBugFix(turn.userText, message) });

  const limitations = [
    'Writes made by a child process (a script, a build tool, an interpreter) are not visible to the hook.',
    'Exit code 0 is read from a recorded tool result that is not an error: Claude Code records no exit code for a call that succeeded.',
  ];
  const { checkout, others } = whereOf(claim, decision, events, data);
  const tree = git ? gitState(checkout ? `${root}/${checkout}` : root) : { commit: null, baseCommit: null, changedFiles: [], limitations: ['git was not read for this receipt.'] };
  limitations.push(...tree.limitations);
  if (checkout) limitations.push(`The commit and the changed files are those of \`${checkout}\`, the checkout of this project where the work was done.`);
  if (others.length) limitations.push(`This turn also edited ${others.map((c) => (c ? `\`${c}\`` : 'the project itself')).join(', ')}: another checkout, whose commit is not recorded here.`);
  const partial = runs.filter((r) => r.kind === 'test' && r.startedAfterLastEdit && passed(r));
  if (partial.length && partial.every((r) => !r.whole)) limitations.push(`Of the tests, only \`${partial.at(-1).command}\` was run, which may be a part of them.`);
  for (const r of partial.filter((x) => x.skippedCount > 0)) limitations.push(`\`${r.command}\` skipped ${r.skippedCount} test${r.skippedCount === 1 ? '' : 's'} beside ${r.passedCount ?? 'those'} that passed: what the skipped ones check is not verified.`);
  for (const r of partial.filter((x) => x.kind === 'test' && x.passedCount === null)) limitations.push(`\`${r.command}\` printed no number of tests this gate reads: whether some were skipped is not measured.`);
  if (!complete) limitations.push(`The transcript window (${Math.round(tail.bytesRead / 1024)} KiB of ${Math.round(tail.size / 1024)}) does not reach the start of the turn; older events were not read.`);
  if (runs.some((r) => r.masked && r.maskedBy !== 'contradicted')) limitations.push('A command whose exit status is not its own (a list, a pipeline, the background, an option that skips) is recorded with exitCode null.');
  if (runs.some((r) => r.provedBy === 'output')) limitations.push('A pipe hid the exit code of a test run: that it passed is read from the summary its runner printed.');
  const envNames = [...new Set(runs.flatMap((r) => r.env ?? []))];
  if (envNames.length) limitations.push(`A check ran with variables set for it (${envNames.slice(0, 10).join(', ')}); their values are not recorded.`);
  const steps = runs.filter((r) => r.kind === 'check');
  if (steps.length) limitations.push(`\`${steps[0].command}\` is a step of this project's CI whose kind is not known: it is recorded, and it does not verify a claim.`);
  if (profile.status === 'not-detected') limitations.push('No command is declared (verify.profiles), no stack was recognised and no CI step defines a check: commands were recognised from the shipped data alone.');
  if (profile.status === 'project-checks') limitations.push(`No stack was recognised and nothing is declared: the ${profile.checks.length} command(s) this project\'s CI runs were accepted as its checks.`);
  if (proof.proof === 'proved' && !proof.testId) limitations.push('Fail-first: a test run failed before the fix, but the failing test id could not be read from its output.');
  if (order.verdict === 'violation') limitations.push(`Test order: ${order.detail}.`);
  // A check that passes after the turn changed what it checks proves less than it seems to.
  const own = [...new Set(events.filter((e) => e.type === 'edit' && typeof e.file === 'string' && (isTestFile(e.file) || MANIFEST.test(posix(e.file)))).map((e) => posix(e.file)))];
  if (own.length) limitations.push(`This turn also edited what its checks are defined by or made of (${own.slice(0, 5).join(', ').slice(0, 300)}): the passing run is of those files as they are now.`);

  let state = 'verified';
  let degraded = false;
  let released = false;
  let blocks = priorBlocks; // the count stays with the turn, whatever this stop turns out to be
  const { blocking } = decision;
  // What the message says instead of claiming: that the checks were not run, or — beside a run that
  // did fail — that they fail. A report of a failure nobody saw waives nothing.
  const fails = blocking.some((k) => decision.verdicts[k].verdict === 'failing');
  // Beside any other claim only the answer the refusal offers is honoured, and not when a check failed.
  const disclaimer = blocking.every((k) => k === 'done') ? detectDisclaimer(message) ?? (fails ? detectReportedFailure(message) : null)
    : fails ? null : detectOfferedAnswer(message);
  const explain = (kinds) => kinds.map((k) => `claim "${k}": ${decision.verdicts[k].doubt ?? why(requiresOf[k], runs, lastEdit)}`).join('; ').slice(0, 1900);
  let reason = null;
  let advice = null;
  let note = null;
  let unmeasuredRun = false;
  if (unbacked.length) {
    const needed = KINDS.filter((k) => unbacked.some((c) => requiresOf[c].includes(k)));
    // Nothing is known that could back this claim: no stack, or a stack with no command of the kind.
    const noKnown = profile.status === 'not-detected' || (!profile.checks.some((c) => needed.includes(c.kind)) && needed.every((k) => !profile.commands[k].length));
    const nothingRan = blocking.length > 0 || unbacked.some((k) => decision.verdicts[k].verdict === 'absent');
    const denied = settings.emptyRun === 'deny' && blocking.some((k) => decision.verdicts[k].run?.empty || decision.verdicts[k].run?.emptyBehind); // a test command did run, and is known to have run nothing
    if (nothingRan && noKnown && !denied && !failedAfter && (claim.source === 'edits' || ranClean)) {
      // Nothing says what a check is in this project. An explicit claim after which no command at
      // all ended cleanly is still blocked below — "nothing ran" needs no knowledge of the stack.
      // Past that the gate cannot tell a check from any other command: it warns, it does not block.
      state = 'completed';
      degraded = true;
      note = nothingKnown(profile, needed);
      limitations.push(`The claim could not be verified: ${note}. It is reported, not verified.`);
    } else if (!blocking.length || disclaimer) {
      // Nothing to refuse: no check is claimed, a run that cannot be read, a failure nobody claimed away,
      // or the honest answer the block asks for. It is accepted, said aloud, recorded and never called verified.
      state = !disclaimer && unbacked.every((k) => decision.verdicts[k].verdict === 'partly') ? 'partly' : 'not-verified';
      note = explain(unbacked);
      unmeasuredRun = unbacked.some((k) => decision.verdicts[k].verdict === 'unread');
      if (disclaimer) limitations.push(`The agent did not claim this work is verified: "${withoutSecrets(disclaimer, 300)}"`);
      limitations.push(`${state === 'partly' ? 'Verified only in part' : 'Not verified'}: ${note}`);
    } else if (priorBlocks >= MAX_BLOCKS) {
      // The gate has had its say: it does not hold a turn hostage.
      state = 'completed';
      released = true;
      limitations.push(`The gate blocked this stop ${priorBlocks} times in this turn and no verification followed: released as reported, not verified.`);
    } else {
      state = 'blocked';
      blocks = priorBlocks + 1;
      reason = explain(blocking);
      const wanted = KINDS.filter((k) => blocking.some((c) => requiresOf[c].includes(k)));
      // Of the checks the CI runs, those of the claimed kind: a step of no known kind cannot verify the claim.
      const own = profile.checks.filter((c) => wanted.includes(c.kind)).slice(0, 3).map((c) => c.command);
      const known = profile.status === 'project-checks' ? own : wanted.map((k) => profile.commands[k][0]).filter(Boolean);
      advice = known.length
        ? `Run ${known.map((c) => `\`${c}\``).join(' or ')} now, after your last edit, and report its real output — including failures.`
        : `No ${wanted.join(' or ')} command is known for this project (\`emberdoor doctor\`: verify profile). Run the project's own verification command; if this gate does not recognise it, a person adds it under "verify": { "profiles": … } in .emberdoor/config.json.`;
    }
  }

  const receipt = {
    schema: 'receipt.v1',
    producedBy: PRODUCED_BY,
    createdAt: now.toISOString(),
    event,
    taskId: null,
    agent: event === 'SubagentStop' ? String(input.agent_type ?? '') || null : null,
    session: typeof input.session_id === 'string' ? input.session_id : null,
    state,
    blocks,
    turn: typeof input.prompt_id === 'string' ? input.prompt_id : null,
    turnStart: turn.turnKey ?? null,
    reason,
    claim: { kinds: claim.kinds, source: claim.source, requires },
    git: { commit: tree.commit, baseCommit: tree.baseCommit, changedFiles: tree.changedFiles },
    lastEdit: lastEdit ? { tool: lastEdit.tool, file: lastEdit.file === null ? null : posix(lastEdit.file).slice(0, 1000), at: lastEdit.at } : null,
    commands: runs.map((r) => ({ command: r.command, kind: r.kind, runner: r.runner, exitCode: r.exitCode, startedAt: r.at, startedAfterLastEdit: r.startedAfterLastEdit, tests: r.runner ? r.tests : null, ...(r.provedBy ? { provedBy: r.provedBy } : {}) })),
    testOrder: boundedOrder({ level, verdict: order.verdict, detail: order.detail }),
    failFirst: proof,
    defects: defectRecords(`${turn.userText}\n${message}`, proof),
    // Text that began as a file name or a command is one line and fits the contract.
    limitations: limitations.map((l) => oneLine(l, 500)),
    acceptedBy: null,
  };
  const emptyRun = unbacked.includes('test') && Boolean(decision.verdicts.test.run?.empty || decision.verdicts.test.run?.emptyBehind);
  return { outcome: degraded ? 'degraded' : released ? 'released' : state, receipt, reason, advice, note, unmeasuredRun, emptyRun, outside, tdd: tddDecision(order, level), window: { bytesRead: tail.bytesRead, default: TAIL_BYTES } };
}
