#!/usr/bin/env node
/**
 * PreToolUse, PostToolUse and PostToolUseFailure (every tool): a run with nobody present (ROADMAP M136).
 * The decision is in lib/unattended/gate.mjs; this file reads the input and gives the answer.
 *
 * VERIFIABLE BEHAVIOUR CONTRACT (test/unattended-gate.test.mjs):
 *  1. Not a project of Emberdoor: exit 0, no output, unless EMBERDOOR_RUN names a run, which is then refused.
 *  2. A call that writes to decisions.jsonl or to the folder `unattended/`: exit 2, whoever is present.
 *  3. A person present: exit 0, no output. No sign of one counts as nobody.
 *  4. Nobody present, and an action that is outward, irreversible, paid or regulated with no permission of a
 *     person for this run: exit 2, and one line in unattended/held.jsonl.
 *  5. With that permission: `allow`, one line in audit/actions.jsonl that names it, and the permission is used.
 *  6. An input it cannot read is refused where a run is declared or nobody is known to be present.
 *  7. PostToolUse never answers; it records how an allowed action ended, and touches the heartbeat.
 *
 * KNOWN LIMITS. It judges what a call says, not what a program does: a command the sheet allows, such as a test
 * suite, can do whatever its code does. Outside a run with a sheet a shell command it cannot name is left to the
 * shell gate. A program run by the person's own account can imitate the person.
 */
import { decide, failClosedOnCrash, gatePolicy, noOpinion, payloadCwd, readGateInput, recordMetric, setGateCwd, unreadableReason } from '../lib/emberdoor.mjs';
import { presenceOf } from '../lib/unattended/presence.mjs';

const GATE = 'unattended-gate';
failClosedOnCrash(GATE);
const { input, problem } = await readGateInput();
const cwd = payloadCwd(input);
setGateCwd(cwd);
const here = presenceOf();
const policy = gatePolicy(cwd);
const after = input.hook_event_name === 'PostToolUse' || input.hook_event_name === 'PostToolUseFailure';

if (!policy) {
  if (here.state !== 'declared' || after) noOpinion();
  decide('PreToolUse', 'deny', 'Emberdoor: this session says it is a run with nobody present, and this folder has no Emberdoor project that could hold the run.');
}
const { root, cfg } = policy;
const { judge, recordOutcome } = await import('../lib/unattended/gate.mjs');
if (after) {
  // The action has happened: an answer here could not take it back, and would only look like a refusal.
  try { recordOutcome(input, process.env, root); } catch { /* the line written before the call stays */ }
  noOpinion();
}
if (problem || typeof input.tool_name !== 'string') {
  if (here.state === 'attended' || (here.state === 'unknown' && cfg.enforcement === 'off')) noOpinion();
  decide('PreToolUse', 'deny', unreadableReason(GATE, problem ?? 'tool_name is missing or not a string', input));
}
const { answer, reason } = judge(input, { cfg, root });
if (answer === 'none') noOpinion();
if (answer === 'deny') recordMetric(root, { kind: 'gate_blocked', gate: 'unattended', tool: input.tool_name.slice(0, 200) });
decide('PreToolUse', answer, reason);
