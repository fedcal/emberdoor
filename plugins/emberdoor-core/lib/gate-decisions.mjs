/**
 * What followed a gate's question (ROADMAP M100). Claude Code tells no hook how a person answered. What a
 * hook can see is whether the call ran: `PostToolUse` or `PostToolUseFailure` arrives for a call that
 * started, and neither for one that was refused (https://code.claude.com/docs/en/hooks, read 2026-12-31).
 *
 *   approved   a call with the id of a question ran
 *   denied     the session ended and no run of that call was seen
 *
 * `basis` says which of the two was observed, and `decidedBy` is `not-recorded`: it may have been a person,
 * a permission rule or a headless run. A call still running when the session ends is written as denied.
 */
import { idText, recordMetric } from './emberdoor.mjs';
import { readEvents } from './usage.mjs';

/** The questions with no decision yet, one for each call. */
export function openQuestions(events) {
  const decided = new Set(events.filter((e) => e.kind === 'gate_decision').map((e) => e.toolUseId));
  const open = new Map();
  for (const e of events) if (e.kind === 'gate_escalated' && e.toolUseId && !['none', 'other'].includes(e.toolUseId) && !decided.has(e.toolUseId)) open.set(e.toolUseId, e);
  return [...open.values()];
}

/** The write gate's question names no tool: a call that never ran then has none here. */
const write = (root, question, decision, basis) => recordMetric(root, {
  kind: 'gate_decision', decision, basis, decidedBy: 'not-recorded', gate: question.gate, ...(question.tool ? { tool: question.tool } : {}),
  toolUseId: question.toolUseId, session: question.session, agentType: question.agentType,
});

/** Writes `approved` for the call `toolUseId` when a gate asked about it; says whether it did. */
export function recordRan(root, toolUseId, tool) {
  const question = openQuestions(readEvents(root)).find((q) => q.toolUseId === idText(toolUseId));
  if (question) write(root, { ...question, tool }, 'approved', 'the-call-ran');
  return Boolean(question);
}

/** Writes `denied` for every question of a session that ended with no run of its call. */
export function recordNeverRan(root, session) {
  const id = idText(session);
  for (const q of openQuestions(readEvents(root))) if (q.session === id) write(root, q, 'denied', 'the-call-never-ran');
}
