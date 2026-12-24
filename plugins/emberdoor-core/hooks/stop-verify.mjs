#!/usr/bin/env node
/**
 * Stop and SubagentStop — a completion claim needs a `verified` receipt (ROADMAP M94).
 *
 * The receipt is rebuilt here, from the transcript and git (lib/receipt-build.mjs): which
 * verification commands ran in this turn, how each ended, and whether it ran after the last
 * edit. The agent cannot assert a command it did not run. A claim with no receipt in state
 * `verified` ends with a warning to the person, or is refused where `verify.refuse` says so
 * (lib/refusal-rule.mjs) and where the gate of 0.3.5 refused it; the reason says what is missing
 * and which command would supply it.
 * On SubagentStop the receipt is kept so that hooks/receipt-relay.mjs can tell the parent.
 *
 * `"verify": { "gate": "phrase" }` selects the phrase-matching gate this one replaced
 * (lib/verify-phrase.mjs), so its rate can be measured beside this one's (ROADMAP 5.14.2).
 *
 * What a verification command is: the commands the project declares (`verify.profiles`), then a
 * recognised stack (`verify.stacks`, data/stacks.json), then the commands the project's CI runs.
 * With none of the three the gate warns and records could-not-measure instead of blocking.
 *
 * A transcript that cannot be read is could-not-measure: the turn is not blocked, and a
 * `gate_could_not_measure` metric records that nothing was checked.
 */
import { createHash } from 'node:crypto';
import { readHookInput, projectRoot, policyChain, config, decide, emit, noOpinion, recordMetric, emberdoorInitialised } from '../lib/emberdoor.mjs';
import { phraseGate } from '../lib/verify-phrase.mjs';
import { evaluate } from '../lib/receipt-build.mjs';
import { refusedBefore } from '../lib/earlier-refusals.mjs';
import { readReceipt, MAX_BLOCKS, writeReceipt } from '../lib/receipt.mjs';

const GATE = 'verify-before-claiming';

const input = await readHookInput();
const event = input.hook_event_name === 'SubagentStop' ? 'SubagentStop' : 'Stop';
// A directory with a `.git` of its own inside the project (`mkdir -p x/.git && cd x`) must not switch the
// gate off: the nearest initialised project above it governs (review finding I2).
const nearest = projectRoot(input.cwd);
const root = emberdoorInitialised(nearest) ? nearest : policyChain(input.cwd).find((d) => emberdoorInitialised(d)) ?? nearest;
if (!emberdoorInitialised(root)) noOpinion();
const cfg = config(root);
if (!cfg.verifyOnStop || cfg.enforcement === 'off') noOpinion();

if (cfg.verify.gate === 'phrase') {
  // The replaced gate, as it shipped: Stop only, and it never blocks the continuation it forced.
  if (event !== 'Stop' || input.stop_hook_active) noOpinion();
  if (phraseGate({ message: input.last_assistant_message, transcriptPath: input.transcript_path }) !== 'unverified') noOpinion();
  recordMetric(root, { kind: 'gate_blocked', gate: GATE, variant: 'phrase' });
  decide('Stop', 'deny',
    'Emberdoor gate `verify-before-claiming`: this turn states the work is complete or passing, but no test, build or lint command completed successfully in it.\n' +
    'Run the project verification command and report its real output — including failures — or restate the claim as unverified.');
}

if (event === 'SubagentStop' && cfg.verify.subagents === false) noOpinion();

// One slot per subagent. With no agent id (never seen missing in a capture; the runtime decides)
// the transcript path tells two agents of one type apart.
const anonymous = () => `${input.agent_type || 'subagent'}-${createHash('sha256').update(String(input.agent_transcript_path ?? '')).digest('hex').slice(0, 8)}`;
const slot = event === 'SubagentStop' ? String(input.agent_id || anonymous()) : 'main';
// How often this stop was already refused in this turn: lib/receipt-build.mjs counts the refusals the
// transcript records and the one the stored receipt of this slot keeps for the same turn.
const previous = readReceipt(root, input.session_id, slot);
let result;
try {
  result = evaluate({ input, root, cfg, previous });
} catch (err) {
  recordMetric(root, { kind: 'gate_could_not_measure', gate: GATE, note: String(err?.message ?? err).slice(0, 200) });
  result = { outcome: 'could-not-measure', failed: true };
}
// What the gate of 0.3.5 refused is refused on every way out that does not prove the claim, also where nothing
// could be judged: the refusal needs only the phrase and the commands it knew (lib/earlier-refusals.mjs).
if (!['verified', 'blocked'].includes(result.outcome)) {
  const phrase = refusedBefore(input);
  if (phrase !== null) {
    recordMetric(root, { kind: 'gate_blocked', gate: GATE });
    decide('Stop', 'deny',
      `Emberdoor gate \`${GATE}\`: the message says "${phrase}", and no test, build or lint command that proves it ended without an error in this turn; the rest of the turn could not be judged.\n` +
      'Run the project verification command and report its real output, or write "Not verified:" followed by what was not run and why.');
  }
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
if (result.outcome === 'degraded') {
  // No declared command, no recognised stack, no CI step: nothing says what a check is here. The
  // claim is neither blocked nor waved through in silence.
  recordMetric(root, { kind: 'gate_could_not_measure', gate: GATE, note: 'no declared command, no recognised stack and no CI step: the claim was not verified' });
  emit({ systemMessage: `Emberdoor gate \`${GATE}\`: this turn ends as complete, and nothing could verify it — ${result.note}. Declare the command under "verify": { "profiles": { "test": ["<command>"] } } in .emberdoor/config.json (see \`emberdoor doctor\`: verify profile).` });
}
if (result.outcome === 'not-verified') {
  // Not refused, and not passed over in silence: the person reads which run and what is missing.
  // Where a SubagentStop message is shown is not documented; hooks/receipt-relay.mjs tells the parent.
  if (result.unmeasuredRun) recordMetric(root, { kind: 'gate_could_not_measure', gate: GATE, note: 'a check started after the last edit and its result could not be read' });
  recordMetric(root, { kind: 'gate_not_verified', gate: GATE, ...(event === 'SubagentStop' ? { agent: input.agent_type } : {}) });
  emit({ systemMessage: `Emberdoor gate \`${GATE}\`: this ${event === 'SubagentStop' ? 'subagent' : 'turn'} ended and its work is not verified — ${result.note}. The stop was not refused; do not take the work as checked.` });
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
const subject = result.phrase
  ? `the message says "${result.phrase}"`
  : result.receipt.claim.source === 'lexicon'
  ? 'this turn states the work is complete or passing'
  : 'this turn edited the code and is ending as if the work were complete';
decide(event, 'deny',
  `Emberdoor gate \`${GATE}\`: ${subject}, but no verification receipt backs it — ${result.reason}.\n` +
  `${result.advice}\n` +
  `If the work is not verified, say so plainly instead of claiming it: write "Not verified:" followed by what was not run and why, and the stop is accepted as not verified. (Refusal ${result.receipt.blocks} of ${MAX_BLOCKS} for this turn.)`);
