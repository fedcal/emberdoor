/**
 * One thing that happened in a session, as the office knows it. The table is in references/event-format.md.
 * Every reader of the record uses this file and lib/office.mjs: there is one format and one way to read it.
 *
 * It holds names, times and results. It has no place for a text of the conversation, a path or what a tool
 * was given, so none can be shown by mistake.
 */
export const VERSION = 1;

/** What happened and to whom, then the version, the project and how something waits or ended. */
const RECORDED = ['ts', 'event', 'session_id', 'agent_id', 'agent_type', 'tool_name', 'tool_use_id', 'duration_ms', 'task_id'];
const ADDED = ['v', 'project', 'parent_agent_id', 'outcome', 'waiting_for'];
export const FIELDS = Object.freeze([...RECORDED, ...ADDED]);

/** The names of documented hooks, and two that are not hooks: a call goes on, and a question no longer waits. */
export const EVENTS = Object.freeze([
  'SessionStart', 'SubagentStart', 'SubagentStop', 'PreToolUse', 'PostToolUse', 'TaskCreated', 'TaskCompleted', 'Stop',
  'UserPromptSubmit', 'PostToolUseFailure', 'PermissionRequest', 'PermissionDenied', 'StopFailure', 'SessionEnd', 'PostToolBatch', 'ToolProgress', 'PermissionWithdrawn',
]);
export const OUTCOMES = Object.freeze(['completed', 'failed', 'stopped', 'limit', 'budget', 'turns', 'sign-in', 'crashed', 'refused']);
export const WAITS = Object.freeze(['permission', 'input']);

/** A name, never a sentence: this is what keeps prose out of a field that holds a name. */
const NAME = /^[A-Za-z0-9._:/[\]@-]{1,128}$/;
/** Nor a place on disk: from the root, from the home folder or from a drive. */
const PLACE = /^(?:[/~]|[A-Za-z]:)/;
export const isName = (value) => typeof value === 'string' && NAME.test(value) && !PLACE.test(value);
/** As `toISOString` writes it, the seconds and their fraction optional, with a zone. */
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)$/;
/** A project is a mark that says "the same one", not a path. */
const CHECKS = {
  agent_id: isName, agent_type: isName, tool_name: isName, tool_use_id: isName, task_id: isName, parent_agent_id: isName,
  project: (value) => isName(value) && !value.includes('/'),
  duration_ms: (value) => Number.isFinite(value) && value >= 0,
  outcome: (value) => OUTCOMES.includes(value),
  waiting_for: (value) => WAITS.includes(value),
};
const ABOUT_AN_AGENT = ['SubagentStart', 'SubagentStop'];

/** The event in `raw`, with known fields only, or null when it is not one this version can understand. */
export function readEvent(raw) {
  if (raw === null || typeof raw !== 'object' || (raw.v ?? VERSION) !== VERSION) return null;
  if (!EVENTS.includes(raw.event) || !isName(raw.session_id) || typeof raw.ts !== 'string' || !TIME.test(raw.ts) || Number.isNaN(Date.parse(raw.ts))) return null;
  if (ABOUT_AN_AGENT.includes(raw.event) && !isName(raw.agent_id)) return null;
  // Claude Code ends agents of its own, such as the one that suggests a prompt, with an empty type.
  if (raw.event === 'SubagentStop' && raw.agent_type === '') return null;
  const kept = Object.entries(CHECKS).filter(([name, fits]) => fits(raw[name])).map(([name]) => [name, raw[name]]);
  return Object.freeze({ v: VERSION, ts: raw.ts, event: raw.event, session_id: raw.session_id, ...Object.fromEntries(kept) });
}

const parse = (line) => { try { return JSON.parse(line); } catch { return null; } };

/** The events of a record, one JSON object a line, and how many lines could not be used. */
export function readRecord(text) {
  const read = text.split('\n').filter((line) => line.trim() !== '').map((line) => readEvent(parse(line)));
  const events = read.filter(Boolean);
  return { events, unread: read.length - events.length };
}
