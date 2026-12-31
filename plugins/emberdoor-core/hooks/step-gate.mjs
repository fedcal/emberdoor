#!/usr/bin/env node
/**
 * PreToolUse(*) — before any step of a run whose context is nearly full (ROADMAP M101, decision D69).
 *
 * Contract:
 *  1. `context-checkpoint`. When the context of the run is over `orchestration.contextPressure.at` and no handoff was
 *     written since, every tool call is refused, reads included: they fill what is left. What writes the handoff, ends
 *     the run or asks a person is let go (lib/orchestration/checkpoint.mjs). After the handoff everything goes again,
 *     until the context was compacted and is full once more.
 *  2. A run that cannot write a handoff is not locked in: it can always end, and the reason says to end with a report.
 *  3. A subagent is judged by its own context. A dispatch is judged by hooks/dispatch-gate.mjs, with the same id.
 *  4. Only `checkpoint: "required"`, the default, refuses. `"advised"` and `enforcement: "warn"` are said once by
 *     hooks/turn-watch.mjs, and here nothing. An unexpired override of the gate's id lets the call go.
 *  5. When the runtime names no context window, or the transcript cannot be read, nothing is measured and nothing refused.
 *  6. Silent before `emberdoor init` and under `enforcement: "off"`. An input that cannot be read is refused (fail closed).
 *     In hooks.json it has no `onFailure: "block"`: it stands before every tool, so a `node` that cannot start or a busy
 *     machine would stop everything, the repair included. It guards work, not safety.
 *  7. It writes no state: hooks/turn-watch.mjs keeps the count, once per turn.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  decide, emberdoorInitialised, failClosed, failClosedOnCrash, gatePolicy, loadSchema, noOpinion, oneLine, payloadCwd, paths, policyOverride, projectRoot,
  readGateInput, recordMetric, setGateCwd, toolInputOf, validate,
} from '../lib/emberdoor.mjs';
import { contractProblems } from '../lib/contract-rules.mjs';
import { beforeCheckpoint, checkpointName, howToCheckpoint } from '../lib/orchestration/checkpoint.mjs';
import { orchestrationSettings } from '../lib/orchestration/settings.mjs';
import { mainCheckout } from '../lib/orchestration/stops.mjs';
import { currentRun, pressureOf, stateHome, windowOf } from '../lib/orchestration/watch.mjs';

const GATE = 'step-gate';
const RULE = 'context-checkpoint';
const SCHEMAS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');
const SHOWN = 5;

failClosedOnCrash(GATE);
const { input, problem } = await readGateInput();
const cwd = payloadCwd(input);
setGateCwd(cwd);
const policy = gatePolicy(cwd) ?? gatePolicy(stateHome(cwd)); // an isolated subagent may have no state folder of its own
if (!policy || policy.cfg.enforcement === 'off') noOpinion();
if (problem) failClosed(policy.root, GATE, problem, input);
if (typeof input.tool_name !== 'string' || !input.tool_name) failClosed(policy.root, GATE, 'tool_name is missing', input);

const { at, checkpoint } = orchestrationSettings(policy.cfg).contextPressure;
if (checkpoint !== 'required' || policy.cfg.enforcement === 'warn' || !windowOf(input)) noOpinion();
const pressure = pressureOf(currentRun(policy.root, input), windowOf(input), at);
if (!pressure.under || pressure.checkpointed) noOpinion();

/** What is wrong with a handoff, by its contract. */
function problems(data) {
  const { schema, dir } = loadSchema('handoff.v2', SCHEMAS);
  return [...validate(schema, data, { schemaDir: dir }), ...contractProblems('handoff.v2', data)];
}
const boards = [projectRoot(cwd), policy.root, mainCheckout(projectRoot(cwd))].filter(emberdoorInitialised)
  .flatMap((root) => [root, fs.realpathSync(root)]).map((root) => paths(root).blackboard); // a tool may name the folder through a link or not
const own = checkpointName(input);
const { go, wrong = [] } = beforeCheckpoint(input.tool_name, toolInputOf(input), { cwd, own, boards, problems });
if (go) noOpinion();
const override = policyOverride(policy, RULE);
if (override) {
  recordMetric(policy.root, { kind: 'gate_override_used', gate: RULE, reason: override.reason });
  noOpinion();
}
recordMetric(policy.root, { kind: 'gate_blocked', gate: RULE });
decide('PreToolUse', 'deny', [
  `Emberdoor gate \`${RULE}\`: the context is ${Math.round(pressure.share * 100)}% full, and what this run has done is not written down since it passed ${Math.round(at * 100)}%. It is compacted when it is full.`,
  ...(wrong.length ? [`This handoff was not accepted:\n${wrong.slice(0, SHOWN).map((w) => `- ${oneLine(w).slice(0, 200)}`).join('\n')}`] : []),
  `Write the handoff first, in a message of its own. ${howToCheckpoint(own)}`,
  'Then every step goes again. If you have neither tool, end here and report what is done and what is left.',
].join('\n'));
