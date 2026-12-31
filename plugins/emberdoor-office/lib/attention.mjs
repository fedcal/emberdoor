/**
 * Who needs the person: an agent that has waited for an answer longer than the limit, and a turn that ended
 * after longer than the limit or badly. A plain function over the office, so each thing is told once, and the
 * sentence is always one of these three, with names and identifiers only.
 */
import { MAIN } from './office.mjs';
import { nameOf } from './text-view.mjs';

export const AFTER_SECONDS = 60;
/** A question older than this is from a session that nobody closed, not news. */
const STALE_MS = 3_600_000;
const HOURS = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/;
const SHORT = 8;

/** The minutes of the day in "22:00-07:00", or null when it is not written so. */
export function readHours(text) {
  const found = HOURS.exec(typeof text === 'string' ? text : '');
  if (!found) return null;
  const [from, to] = [Number(found[1]) * 60 + Number(found[2]), Number(found[3]) * 60 + Number(found[4])];
  return from === to ? null : { from, to };
}
/** `minute` is counted from midnight, in the time of this computer. The hours may go over midnight. */
export function isQuiet(hours, minute) {
  if (!hours) return false;
  return hours.from < hours.to ? minute >= hours.from && minute < hours.to : minute >= hours.from || minute < hours.to;
}

const secondsOf = (ms) => `${Math.floor(ms / 1000)} s`;
const idOf = (id) => id.slice(0, SHORT);

function waiting(session, agent, now, afterMs) {
  if (agent.shown !== 'waiting' || !agent.askedAt) return [];
  const waited = now - Date.parse(agent.askedAt);
  if (waited <= afterMs || waited > STALE_MS) return [];
  const who = agent.id === MAIN ? 'The main conversation' : `${nameOf(agent)} (agent ${idOf(agent.id)})`;
  return [{ key: `${session.id}/${agent.id}/waits/${agent.askedAt}`, kind: 'waits', text: `${who} has waited for you for ${secondsOf(waited)}, in session ${idOf(session.id)}.` }];
}

function finished(session, main, from, afterMs) {
  if (!main?.stoppedAt || !main.turnAt || main.shown !== 'idle' || Date.parse(main.stoppedAt) < from) return [];
  const took = Date.parse(main.stoppedAt) - Date.parse(main.turnAt);
  if (took < 0 || (took <= afterMs && !main.outcome)) return [];
  const how = main.outcome ? `stopped (${main.outcome})` : `finished after ${secondsOf(took)}`;
  return [{ key: `${session.id}/ends/${main.stoppedAt}`, kind: 'ends', text: `Session ${idOf(session.id)} ${how}.` }];
}

/**
 * What there is to tell now: `sessions` from `view()`, `told` the keys already told, `from` when the telling
 * began, in milliseconds. Returns `[{ key, kind, text }]`.
 */
export function attention(sessions, now, { told = new Set(), from = 0, afterMs = AFTER_SECONDS * 1000 } = {}) {
  return sessions.flatMap((s) => [...s.agents.flatMap((a) => waiting(s, a, now, afterMs)), ...finished(s, s.agents.find((a) => a.id === MAIN), from, afterMs)])
    .filter(({ key }) => !told.has(key));
}

/** How many wait for the person at this moment, for a status line. */
export const waitingNow = (sessions, now) => sessions.flatMap((s) => s.agents).filter((a) => a.shown === 'waiting' && now - Date.parse(a.askedAt ?? a.heardAt) <= STALE_MS).length;
