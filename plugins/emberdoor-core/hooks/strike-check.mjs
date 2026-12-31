#!/usr/bin/env node
/**
 * SubagentStop — "Scan wide, strike narrow" trace check (ROADMAP §4.1, M13).
 *
 * A pilot agent that ran under the opt-in protocol ends its reply with a `STRIKE:` line,
 * either `STRIKE: skip (clear) - <why>` or `STRIKE: scan - <artifact path>`. This hook notices
 * when that line is missing. It ships at `lateralStrike: "off"`, where it does nothing at all:
 *
 *   off   — no opinion (the default; M13)
 *   warn  — tell the subagent what is missing, never block (M14, opted-in projects only)
 *   block — send the subagent back once; never enabled without a measured false-block rate
 *
 * It also stays silent before `emberdoor init`, while `.emberdoor/config.json` has not set
 * `lateral.enabled: true` (decision D3), for agents outside the pilot list, and whenever
 * Claude Code reports `stop_hook_active`, so it can never hold a subagent in a block loop.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectRoot, config, decide, addContext, noOpinion, recordMetric, emberdoorInitialised } from '../lib/emberdoor.mjs';
import { runStopGate } from '../lib/stop-gate.mjs';
import { parseStrikeLine } from '../lib/strike.mjs';

const PILOT_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'lateral-pilot.json');

function pilotAgents() {
  try {
    const raw = JSON.parse(fs.readFileSync(PILOT_FILE, 'utf8'));
    return new Set((raw.agents || []).map((a) => a.name));
  } catch {
    return new Set();
  }
}

// A crash below, or a payload that cannot be read, blocks once and then passes (lib/stop-gate.mjs).
// The body stays at column 0 so that this wrapper is a three-line change to the hook.
await runStopGate({ id: 'strike-check', event: 'SubagentStop', armed: (cfg) => cfg.lateralStrike === 'block' && cfg.lateral?.enabled === true, defaultArmed: false }, (input) => {
if (input.stop_hook_active === true) noOpinion();

const root = projectRoot(input.cwd);
if (!emberdoorInitialised(root)) noOpinion();
const cfg = config(root);
const mode = cfg.lateralStrike;
if (mode === 'off' || cfg.lateral?.enabled !== true) noOpinion();

// agent_type arrives plugin-qualified for plugin agents ("emberdoor-dev:solution-architect").
const agent = String(input.agent_type || '').split(':').pop();
if (!pilotAgents().has(agent)) noOpinion();

const message = String(input.last_assistant_message || '');
if (!message) noOpinion();

const trace = parseStrikeLine(message);
recordMetric(root, { kind: 'strike_trace', agent, mode: trace?.mode ?? 'missing' });
if (trace) noOpinion();

const reason =
  'Emberdoor lateral protocol: this reply has no `STRIKE:` line. End it with ' +
  '`STRIKE: skip (clear) - <why, 15 words or fewer>` if the task was clear, or ' +
  '`STRIKE: scan - <path>` after writing the strike.v1 record with blackboard_write under the agent name ' +
  `"${agent}.strike". See emberdoor-core references/lateral-strike.md.`;

if (mode === 'warn') addContext('SubagentStop', reason);
else if (mode === 'block') decide('SubagentStop', 'deny', reason);
else noOpinion();
});
