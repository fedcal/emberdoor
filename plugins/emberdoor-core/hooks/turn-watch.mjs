#!/usr/bin/env node
/**
 * PostToolBatch — once per turn, before the model is asked again (ROADMAP M101). It adds a note to
 * the context and never blocks: on this event a block would end the run.
 *
 * Contract:
 *  1. A subagent that used `orchestration.checkpointAt` (70% as shipped) of the turns its own file
 *     allows is told, once per start, to write down what it has as a `partial` handoff. It is told
 *     again two turns before the limit when it has written none since.
 *  2. A run whose context passed `orchestration.contextPressure.at` is told to write a handoff, once
 *     until the context is compacted. The refusal of the next step is hooks/step-gate.mjs, of a dispatch hooks/dispatch-gate.mjs.
 *  3. A file that an isolated subagent changed outside its worktree is reported with both paths, to
 *     the subagent, and kept for `emberdoor orchestration report`.
 *  4. How full the context of a subagent is, is recorded for the office as `context_pressure`, a number and no text, each
 *     time it moved by five points. The figure of the main session is the status line's.
 *  5. Nothing is said of a limit that is not declared or a context window the runtime does not name.
 *  6. A worktree with no state folder of its own, because the project does not commit it, is watched with the
 *     settings and the state of the main checkout.
 *  7. Silent before `emberdoor init` and under `enforcement: "off"`, and on any input it cannot read.
 */
import path from 'node:path';
import { addContext, config, emberdoorInitialised, noOpinion, oneLine, paths, readHookInput, recordMetric } from '../lib/emberdoor.mjs';
import { sessionDirName } from '../lib/read-ledger.mjs';
import { safeAppend } from '../lib/safe-write.mjs';
import { checkpointName, howToCheckpoint } from '../lib/orchestration/checkpoint.mjs';
import { ESCAPES_FILE, escapesOf } from '../lib/orchestration/escapes.mjs';
import { declaredTurns } from '../lib/orchestration/run.mjs';
import { orchestrationSettings } from '../lib/orchestration/settings.mjs';
import { mainCheckout, startIds } from '../lib/orchestration/stops.mjs';
import { currentRun, keepRun, pressureOf, stateHome, windowOf } from '../lib/orchestration/watch.mjs';

const LAST_TURNS = 2;
/** A figure is recorded again when it moved by this many points: a run has hundreds of turns. */
const STEP = 5;

/** `{ notes, told }` for the turns `run` used of `max`. */
function turnNote(run, max, at, handoff) {
  const told = run.told.start === run.starts ? run.told : { ...run.told, start: run.starts, turns: 0, handoffs: run.handoffs };
  const atShare = Math.ceil(max * at);
  const late = max - LAST_TURNS;
  const due = run.turns >= atShare && !told.turns ? 'share' : run.turns >= late && told.turns < late && run.handoffs === told.handoffs ? 'late' : null;
  if (!due) return { notes: [], told };
  return {
    notes: [`Emberdoor: ${run.turns} of the ${max} turns this subagent has are used, and at the limit it is stopped without a word. Write down what you have now. ${handoff}`],
    told: { ...told, turns: run.turns, handoffs: run.handoffs },
  };
}

/** The project the session is in: an isolated subagent has a checkout of its own, which nobody reads afterwards. */
const projectOf = (root) => [mainCheckout(root)].filter(emberdoorInitialised)[0] ?? root;

const input = await readHookInput();
const HANDOFF = `${howToCheckpoint(checkpointName(input))} Commit what is worth keeping. Then go on.`;
const root = stateHome(input.cwd);
if (!root || !sessionDirName(input.session_id)) noOpinion();
const cfg = config(root);
if (cfg.enforcement === 'off') noOpinion();

const notes = [];
const settings = orchestrationSettings(cfg);
try {
  const run = currentRun(root, input);
  if (run) {
    let told = run.told;
    const max = input.agent_id ? declaredTurns(input.agent_type, { root }) : null;
    if (max !== null) {
      const turns = turnNote(run, max, settings.checkpointAt, HANDOFF);
      notes.push(...turns.notes);
      told = turns.told;
      if (turns.notes.length) recordMetric(root, { kind: 'checkpoint_asked', agent: input.agent_type, ...startIds(input), turns: run.turns, maxTurns: max });
    }
    const { at, checkpoint } = settings.contextPressure;
    const pressure = pressureOf(run, windowOf(input), at);
    if (pressure.under && !pressure.checkpointed && checkpoint !== 'off' && !told.pressure) {
      notes.push(`Emberdoor: the context is ${Math.round(pressure.share * 100)}% full, and it is compacted when it is full. ${HANDOFF}${checkpoint === 'required' ? ' Until then the next step is refused.' : ''}`);
      told = { ...told, pressure: true };
    } else if (pressure.measured && !pressure.under) told = { ...told, pressure: false };
    // The office shows it for each agent. The figure of the main session is written by the status line.
    const percent = pressure.measured ? Math.min(100, Math.round(pressure.share * 100)) : null;
    if (input.agent_id && percent !== null && !(Math.abs(percent - told.percent) < STEP)) {
      recordMetric(projectOf(root), { kind: 'context_pressure', agent: input.agent_type, ...startIds(input), percent });
      told = { ...told, percent };
    }
    keepRun(root, input, { ...run, told });
  }
} catch { /* what cannot be measured is not said */ }

try {
  const found = escapesOf({ agentId: input.agent_id, cwd: input.cwd, calls: input.tool_calls });
  if (found) {
    const at = projectOf(root);
    const file = path.join(paths(at).scratch, sessionDirName(input.session_id), ESCAPES_FILE);
    for (const f of found.files) safeAppend(at, file, `${JSON.stringify({ agent: input.agent_type, agentId: input.agent_id, worktree: found.worktree, file: f })}\n`);
    recordMetric(at, { kind: 'worktree_escape', agent: input.agent_type, ...startIds(input), files: found.files.length });
    notes.push(`Emberdoor: this subagent has a worktree of its own, ${oneLine(found.worktree)}, and changed files outside it:\n${found.files.map((f) => `- ${oneLine(f)}`).join('\n')}\nIf that was not asked for, put them back as they were and make the change in the worktree. Name these files in your report either way.`);
  }
} catch { /* a report that cannot be made must not stop the run */ }

if (!notes.length) noOpinion();
addContext('PostToolBatch', notes.join('\n\n'));
