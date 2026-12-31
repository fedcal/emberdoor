#!/usr/bin/env node
/**
 * PostToolUse and PostToolUseFailure — a call that a gate had asked about ran: write `gate_decision
 * approved` (M100). It runs in the background, prints nothing and never blocks. It stores ids and names
 * only. lib/gate-decisions.mjs says what this proves and what it does not.
 */
import { readHookInput, projectRoot, emberdoorInitialised, noOpinion } from '../lib/emberdoor.mjs';
import { recordRan } from '../lib/gate-decisions.mjs';

const input = await readHookInput();
if (typeof input.tool_use_id !== 'string' || !input.tool_use_id || typeof input.tool_name !== 'string') noOpinion();
// A command can leave the folder where the gate asked: the project of the session is tried as well.
const places = [input.cwd, process.env.CLAUDE_PROJECT_DIR].filter((d) => typeof d === 'string' && d);
for (const root of new Set(places.map((d) => projectRoot(d)))) {
  try {
    if (emberdoorInitialised(root) && recordRan(root, input.tool_use_id, input.tool_name)) break;
  } catch { /* a record must never break a session */ }
}
noOpinion();
