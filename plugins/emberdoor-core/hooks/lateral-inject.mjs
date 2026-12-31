#!/usr/bin/env node
/**
 * SubagentStart — inject the "Scan wide, strike narrow" Card (ROADMAP §4.1, decision D3, M14).
 *
 * No protocol text unless `.emberdoor/config.json` sets `lateral.enabled: true`, so a project that
 * has not opted in sends an agent none at all; none either before `emberdoor init`, for agents
 * outside data/lateral-pilot.json, and on any failure to read the Card (fail to "no protocol",
 * never to a half-sent one). Two other texts can be sent, each on its own: the project's state folder,
 * when it has an earlier name than the one the instructions use (lib/state-folder-rules.mjs), and the
 * lines for this agent from the industry packs the project chose (lib/lenses.mjs, M132).
 *
 * Claude Code skips the `additionalContext` of a SubagentStart hook for an agent that runs with
 * an isolated context (ROADMAP §4.1 spike answer 1, from a static read, not yet observed live).
 * Such an agent works as it always did; `emberdoor doctor` cannot see that, the eval will.
 */
import { readHookInput, projectRoot, config, addContext, noOpinion, emberdoorInitialised } from '../lib/emberdoor.mjs';
import { cardFor } from '../lib/lateral.mjs';
import { lensFor } from '../lib/lenses.mjs';
import { folderNote } from '../lib/state-folder-rules.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
if (!emberdoorInitialised(root)) noOpinion();

const cfg = config(root);
const card = cardFor(input.agent_type, { lateralEnabled: cfg.lateral?.enabled === true });
// Said to every agent, and only in a project whose state folder has an earlier name.
const text = [folderNote(root), card, lensFor(root, cfg, input.agent_type)].filter(Boolean).join('\n\n');
if (!text) noOpinion();
addContext('SubagentStart', text);
