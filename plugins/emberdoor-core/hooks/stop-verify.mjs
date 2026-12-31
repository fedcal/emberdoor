#!/usr/bin/env node
/**
 * Stop and SubagentStop — evidence beside a completion claim (ROADMAP M94).
 *
 * 1. The floor. The gate of 0.3.5 (lib/verify-phrase.mjs) is asked first, on the same input. What it
 *    refuses is refused here and now: nothing below is run, so nothing below can cancel it.
 * 2. The reading. Any other stop is read from the transcript and git (lib/receipt-build.mjs): which
 *    checks ran in this turn, how each ended, and whether it ran after the last edit. The result goes
 *    into the receipt, and with the shipped settings nowhere else: too few of its warnings were right
 *    to show them. `verify.warnings` shows them, `verify.refuse: "claims"` refuses more; both are experimental.
 *
 * On SubagentStop the receipt is kept so that hooks/receipt-relay.mjs can tell the parent, where the
 * settings ask for it. `"verify": { "gate": "phrase" }` leaves the floor alone (ROADMAP 5.14.2).
 *
 * A transcript that cannot be read is could-not-measure: the turn is not blocked, and a
 * `gate_could_not_measure` metric records that nothing was checked. A crash of the gate itself, or a payload that
 * cannot be read, blocks once and then passes (lib/stop-gate.mjs); on SubagentStop only where this gate can refuse a
 * subagent at all, because a refused hand-off loses its report.
 */
import { createHash } from 'node:crypto';
import { config, decide, emit, noOpinion, recordMetric, emberdoorInitialised } from '../lib/emberdoor.mjs';
import { governingRoot, runStopGate } from '../lib/stop-gate.mjs';
import { refusedPhrase } from '../lib/verify-phrase.mjs';
import { evaluate } from '../lib/receipt-build.mjs';
import { readReceipt, MAX_BLOCKS, writeReceipt } from '../lib/receipt.mjs';

const GATE = 'verify-before-claiming';

const canRefuseSubagents = (cfg) => cfg.verify?.gate !== 'phrase' && (cfg.verify?.refuse === 'claims' || cfg.verify?.emptyRun === 'deny') && cfg.verify?.subagents !== false;
const armed = (cfg, stop) => Boolean(cfg.verifyOnStop) && cfg.enforcement !== 'off' && (stop.hook_event_name !== 'SubagentStop' || canRefuseSubagents(cfg));

// The body stays at column 0, so that the wrapper is a small change to the hook.
await runStopGate({ id: 'stop-verify', event: 'Stop', armed }, (input) => {
const event = input.hook_event_name === 'SubagentStop' ? 'SubagentStop' : 'Stop';
const root = governingRoot(input.cwd); // not switched off by a nested `.git` (review finding I2)
if (!emberdoorInitialised(root)) noOpinion();
const cfg = config(root);
if (!cfg.verifyOnStop || cfg.enforcement === 'off') noOpinion();

// The floor: before anything else, and final.
const phrase = event === 'Stop' ? refusedPhrase(input) : null;
if (phrase !== null) {
  recordMetric(root, { kind: 'gate_blocked', gate: GATE, variant: 'phrase' });
  decide('Stop', 'deny',
    `Emberdoor gate \`${GATE}\`: the message says "${phrase}", and no test, build or lint command this gate knows ended without an error in this turn.\n` +
    'Run the project verification command and report its real output, including failures. If a check did run, name it and what it printed; if none did, write "Not verified:" followed by what was not run and why.');
}
if (cfg.verify.gate === 'phrase') noOpinion();

if (event === 'SubagentStop' && cfg.verify.subagents === false) noOpinion();

// One slot per subagent. With no agent id (never seen missing in a capture; the runtime decides)
// the transcript path tells two agents of one type apart.
const anonymous = () => `${input.agent_type || 'subagent'}-${createHash('sha256').update(String(input.agent_transcript_path ?? '')).digest('hex').slice(0, 8)}`;
const slot = event === 'SubagentStop' ? String(input.agent_id || anonymous()) : 'main';
// How often this stop was already refused in this turn: lib/receipt-build.mjs counts the refusals the
// transcript records and the one the stored receipt of this slot keeps for the same turn.
const previous = readReceipt(root, input.session_id, slot);
const { warnings } = cfg.verify; // off as shipped: the receipt is all the reading leaves behind
let result;
try {
  result = evaluate({ input, root, cfg, previous });
} catch (err) {
  recordMetric(root, { kind: 'gate_could_not_measure', gate: GATE, note: String(err?.message ?? err).slice(0, 200) });
  result = { outcome: 'could-not-measure', failed: true };
}
if (result.failed) noOpinion();
// Edits of files outside the project are left out of the verdict; the metric says how often.
if (result.outside > 0) recordMetric(root, { kind: 'gate_edits_outside_project', gate: GATE, count: result.outside });
if (result.outcome === 'silent') noOpinion();
if (result.outcome === 'could-not-measure') {
  recordMetric(root, { kind: 'gate_could_not_measure', gate: GATE, note: 'the transcript could not be read' });
  noOpinion();
}

let stored = true;
try {
  writeReceipt(root, result.receipt, { session: input.session_id, slot });
} catch (err) {
  stored = false;
  recordMetric(root, { kind: 'gate_could_not_measure', gate: GATE, note: `the receipt could not be stored: ${String(err?.message ?? err).slice(0, 160)}` });
}
if (result.tdd === 'warn') recordMetric(root, { kind: 'tdd_order_warning', gate: GATE, note: result.receipt.testOrder.detail });
const shownAnyway = result.emptyRun === true && cfg.verify.emptyRun === 'warn';
if (!warnings && !shownAnyway && ['degraded', 'not-verified', 'partly'].includes(result.outcome)) noOpinion();
if (result.outcome === 'degraded') {
  // No declared command, no recognised stack, no CI step: nothing says what a check is here. The
  // claim is neither blocked nor waved through in silence.
  recordMetric(root, { kind: 'gate_could_not_measure', gate: GATE, note: 'no declared command, no recognised stack and no CI step: the claim was not verified' });
  emit({ systemMessage: `Emberdoor gate \`${GATE}\`: this turn ends as complete, and nothing could verify it — ${result.note}. Declare the command under "verify": { "profiles": { "test": ["<command>"] } } in .emberdoor/config.json (see \`emberdoor doctor\`: verify profile).` });
}
if (result.outcome === 'not-verified' || result.outcome === 'partly') {
  // Not refused: the person who asked for the warnings reads which run and what is missing.
  // Where a SubagentStop message is shown is not documented; hooks/receipt-relay.mjs tells the parent.
  if (result.unmeasuredRun) recordMetric(root, { kind: 'gate_could_not_measure', gate: GATE, note: 'a check started after the last edit and its result could not be read' });
  recordMetric(root, { kind: 'gate_not_verified', gate: GATE, ...(event === 'SubagentStop' ? { agent: input.agent_type } : {}) });
  emit({ systemMessage: `Emberdoor gate \`${GATE}\`: this ${event === 'SubagentStop' ? 'subagent' : 'turn'} ended and its work is ${result.outcome === 'partly' ? 'verified only in part' : 'not verified'} — ${result.note}. The stop was not refused; do not take the work as checked.` });
}
if (result.outcome === 'released') {
  recordMetric(root, { kind: 'gate_blocks_exhausted', gate: GATE, ...(event === 'SubagentStop' ? { agent: input.agent_type } : {}) });
  emit({ systemMessage: `Emberdoor gate \`${GATE}\`: this turn ended without verification. The gate refused the stop ${MAX_BLOCKS} times and no passing check followed; the work is recorded as reported, not verified.` });
}
if (result.outcome !== 'blocked') noOpinion();
// The count of refusals lives in the stored receipt. When it cannot be stored the first stop is
// still refused — an unwritable store must not switch the gate off — and a forced continuation
// is released with a warning: one refusal, and no more, without the store.
if (!stored && input.stop_hook_active === true) {
  recordMetric(root, { kind: 'gate_blocks_exhausted', gate: GATE, note: 'the receipt store is not writable: refusals cannot be counted' });
  emit({ systemMessage: `Emberdoor gate \`${GATE}\`: this turn ended without verification. The gate could not store its receipt under .emberdoor/scratch/receipts, so it refused the stop once and released it; the work is not verified.` });
}

recordMetric(root, { kind: 'gate_blocked', gate: GATE, ...(event === 'SubagentStop' ? { agent: input.agent_type } : {}) });
const subject = result.receipt.claim.source === 'lexicon'
  ? 'this turn states the work is complete or passing'
  : 'this turn edited the code and is ending as if the work were complete';
decide(event, 'deny',
  `Emberdoor gate \`${GATE}\`: ${subject}, but no verification receipt backs it — ${result.reason}.\n` +
  `${result.advice}\n` +
  `If the work is not verified, say so plainly instead of claiming it: write "Not verified:" followed by what was not run and why, and the stop is accepted as not verified. (Refusal ${result.receipt.blocks} of ${MAX_BLOCKS} for this turn.)`);
});
