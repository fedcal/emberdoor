/**
 * Who is in the office and what is known of each: a plain function from events to a state, so the same
 * record always gives the same office. Nothing is drawn here and nothing is guessed.
 *
 * Silence is no news. An agent is `active` or in a `tool` because an event said so, at a time that is kept;
 * when nothing more is heard, `view` shows it as `unknown`, with what it was doing before.
 */
export const QUIET_AFTER_MS = 60_000;
export const MAIN = 'main';
const MOST_SESSIONS = 100;
const MOST_AGENTS = 500;

export const emptyOffice = () => Object.freeze({ sessions: Object.freeze({}) });

const newcomer = (id) => ({ id, type: null, parent: null, since: null, endedAt: null, heardAt: null, state: 'known', calls: {}, waitingFor: null, waitingTool: null, outcome: null, runs: 0, trouble: null, calledAt: null, tookMs: null, askedAt: null, turnAt: null, stoppedAt: null });
const without = (calls, id) => Object.fromEntries(Object.entries(calls).filter(([key]) => key !== id));
const working = (calls) => ({ calls, state: Object.keys(calls).length > 0 ? 'tool' : 'active', waitingFor: null });
const over = (state) => (agent, event) => ({ state, calls: {}, calledAt: null, waitingFor: null, outcome: event.outcome ?? null, endedAt: state === 'ended' ? event.ts : null, stoppedAt: event.ts });

function begin(agent, event) {
  // Told twice of the same start, the agent has still started once; after an end it has been called again.
  const same = agent.runs > 0 && agent.state !== 'ended';
  return { ...working(agent.calls), since: same ? agent.since : event.ts, runs: same ? agent.runs : agent.runs + 1, parent: event.parent_agent_id ?? agent.parent, outcome: null, endedAt: null, trouble: null };
}
/** A question names its tool and not its call, so only the return of that tool, or the end of the batch, answers it. */
const goesOn = (agent, event, calls) => (agent.state === 'waiting' && agent.waitingTool !== null && (event.event === 'PreToolUse' || event.tool_name !== agent.waitingTool) ? { calls } : working(calls));
const call = (agent, event) => ({ ...goesOn(agent, event, { ...agent.calls, [event.tool_use_id ?? event.tool_name ?? '']: event.tool_name ?? null }), calledAt: event.ts, trouble: null });
/** `trouble` is how the last call ended when it did not go well. The next call takes it away. */
const returned = (trouble) => (agent, event) => ({ ...goesOn(agent, event, without(agent.calls, event.tool_use_id ?? event.tool_name ?? '')), trouble, tookMs: event.duration_ms ?? null });

/** What each event changes in the agent it is about. An event that is not here is only a sign of life. */
const CHANGES = {
  SessionStart: () => ({ state: 'idle' }),
  UserPromptSubmit: (agent, event) => ({ ...working(agent.calls), outcome: null, trouble: null, turnAt: event.ts, stoppedAt: null }),
  SubagentStart: begin,
  PreToolUse: call,
  PostToolUse: returned(null),
  PostToolUseFailure: returned('failed'),
  PermissionDenied: returned('refused'),
  // A call that a gate or a person refused has no event of its own: the end of the batch is what closes it.
  PostToolBatch: (agent) => (agent.state === 'ended' ? {} : working({})),
  PermissionWithdrawn: (agent) => (agent.state === 'waiting' ? working(agent.calls) : {}),
  // `askedAt` is the first question still open; `turnAt` and `stoppedAt` are the last turn of the main conversation.
  PermissionRequest: (agent, event) => ({ state: 'waiting', askedAt: agent.state === 'waiting' ? agent.askedAt : event.ts, waitingFor: event.waiting_for ?? 'permission', waitingTool: event.tool_name ?? null }),
  SubagentStop: over('ended'),
  Stop: over('idle'),
  StopFailure: over('idle'),
  SessionEnd: over('ended'),
};

/** Keeps at most `most`, letting go of the ones that ended first, then of the oldest. */
function makeRoom(entries, most, isOver) {
  if (entries.length <= most) return entries;
  const leaving = new Set([...entries.filter(([, v]) => isOver(v)), ...entries.filter(([, v]) => !isOver(v))].slice(0, entries.length - most).map(([key]) => key));
  return entries.filter(([key]) => !leaving.has(key));
}
/** Names come from outside: `constructor` is one, and must not find what every object has. */
const own = (entries, key) => (Object.hasOwn(entries, key) ? entries[key] : undefined);
const latest = (one, other) => (one && Date.parse(one) > Date.parse(other) ? one : other);

/** The office after one event made by `readEvent`. */
export function apply(office, event) {
  const session = own(office.sessions, event.session_id) ?? { id: event.session_id, project: null, agents: { [MAIN]: { ...newcomer(MAIN), since: event.ts, heardAt: event.ts } } };
  const id = event.agent_id ?? MAIN;
  const agent = own(session.agents, id) ?? newcomer(id);
  const changed = { ...agent, ...CHANGES[event.event]?.(agent, event), type: event.agent_type ?? agent.type, heardAt: latest(agent.heardAt, event.ts) };
  const everyone = Object.entries({ ...session.agents, [id]: changed });
  // With the session gone nobody will say how the others ended.
  const lost = (a) => (a.id === MAIN || a.state === 'ended' ? a : { ...a, state: 'unknown', calls: {}, waitingFor: null });
  const agents = event.event === 'SessionEnd' ? everyone.map(([key, a]) => [key, lost(a)]) : everyone;
  const next = { ...session, project: event.project ?? session.project, agents: Object.fromEntries(makeRoom(agents, MOST_AGENTS, (a) => a.state === 'ended')) };
  const sessions = Object.entries({ ...office.sessions, [session.id]: next });
  return Object.freeze({ sessions: Object.freeze(Object.fromEntries(makeRoom(sessions, MOST_SESSIONS, (s) => s.agents[MAIN]?.state === 'ended'))) });
}

function show({ calls, state, waitingTool, ...agent }, now, quietAfter) {
  const quiet = state !== 'ended' && now - Date.parse(agent.heardAt) >= quietAfter;
  const claimsWork = state === 'active' || state === 'tool';
  return { ...agent, shown: quiet && claimsWork ? 'unknown' : state, before: state, quiet, tool: (state === 'waiting' ? waitingTool : null) ?? Object.values(calls).find(Boolean) ?? null };
}

/** What can be said at the moment `now`, in milliseconds. After `quietAfter` without news, work is not claimed. */
export const view = (office, now, quietAfter = QUIET_AFTER_MS) => ({
  sessions: Object.values(office.sessions).map(({ id, project, agents }) => ({ id, project, agents: Object.values(agents).map((agent) => show(agent, now, quietAfter)) })),
});
