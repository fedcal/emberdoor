#!/usr/bin/env node
/**
 * Proof, inside a run with nobody present, that the gates of emberdoor-core are on (ROADMAP M136).
 *
 * The launcher registers this in the settings it passes (lib/unattended/launch.mjs), never hooks/hooks.json: it must run
 * when the plugin does not. What it waits for is a sign that only the plugin's own hooks write, in the person's folder.
 *
 *  - SessionStart: the command line of a run holds no prompt. This hook gives it, once hooks/session-start.mjs of the
 *    plugin has signed for this run. The vendor documents `initialUserMessage` for `claude -p`. So where the plugin is
 *    off or not installed, or no hook of ours may run, the session has nothing to do.
 *  - PreToolUse, for the tools that a gate of the plugin sees: refused, and the run ends, unless that gate signs for this
 *    very call. Hooks of one event run side by side, so this waits for it.
 *
 * EMBERDOOR_RUN_WAIT_MS makes the wait shorter, never longer: a shorter one can only refuse.
 */
import { decide, emit, failClosed, failClosedOnCrash, gatePolicy, noOpinion, payloadCwd, readGateInput } from '../lib/emberdoor.mjs';
import { promptOf } from '../lib/unattended/launch.mjs';
import { presenceOf } from '../lib/unattended/presence.mjs';
import { PLUGIN, PROMPT, readRun, sign, signed, updateRun } from '../lib/unattended/store.mjs';

const LONGEST_MS = 40_000;
const LOOK_MS = 50;
const asked = Number(process.env.EMBERDOOR_RUN_WAIT_MS);
const limit = asked > 0 ? Math.min(asked, LONGEST_MS) : LONGEST_MS;

failClosedOnCrash('run-proof');
const { input, problem } = await readGateInput();
const { run } = presenceOf();
const root = gatePolicy(payloadCwd(input))?.root;
// Neither a run nor a project of ours: nothing to prove.
if (!root && !run) noOpinion();
const record = root && run && readRun(root, run);
const starting = input?.hook_event_name === 'SessionStart';
const unreadable = problem ?? (starting || typeof input?.tool_name === 'string' ? null : 'tool_name is missing');
if (unreadable) failClosed(root, 'run-proof', unreadable, input);

async function answered(what) {
  for (const from = Date.now(); Date.now() - from < limit;) {
    if (signed(root, run, what)) return true;
    await new Promise((r) => setTimeout(r, LOOK_MS));
  }
  return signed(root, run, what);
}
function refuse(why) {
  if (record && !record.endedAt && !readRun(root, run)?.stopped) updateRun(root, { ...record, stopped: why });
  if (starting) noOpinion();
  decide('PreToolUse', 'deny', `Emberdoor: ${why}, so nothing is done and this run ends.`);
}

if (!record || record.endedAt || record.stopped) refuse('no run of that name is under way in this project on this computer');
if (starting) {
  if (!(await answered(PLUGIN))) refuse('emberdoor-core did not answer when the session started');
  sign(root, run, PROMPT);
  emit({ hookSpecificOutput: { hookEventName: 'SessionStart', initialUserMessage: promptOf(record.sheet) } });
}
if (!input.tool_use_id || !(await answered(String(input.tool_use_id)))) refuse(`the gate of emberdoor-core did not answer for ${String(input.tool_name).slice(0, 100)}`);
noOpinion();
