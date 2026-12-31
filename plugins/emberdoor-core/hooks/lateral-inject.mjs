#!/usr/bin/env node
/**
 * SubagentStart — inject the "Scan wide, strike narrow" Card (ROADMAP §4.1, decision D3, M14).
 *
 * No protocol text unless `.emberdoor/config.json` sets `lateral.enabled: true`, so a project that
 * has not opted in sends an agent none at all; none either before `emberdoor init`, for agents
 * outside data/lateral-pilot.json, and on any failure to read the Card (fail to "no protocol",
 * never to a half-sent one). One other line can be sent, on its own: the project's state folder,
 * when it has an earlier name than the one the instructions use (lib/state-folder-rules.mjs).
 *
 * Claude Code skips the `additionalContext` of a SubagentStart hook for an agent that runs with
 * an isolated context (ROADMAP §4.1 spike answer 1, from a static read, not yet observed live).
 * Such an agent works as it always did; `emberdoor doctor` cannot see that, the eval will.
 */
import { readHookInput, projectRoot, config, addContext, noOpinion, recordMetric, emberdoorInitialised } from '../lib/emberdoor.mjs';
import { cardFor } from '../lib/lateral.mjs';
import { folderNote } from '../lib/state-folder-rules.mjs';
import { mainCheckout, startIds } from '../lib/orchestration/stops.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
if (!emberdoorInitialised(root)) noOpinion();
// M101: one line per dispatch, so that `emberdoor orchestration report` can tell a subagent that never
// came back from one that was never sent. Ids and the agent's name only.
if (input.agent_type && config(root).enforcement !== 'off') {
  const kept = mainCheckout(root);
  recordMetric(emberdoorInitialised(kept) ? kept : root, { kind: 'subagent_start', agent: input.agent_type, ...startIds(input) });
}

const card = cardFor(input.agent_type, { lateralEnabled: config(root).lateral?.enabled === true });
// Said to every agent, and only in a project whose state folder has an earlier name.
const text = [folderNote(root), card].filter(Boolean).join('\n\n');
if (!text) noOpinion();
addContext('SubagentStart', text);
