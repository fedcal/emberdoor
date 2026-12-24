#!/usr/bin/env node
/**
 * SubagentStart — inject the "Scan wide, strike narrow" Card (ROADMAP §4.1, decision D3, M14).
 *
 * Silent unless `.foundry/config.json` sets `lateral.enabled: true`, so a project that has not
 * opted in sends an agent no protocol text at all. Silent too before `foundry init`, for agents
 * outside data/lateral-pilot.json, and on any failure to read the Card (fail to "no protocol",
 * never to a half-sent one).
 *
 * Claude Code skips the `additionalContext` of a SubagentStart hook for an agent that runs with
 * an isolated context (ROADMAP §4.1 spike answer 1, from a static read, not yet observed live).
 * Such an agent works as it always did; `foundry doctor` cannot see that, the eval will.
 */
import { readHookInput, projectRoot, config, addContext, noOpinion, recordMetric, foundryInitialised } from '../lib/foundry.mjs';
import { cardFor } from '../lib/lateral.mjs';
import { startIds } from '../lib/subagent-stop.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
if (!foundryInitialised(root)) noOpinion();
// M101: one line per dispatch, so that `foundry orchestration report` can tell a subagent that
// never came back from one that was never sent. Ids and the agent's name only.
if (input.agent_type && config(root).enforcement !== 'off') {
  recordMetric(root, { kind: 'subagent_start', agent: input.agent_type, ...startIds(input) });
}

const card = cardFor(input.agent_type, { lateralEnabled: config(root).lateral?.enabled === true });
if (!card) noOpinion();
addContext('SubagentStart', card);
