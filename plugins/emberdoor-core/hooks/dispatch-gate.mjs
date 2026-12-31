#!/usr/bin/env node
/**
 * PreToolUse(Agent | Task) — before a subagent is sent out (ROADMAP M101, decisions D68 and D69).
 *
 * Contract:
 *  1. `fan-out-overlap`. A dispatch whose prompt declares a write set (`Writes: a, b`, see
 *     lib/orchestration/write-sets.mjs) that meets the one of a subagent still running is refused, naming
 *     the files. `orchestration.overlap: "warn"` lets it go and says so; `"off"` does not look.
 *     Two dispatches of one message are judged in the order they were recorded: the first goes.
 *  2. A dispatch that declares nothing gets no opinion: what it will write is not known here.
 *  3. `context-checkpoint`. When the context of the sender is over `orchestration.contextPressure.at`
 *     and no handoff was written since, the dispatch is refused until one is. `"advised"` says so
 *     only. When the runtime names no context window, nothing is measured and nothing refused.
 *  4. Silent before `emberdoor init` and under `enforcement: "off"`. `enforcement: "warn"` turns both
 *     refusals into a note. An unexpired override of the gate's id lets the dispatch go.
 *  5. An input that cannot be read is refused once the gate is on (fail closed).
 *  6. The journal of claims holds the declared paths, ids and times: no other text of the prompt.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  addContext, failClosed, failClosedOnCrash, gatePolicy, noOpinion, oneLine, payloadCwd, paths, policyOverride, projectRoot,
  readGateInput, recordMetric, setGateCwd, toolInputOf, decide,
} from '../lib/emberdoor.mjs';
import { sessionDirName } from '../lib/read-ledger.mjs';
import { readInside, safeAppend } from '../lib/safe-write.mjs';
import { claimLine, conflictsOf, livenessOf, parseJournal } from '../lib/orchestration/claims.mjs';
import { expandHome } from '../lib/orchestration/run.mjs';
import { orchestrationSettings } from '../lib/orchestration/settings.mjs';
import { mainCheckout } from '../lib/orchestration/stops.mjs';
import { currentRun, pressureOf, windowOf } from '../lib/orchestration/watch.mjs';
import { declaredWrites } from '../lib/orchestration/write-sets.mjs';

const GATE = 'dispatch-gate';
const OVERLAP = { id: 'fan-out-overlap' };
const PRESSURE = { id: 'context-checkpoint' };
const SHOWN = 8;

failClosedOnCrash(GATE);
const { input, problem } = await readGateInput();
const cwd = payloadCwd(input);
setGateCwd(cwd);
const policy = gatePolicy(cwd);
if (!policy || policy.cfg.enforcement === 'off') noOpinion();
const log = policy.root;
if (problem) failClosed(policy.root, GATE, problem, input);
const call = toolInputOf(input);
if (!call || typeof call.prompt !== 'string') failClosed(policy.root, GATE, 'tool_input.prompt is missing', input);

const settings = orchestrationSettings(policy.cfg);
const soft = policy.cfg.enforcement === 'warn';
const notes = [];

/** Refuse, note or let go, by the setting and the override of the rule. */
function answer(rule, refuses, reason) {
  const override = policyOverride(policy, rule.id);
  if (override) { recordMetric(log, { kind: 'gate_override_used', gate: rule.id, reason: override.reason }); return; }
  if (refuses && !soft) {
    recordMetric(log, { kind: 'gate_blocked', gate: rule.id });
    decide('PreToolUse', 'deny', `Emberdoor gate \`${rule.id}\`: ${reason}`);
  }
  recordMetric(log, { kind: 'gate_warned', gate: rule.id });
  notes.push(`Emberdoor (\`${rule.id}\`, a warning): ${reason}`);
}

// 1. The context of the sender.
const { at, checkpoint } = settings.contextPressure;
if (checkpoint !== 'off') {
  const pressure = pressureOf(currentRun(policy.root, input), windowOf(input), at);
  if (pressure.under && !pressure.checkpointed) {
    answer(PRESSURE, checkpoint === 'required',
      `the context is ${Math.round(pressure.share * 100)}% full, and what this run has done is not written down since it passed ${Math.round(at * 100)}%.\n`
      + 'Write a `handoff.v2` with `blackboard_write` first (status `partial` or `in-progress`): what is done, where it is, what is left. Then send the subagent out again.');
  }
}

// 2. The write sets of the subagents still running.
const writes = settings.overlap === 'off' ? null : declaredWrites(call.prompt);
const root = mainCheckout(projectRoot(cwd));
const session = sessionDirName(input.session_id);
if (writes?.length && session && typeof input.tool_use_id === 'string' && input.tool_use_id) {
  const policyWord = settings.overlap === 'refuse' && !soft && !policyOverride(policy, OVERLAP.id) ? 'refuse' : 'warn';
  let offset = 0;
  try { offset = fs.statSync(expandHome(input.transcript_path)).size; } catch { /* read from the start */ }
  const journal = path.join(paths(root).scratch, session, 'dispatches.jsonl');
  const id = input.tool_use_id;
  safeAppend(root, journal, claimLine({ id, agent: oneLine(call.subagent_type ?? 'general-purpose').slice(0, 80), writes, policy: policyWord, at: Date.now(), offset }));
  const claims = parseJournal(readInside(root, journal));
  if (!claims.some((c) => c.id === id)) throw new Error('the claim was not recorded');
  const found = conflictsOf(claims, id, { isLive: livenessOf({ transcriptPath: input.transcript_path }), roots: [cwd, root].filter(Boolean) });
  if (found.length) {
    const lines = found.flatMap(({ claim, pairs }) => pairs.map(([mine, theirs]) => `- ${oneLine(mine)}${mine === theirs ? '' : ` meets ${oneLine(theirs)}`}, given to ${oneLine(claim.agent)}`));
    answer(OVERLAP, settings.overlap === 'refuse',
      `this subagent would write files that another one, still running, was given:\n${lines.slice(0, SHOWN).join('\n')}${lines.length > SHOWN ? `\n- and ${lines.length - SHOWN} more` : ''}\n`
      + 'Give each its own files, or send this one out after the other has ended.');
  }
}

if (!notes.length) noOpinion();
addContext('PreToolUse', notes.join('\n\n'));
