#!/usr/bin/env node
/**
 * PermissionDenied, PostToolUse, PostToolUseFailure — what became of a call that needed a permission (M100, #222).
 *
 * PostToolUse and PostToolUseFailure: a call that a gate had asked about ran, so `approved` is written, in the
 * background. lib/gate-decisions.mjs says what this proves and what it does not.
 *
 * PermissionDenied: the auto-mode classifier denied the call.
 * Claude Code runs this event ONLY when the classifier denies a call. It does not run when a person
 * denies a permission dialog, when a PreToolUse hook blocks, or when a `deny` rule matches
 * (https://code.claude.com/docs/en/hooks, "PermissionDenied"). So this records one half of
 * `gate_decision`: `denied`, decided by the classifier, joined to the gate's `gate_escalated`
 * event by `toolUseId`.
 *
 * Record-only: it prints nothing (no `retry`), never blocks, and never stores the command, the
 * description, a path or the reason text. `reasonClass` is a fixed value (M100 review F9): a slug
 * for a category this file knows, `other` for any other reason; the payload's text never reaches
 * the log. A payload that is not a PermissionDenied event with a tool name (empty, invalid JSON,
 * `null`, an array) records nothing. Silent before `emberdoor init`.
 */
import { readHookInput, projectRoot, emberdoorInitialised, recordMetric, noOpinion } from '../lib/emberdoor.mjs';
import { recordRan } from '../lib/gate-decisions.mjs';

// The categories documented for the event (https://code.claude.com/docs/en/hooks, the
// PermissionDenied example). Exact match only; extend from a live capture, never from input.
const REASON_CLASSES = Object.freeze({ '[Irreversible Local Destruction]': 'irreversible-local-destruction' });

const RAN = new Set(['PostToolUse', 'PostToolUseFailure']);

const input = await readHookInput();
if (RAN.has(input.hook_event_name) && typeof input.tool_name === 'string' && typeof input.tool_use_id === 'string' && input.tool_use_id) {
  // A command can leave the folder where the gate asked: the project of the session is tried as well.
  const places = [input.cwd, process.env.CLAUDE_PROJECT_DIR].filter((d) => typeof d === 'string' && d);
  for (const place of new Set(places.map((d) => projectRoot(d)))) {
    try {
      if (emberdoorInitialised(place) && recordRan(place, input.tool_use_id, input.tool_name)) break;
    } catch { /* a record must never break a session */ }
  }
}
if (input.hook_event_name !== 'PermissionDenied' || typeof input.tool_name !== 'string' || !input.tool_name) noOpinion();
const root = projectRoot(typeof input.cwd === 'string' && input.cwd ? input.cwd : undefined);
if (!emberdoorInitialised(root)) noOpinion();

const reasonClass = typeof input.reason === 'string' ? (Object.hasOwn(REASON_CLASSES, input.reason) ? REASON_CLASSES[input.reason] : 'other') : undefined;
recordMetric(root, {
  kind: 'gate_decision',
  decision: 'denied',
  decidedBy: 'auto-mode-classifier',
  tool: input.tool_name, // recordMetric keeps an id and stores anything else as `other`
  ...(reasonClass ? { reasonClass } : {}),
});
noOpinion();
