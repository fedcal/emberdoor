/**
 * What followed a gate's question (ROADMAP M100). Claude Code tells no hook how a person answered. What a
 * hook can see is whether the call ran: `PostToolUse` or `PostToolUseFailure` arrives for a call that
 * started, and neither for one that was refused (https://code.claude.com/docs/en/hooks, read 2026-12-31).
 *
 *   approved   a call with the id of a question ran
 *   unknown    the session ended and no run of that call was seen: refused, never answered, still running, or run
 *              while its question was too far back in the log to be found (TAIL_BYTES, or a log moved aside)
 *
 * Nothing here says `denied`: a call that is still running when the session ends looks the same as a refused
 * one. A run that is reported after the session ended writes `approved` with `corrects: "unknown"`, and that is
 * the answer. `decidedBy` is `not-recorded`: a person, a permission rule or a headless run. When two gates
 * asked about one call, each question gets its own decision.
 */
import { idText, metricsFiles, readableLog, recordMetric } from './emberdoor.mjs';
import { linesFromEnd } from './tail-lines.mjs';
import { readEvents } from './usage.mjs';

/**
 * How far back the question of a call is looked for: this runs after every call that a gate can ask about, and the
 * log can hold 5 MiB. About 1,000 events. A question further back, or in the log moved aside, gets no `approved` when its call runs, and
 * `unknown` at the end of the session.
 */
export const TAIL_BYTES = 256 * 1024;
const UNKNOWN = 'unknown';
const isId = (id) => Boolean(id) && !['none', 'other'].includes(id);

/** `{ question, decision }` for every question of `events`, one for each gate and call; `decision` is the last one, or null. */
export function questions(events) {
  const asked = new Map();
  for (const e of events) {
    if (!isId(e.toolUseId)) continue;
    if (e.kind === 'gate_escalated') {
      const key = `${e.toolUseId} ${e.gate}`;
      if (!asked.has(key)) asked.set(key, { question: e, decision: null });
    } else if (e.kind === 'gate_decision') {
      // The classifier names no gate: it answered for the call, so for every gate that asked about it.
      for (const [key, q] of asked) if (q.question.toolUseId === e.toolUseId && (!e.gate || e.gate === q.question.gate)) asked.set(key, { ...q, decision: e.decision });
    }
  }
  return [...asked.values()];
}

/** The write gate's question names no tool: one whose call was not seen to run has none here. */
const write = (root, question, fields) => recordMetric(root, {
  kind: 'gate_decision', ...fields, decidedBy: 'not-recorded', gate: question.gate, ...(question.tool ? { tool: question.tool } : {}),
  toolUseId: question.toolUseId, session: question.session, agentType: question.agentType,
});

/** The events about one call in the last TAIL_BYTES of the log, oldest first. */
function eventsOf(root, id) {
  const file = metricsFiles(root).find((f) => f.endsWith('events.jsonl'));
  const real = file && readableLog(root, file);
  if (!real) return [];
  const out = [];
  for (const line of linesFromEnd(real, { maxLines: Infinity, maxBytes: TAIL_BYTES })) {
    if (!line.includes(id)) continue;
    try { out.push(JSON.parse(line)); } catch { /* a line cut short holds no event */ }
  }
  return out.reverse().filter((e) => e?.toolUseId === id);
}

/** Writes `approved` for each gate that asked about the call `toolUseId`; says whether one did. */
export function recordRan(root, toolUseId, tool) {
  const id = idText(toolUseId);
  if (!isId(id)) return false;
  const all = questions(eventsOf(root, id));
  for (const { question, decision } of all) {
    if (decision !== null && decision !== UNKNOWN) continue;
    write(root, { ...question, tool }, { decision: 'approved', basis: 'the-call-ran', ...(decision ? { corrects: UNKNOWN } : {}) });
  }
  return all.length > 0;
}

/** Writes `unknown` for every question of a session that ended with no run of its call. */
export function recordNoRunSeen(root, session) {
  const id = idText(session);
  for (const { question, decision } of questions(readEvents(root))) {
    if (decision === null && question.session === id) write(root, question, { decision: UNKNOWN, basis: 'no-run-seen' });
  }
}
