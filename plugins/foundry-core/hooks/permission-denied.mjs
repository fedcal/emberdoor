#!/usr/bin/env node
/**
 * PermissionDenied — record that the auto-mode classifier denied a tool call (M100, #222).
 *
 * Claude Code runs this event ONLY when the classifier denies a call. It does not run when a person
 * denies a permission dialog, when a PreToolUse hook blocks, or when a `deny` rule matches
 * (https://code.claude.com/docs/en/hooks, "PermissionDenied"). So this records one half of
 * `gate_decision`: `denied`, decided by the classifier, joined to the gate's `gate_escalated`
 * event by `toolUseId`. An approval and a human denial are not observable by a hook and are not
 * recorded.
 *
 * Record-only: it prints nothing (no `retry`), never blocks, and never stores the command, the
 * description, a path or the free-text reason. Only a bracketed category such as
 * `[Irreversible Local Destruction]` is kept. Silent before `foundry init`.
 */
import { readHookInput, projectRoot, foundryInitialised, recordMetric, noOpinion } from '../lib/foundry.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
if (!foundryInitialised(root)) noOpinion();

const category = typeof input.reason === 'string' && /^\[[A-Za-z][\w ,/-]{0,59}\]$/.test(input.reason) ? input.reason : undefined;
recordMetric(root, {
  kind: 'gate_decision',
  decision: 'denied',
  decidedBy: 'auto-mode-classifier',
  tool: typeof input.tool_name === 'string' ? input.tool_name.replace(/[^\w:.\-]/g, '').slice(0, 80) : 'none',
  ...(category ? { reasonClass: category } : {}),
});
noOpinion();
