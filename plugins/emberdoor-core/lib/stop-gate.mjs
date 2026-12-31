/**
 * The failure policy of a stop gate (Stop, SubagentStop): `block-once` (ROADMAP M95, issues #231
 * and #247; docs/adr/0008).
 *
 * A gate that decides before a call fails closed: it denies. A stop gate cannot simply do the
 * same, because a Stop hook that blocks sends the turn back, and a hook that fails on every run
 * would then hold the session in a loop. Giving no opinion instead (the policy until #231) made a
 * crashed or blinded stop gate indistinguishable from a passing one.
 *
 * So a stop gate that crashes, or cannot read its payload, blocks ONCE and then passes:
 *
 *   1. It blocks only in a project that ran `emberdoor init` and in which the gate is switched on.
 *   2. It never blocks a continuation the runtime marks `stop_hook_active`.
 *   3. It blocks only after it has created a marker file with an exclusive create:
 *      `.emberdoor/scratch/stop-gate-<gate>.<session>.blocked`. If the marker is already there, the
 *      previous failure blocked: this call removes it and passes. If the marker cannot be created
 *      for any other reason, this call passes too.
 *
 * `<session>` is the payload's `session_id`, followed by its `agent_id` when the runtime names
 * the subagent, each reduced to letters, digits, `_` and `-` (anything else is replaced by a
 * hash). Another session, or another subagent the runtime names, therefore has its own marker and
 * cannot consume this one. A payload that cannot be read carries no session: it uses the one
 * marker `unknown` per gate and project.
 *
 * What rule 3 proves, and no more than this:
 *   - for one marker, two blocks always have a pass between them, and a pass ends the turn;
 *   - so for failures whose payload can be read, a gate never sends the same session back twice
 *     in a row;
 *   - a session whose payload is sometimes readable and sometimes not uses two markers, so one
 *     gate can send it back at most twice in a row, once per marker;
 *   - subagents the runtime does not name share their session's marker, and sessions whose
 *     payload cannot be read share `unknown`: there one failure can take the pass another was
 *     due, which moves a block and never adds one without a pass elsewhere.
 * In every case the number of consecutive blocks is bounded, so there is no loop; rule 2 gives a
 * second bound from the runtime's side when the payload can be read.
 *
 * Every failure is recorded as `gate_could_not_measure` with its cause, its outcome
 * (`blocked-once` or `passed`) and, for a pass, why. Two paths that never block are recorded the
 * same way: a payload at a stdin limit (the hook's declared `stdin.onLimit` is no opinion), and a
 * marker older than STALE_MS, which was left by a block whose continuation never came back. A
 * transcript that cannot be read is recorded by the gate that needed it. `emberdoor gates report`
 * prints the count. The reason of a block never carries the text of the error: it can quote the payload.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  projectRoot, policyChain, paths, emberdoorInitialised, config, decide, noOpinion, recordMetric, readStopGateInput,
} from './emberdoor.mjs';
import { isHookEnd } from './hook-end.mjs';
import { safeMkdir, safeWrite } from './safe-write.mjs';

export const STOP_GATE_POLICY = 'block-once';
/** The marker of a payload that names no session. */
export const UNKNOWN_SESSION = 'unknown';
/** A marker older than this was not left by the turn before: its continuation never came back. */
export const STALE_MS = 10 * 60 * 1000;

const SAFE_PART = /^[A-Za-z0-9_-]{1,64}$/;

function safePart(value) {
  if (typeof value !== 'string' || !value) return null;
  if (SAFE_PART.test(value) && value !== UNKNOWN_SESSION) return value;
  return `h${createHash('sha256').update(value).digest('hex').slice(0, 32)}`;
}

/** The marker key of a payload: its session, and its subagent when the runtime names it. */
export function stopGateSession(input) {
  let session = null;
  let agent = null;
  try { session = safePart(input.session_id); agent = safePart(input.agent_id); } catch { session = null; }
  if (!session) return UNKNOWN_SESSION;
  return agent ? `${session}.${agent}` : session;
}

/** The marker of one gate for one session in one project. */
export function stopGateMarker(root, id, session = UNKNOWN_SESSION) {
  return path.join(paths(root).scratch, `stop-gate-${id}.${session}.blocked`);
}

function releaseBlock(root, id, session) {
  try { fs.unlinkSync(stopGateMarker(root, id, session)); } catch { /* absent, or it stays and the next failure passes too */ }
}

/** `{ blocks: true }` when this call created the marker, else `{ blocks: false, why }`. */
function claimBlock(root, id, session) {
  const file = stopGateMarker(root, id, session);
  try { safeMkdir(root, path.dirname(file)); } catch { return { blocks: false, why: 'marker-unwritable' }; }
  // A marker that is not a regular file was not written by this gate (security review of
  // 2026-12-17, F15): a directory or a link planted there used to read as "already blocked" for
  // ever. It is moved out of the way, and the call is blocked as for a missing marker.
  let planted = false;
  try { planted = !fs.lstatSync(file).isFile(); } catch { /* no marker yet */ }
  if (planted) {
    try { fs.renameSync(file, `${file}.not-a-file-${process.pid}-${Date.now()}`); } catch { return { blocks: false, why: 'marker-not-a-file' }; }
  }
  try {
    safeWrite(root, file, `${new Date().toISOString()}\n`, { exclusive: true });
    return { blocks: true };
  } catch (err) {
    let why = 'marker-unwritable';
    if (err && err.code === 'EEXIST') {
      let age = 0;
      try { age = Date.now() - fs.lstatSync(file).mtimeMs; } catch { age = 0; }
      why = age > STALE_MS ? 'stale-marker' : 'already-blocked';
    }
    releaseBlock(root, id, session);
    return { blocks: false, why };
  }
}

/**
 * The initialised project that governs `cwd`. A directory with a `.git` of its own inside the project
 * (`mkdir -p x/.git && cd x`) must not switch a stop gate off: the nearest initialised project above it governs.
 */
export function governingRoot(cwd) {
  const nearest = projectRoot(cwd);
  return emberdoorInitialised(nearest) ? nearest : policyChain(cwd).find((d) => emberdoorInitialised(d)) ?? nearest;
}

/** The project root, without trusting a payload that may be the thing that crashed. */
function rootOf(input) {
  try { return governingRoot(input.cwd); } catch { /* the payload is unusable */ }
  try { return governingRoot(undefined); } catch { return null; }
}

/** The root of a project in which this gate is on, or null: nothing is blocked or recorded elsewhere. */
function armedRoot(input, armed, defaultArmed) {
  const root = rootOf(input);
  if (!root) return null;
  try { if (!emberdoorInitialised(root)) return null; } catch { return null; }
  let on = defaultArmed;
  try { on = Boolean(armed(config(root), input)); } catch { on = defaultArmed; }
  return on ? root : null;
}

function record(root, id, cause, outcome, why = null) {
  try {
    recordMetric(root, { kind: 'gate_could_not_measure', gate: id, cause, outcome, ...(why ? { why } : {}) });
  } catch { /* a metric that cannot be written changes nothing about the decision */ }
}

/**
 * A stop gate failed. Block once, or pass, by the three rules above. Always ends the process
 * through decide() or noOpinion().
 */
export function stopGateFailure({ id, event, cause, input = {}, armed, defaultArmed = true }) {
  const root = armedRoot(input, armed, defaultArmed);
  if (!root) return noOpinion();
  const session = stopGateSession(input);
  let continuation = false;
  try { continuation = input.stop_hook_active === true; } catch { continuation = false; }
  if (continuation) releaseBlock(root, id, session);
  const claim = continuation ? { blocks: false, why: 'continuation' } : claimBlock(root, id, session);
  record(root, id, cause, claim.blocks ? 'blocked-once' : 'passed', claim.blocks ? null : claim.why);
  if (!claim.blocks) return noOpinion();
  return decide(event, 'deny',
    `Emberdoor gate \`${id}\` could not check this turn: ${cause === 'crash' ? 'the gate crashed' : 'its input could not be read'}.\n` +
    'It blocks once so that the failure is seen, and passes the next time. Say in your reply that this check did not run, then finish.\n' +
    'Where to look: `emberdoor gates report` counts these failures (the line `gates that could not check`), each one is a ' +
    '`gate_could_not_measure` line in `' + path.basename(paths(root).base) + '/metrics/events.jsonl` with its cause, and `emberdoor doctor` checks the installation.');
}

/**
 * Run a stop gate: read the payload, run `body(input)`, and apply the block-once policy when
 * the payload is unreadable or the body throws.
 *
 *   id               the gate's id in data/hook-registry.json
 *   event            'Stop' or 'SubagentStop'
 *   armed(cfg, input)  is the gate switched on, and able to block this stop, under this configuration
 *   defaultArmed     the answer when the configuration itself cannot be read
 */
export async function runStopGate({ id, event, armed, defaultArmed = true }, body) {
  const { input, problem, atLimit } = await readStopGateInput();
  if (problem) {
    if (!atLimit) return stopGateFailure({ id, event, cause: 'unreadable-input', armed, defaultArmed });
    const root = armedRoot({}, armed, defaultArmed);
    if (root) record(root, id, 'stdin-limit', 'passed', 'stdin-limit');
    return noOpinion();
  }
  try {
    if (input.stop_hook_active === true) {
      // The continuation of a block went through: the marker has done its work.
      const root = rootOf(input);
      if (root) releaseBlock(root, id, stopGateSession(input));
    }
    return await body(input);
  } catch (err) {
    if (isHookEnd(err)) throw err; // the body gave its answer: no crash (lib/hook-end.mjs)
    return stopGateFailure({ id, event, cause: 'crash', input, armed, defaultArmed });
  }
}
