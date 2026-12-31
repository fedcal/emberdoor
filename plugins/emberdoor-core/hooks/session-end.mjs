#!/usr/bin/env node
/**
 * SessionEnd — record one telemetry line. All SessionEnd hooks share a 1.5s
 * budget, so this does the minimum and never touches the network.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readHookInput, projectRoot, paths, recordMetric, config, estimateTokens, noOpinion } from '../lib/emberdoor.mjs';
import { readEvents, summarizeUsage, budgetWarnings } from '../lib/usage.mjs';
import { recordNoRunSeen } from '../lib/gate-decisions.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
if (!fs.existsSync(paths(root).base)) noOpinion();

// Token budgets are warn-only: no hook is verified to stop a running wave (ROADMAP §4.12 question 9).
// The warning is a field on this event, not a third event kind.
let warnings = [];
try {
  const budgets = config(root).tokenBudgets;
  if (Object.keys(budgets).length) {
    const estimate = (name) => dirTokens(path.join(paths(root).blackboard, name));
    warnings = budgetWarnings(budgets, summarizeUsage(readEvents(root)), estimate);
  }
} catch { /* a budget check must never break session end */ }
for (const w of warnings) {
  process.stderr.write(`Emberdoor: ${w.scope} "${w.budget}" used ${w.used} tokens of its ${w.limit} budget (${w.basis}).\n`);
}

// The SessionEnd payload field is `reason` (clear|resume|logout|prompt_input_exit|other).
// `end_reason` is not a field Claude Code has ever sent, so reading it recorded "other" on
// every session ever and threw the real value away. It is kept only as a second choice so
// the hook keeps working if a caller (or an older contract test) still sends the old name.
// Only a documented value is stored: the log holds ids, never text (M100 re-review N5).
const REASONS = ['clear', 'resume', 'logout', 'prompt_input_exit', 'other'];
const sent = input.reason || input.end_reason;
recordMetric(root, {
  kind: 'session_end', reason: REASONS.includes(sent) ? sent : 'other', session: input.session_id,
  ...(warnings.length ? { budgetWarnings: warnings } : {}),
});

// The questions of this session with no run of their call seen (M100).
try { if (typeof input.session_id === 'string' && input.session_id) recordNoRunSeen(root, input.session_id); } catch { /* a record must never break session end */ }

function dirTokens(dir) {
  let total = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    total += e.isDirectory() ? dirTokens(f) : estimateTokens(fs.readFileSync(f, 'utf8'));
  }
  return total;
}
noOpinion();
