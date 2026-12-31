#!/usr/bin/env node
/**
 * PermissionDenied — record that the auto-mode classifier denied a tool call (M100, #222).
 *
 * Claude Code runs this event ONLY when the classifier denies a call. It does not run when a person
 * denies a permission dialog, when a PreToolUse hook blocks, or when a `deny` rule matches
 * (https://code.claude.com/docs/en/hooks, "PermissionDenied"). So this records one half of
 * `gate_decision`: `denied`, decided by the classifier, joined to the gate's `gate_escalated`
 * event by `toolUseId`. For a question that a person answered, lib/gate-decisions.mjs records whether
 * the call ran.
 *
 * Record-only: it prints nothing (no `retry`), never blocks, and never stores the command, the
 * description, a path or the reason text. `reasonClass` is a fixed value (M100 review F9): a slug
 * for a category this file knows, `other` for any other reason; the payload's text never reaches
 * the log. A payload that is not a PermissionDenied event with a tool name (empty, invalid JSON,
 * `null`, an array) records nothing. Silent before `emberdoor init`.
 */
import { readHookInput, projectRoot, emberdoorInitialised, recordMetric, noOpinion } from '../lib/emberdoor.mjs';

// The categories documented for the event (https://code.claude.com/docs/en/hooks, the
// PermissionDenied example). Exact match only; extend from a live capture, never from input.
const REASON_CLASSES = Object.freeze({ '[Irreversible Local Destruction]': 'irreversible-local-destruction' });

const input = await readHookInput();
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
