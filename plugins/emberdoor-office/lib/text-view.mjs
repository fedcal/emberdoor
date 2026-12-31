/** The office as plain text: the same state as any other view, for a terminal and for a screen reader. */
import { MAIN } from './office.mjs';

const LOBBY = 'lobby';
/** A room is the plugin an agent comes from; Claude Code's own agents have no plugin in their name. */
export const roomOf = (agent) => {
  if (agent.id === MAIN) return 'session';
  const cut = agent.type?.indexOf(':') ?? -1;
  return cut > 0 ? agent.type.slice(0, cut) : LOBBY;
};
export const nameOf = (agent) => (agent.id === MAIN ? 'main conversation' : agent.type?.slice(agent.type.indexOf(':') + 1) ?? `agent ${agent.id}`);

const DOING = { active: 'at work', tool: 'using a tool', idle: 'idle', ended: 'ended', known: 'heard of', unknown: 'unknown' };
const WAITS = { permission: 'waiting for a permission', input: 'waiting for an answer' };
const OUTCOMES = { failed: 'failed', limit: 'stopped by a limit', 'sign-in': 'stopped, a sign-in is needed', refused: 'refused' };

export function stateOf(agent) {
  if (agent.shown === 'waiting') return WAITS[agent.waitingFor] ?? 'waiting';
  if (agent.shown === 'unknown') return agent.before === 'unknown' ? 'unknown' : `unknown, was ${DOING[agent.before]}`;
  const trouble = agent.trouble && !agent.outcome ? `, the last call ${agent.trouble === 'failed' ? 'failed' : 'was refused'}` : '';
  return DOING[agent.shown] + (Object.hasOwn(OUTCOMES, agent.outcome ?? '') ? `, ${OUTCOMES[agent.outcome]}` : trouble);
}

export function lasting(ms) {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} min ${seconds % 60} s` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
export const timeOf = (agent, now) => (agent.since ? lasting((agent.endedAt ? Date.parse(agent.endedAt) : now) - Date.parse(agent.since)) : 'start not seen');
/** How long the call it is in has lasted, or how long the last one took. Empty when neither was said. */
export function doingOf(agent, now) {
  if (agent.tool && agent.calledAt) return `for ${lasting(now - Date.parse(agent.calledAt))}`;
  return agent.tookMs === null || agent.tookMs === undefined ? '' : `last call ${lasting(agent.tookMs)}`;
}

function table(rows) {
  const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => row[i].length)));
  return rows.map((row) => `  ${row.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd()}`);
}

export const lastHeard = (session) => Math.max(...session.agents.map((a) => Date.parse(a.heardAt)));

/** One block for each session, the most recent first. */
export function sessionLines(session, now) {
  const rows = session.agents.map((a) => [roomOf(a), nameOf(a), stateOf(a), a.tool ? `(${a.tool})` : '', timeOf(a, now)]);
  return [`Session ${session.id}${session.project ? `, project ${session.project}` : ''}, last news ${lasting(now - lastHeard(session))} ago`, ...table(rows)];
}
