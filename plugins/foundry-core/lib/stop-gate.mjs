/**
 * The failure policy of a stop gate (Stop, SubagentStop): `block-once` (ROADMAP M95, issue #231).
 *
 * A gate that decides before a call fails closed: it denies. A stop gate cannot simply do the
 * same, because a Stop hook that blocks sends the turn back, and a hook that fails on every run
 * would then hold the session in a loop. Giving no opinion instead (the policy until #231) made a
 * crashed or blinded stop gate indistinguishable from a passing one.
 *
 * So a stop gate that crashes, or cannot read its payload, blocks ONCE and then passes:
 *
 *   1. It blocks only in a project that ran `foundry init` and in which the gate is switched on.
 *   2. It never blocks a continuation the runtime marks `stop_hook_active`.
 *   3. It blocks only after it has created a marker file with an exclusive create
 *      (`.foundry/scratch/stop-gate-<id>.blocked`). If the marker is already there, the previous
 *      failure blocked: this call removes it and passes. If the marker cannot be created for any
 *      other reason, this call passes too.
 *
 * From 3 alone: between two blocks of the same gate in the same project there is always a call
 * that passed, and a call that passes ends the turn. A loop needs two consecutive blocks, so
 * there is none, whatever the payload says and whatever the cause of the failure; rule 2 gives
 * the same bound from the runtime's side when the payload can be read. Every failure, blocked or
 * passed, is recorded as `gate_could_not_measure`. The reason never carries the text of the
 * error: it can quote the payload.
 *
 * A payload over the hook's stdin cap, or a pipe nobody closes, follows the hook's declared
 * `stdin.onLimit` (no opinion), not this policy.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  projectRoot, foundryInitialised, config, decide, noOpinion, recordMetric, readStopGateInput,
} from './foundry.mjs';

export const STOP_GATE_POLICY = 'block-once';

/** The marker of one gate in one project. */
export function stopGateMarker(root, id) {
  return path.join(root, '.foundry', 'scratch', `stop-gate-${id}.blocked`);
}

/** True when this call created the marker, which is the only thing that allows a block. */
function claimBlock(root, id) {
  const file = stopGateMarker(root, id);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${new Date().toISOString()}\n`, { flag: 'wx' });
    return true;
  } catch {
    // It is there (the previous failure blocked) or it cannot be written: either way, pass.
    releaseBlock(root, id);
    return false;
  }
}

function releaseBlock(root, id) {
  try { fs.unlinkSync(stopGateMarker(root, id)); } catch { /* absent, or it stays and the next failure passes too */ }
}

/** The project root, without trusting a payload that may be the thing that crashed. */
function rootOf(input) {
  try { return projectRoot(input.cwd); } catch { /* the payload is unusable */ }
  try { return projectRoot(undefined); } catch { return null; }
}

/**
 * A stop gate failed. Block once, or pass, by the three rules above. Always ends the process
 * through decide() or noOpinion().
 */
export function stopGateFailure({ id, event, cause, input = {}, armed, defaultArmed = true }) {
  const root = rootOf(input);
  if (!root) return noOpinion();
  let initialised = false;
  try { initialised = foundryInitialised(root); } catch { initialised = false; }
  if (!initialised) return noOpinion();
  let on = defaultArmed;
  try { on = Boolean(armed(config(root))); } catch { on = defaultArmed; }
  if (!on) return noOpinion();

  let continuation = false;
  try { continuation = input.stop_hook_active === true; } catch { continuation = false; }
  if (continuation) releaseBlock(root, id);
  const blocks = !continuation && claimBlock(root, id);
  try {
    recordMetric(root, { kind: 'gate_could_not_measure', gate: id, cause, outcome: blocks ? 'blocked-once' : 'passed' });
  } catch { /* a metric that cannot be written changes nothing about the decision */ }
  if (!blocks) return noOpinion();
  return decide(event, 'deny',
    `Foundry gate \`${id}\` could not check this turn: ${cause === 'crash' ? 'the gate crashed' : 'its input could not be read'}.\n` +
    'It blocks once so that the failure is seen, and passes the next time. Say in your reply that this check did not run, ' +
    'then finish; `foundry doctor` and `foundry hooks list` show the state of the gate.');
}

/**
 * Run a stop gate: read the payload, run `body(input)`, and apply the block-once policy when
 * the payload is unreadable or the body throws.
 *
 *   id            the gate's id in data/hook-registry.json
 *   event         'Stop' or 'SubagentStop'
 *   armed(cfg)    is the gate switched on, and able to block, under this configuration
 *   defaultArmed  the answer when the configuration itself cannot be read
 */
export async function runStopGate({ id, event, armed, defaultArmed = true }, body) {
  const { input, problem, atLimit } = await readStopGateInput();
  if (problem) {
    if (atLimit) return noOpinion();
    return stopGateFailure({ id, event, cause: 'unreadable-input', armed, defaultArmed });
  }
  try {
    // The continuation of a block went through: the marker has done its work.
    if (input.stop_hook_active === true) { const root = rootOf(input); if (root) releaseBlock(root, id); }
    return await body(input);
  } catch {
    return stopGateFailure({ id, event, cause: 'crash', input, armed, defaultArmed });
  }
}
