/**
 * What the person is told: an agent asked and nothing was heard of it since for longer than the limit, a turn
 * ended after longer than the limit or badly, a token budget was passed. Plain functions, so each thing is told
 * once, and the sentence is always one of these, with names, identifiers and numbers only.
 *
 * Nobody reports that the person answered, so no sentence says that an agent waits.
 */
import { readRecord } from './office-event.mjs';
import { MAIN } from './office.mjs';
import { budgetSentence } from './panel-text.mjs';
import { clockOf, nameOf } from './text-view.mjs';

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

const isOpen = (agent, now) => agent.before === 'asked' && now - Date.parse(agent.askedAt) <= STALE_MS;

function asked(session, agent, now, afterMs) {
  if (!isOpen(agent, now) || now - Date.parse(agent.askedAt) <= afterMs) return [];
  const who = agent.id === MAIN ? 'The main conversation' : `${nameOf(agent)} (agent ${idOf(agent.id)})`;
  return [{ key: `${session.id}/${agent.id}/asked/${agent.askedAt}`, kind: 'asked', text: `${who} asked you at ${clockOf(agent.askedAt)}, in session ${idOf(session.id)}. No news of it since.` }];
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
  return sessions.flatMap((s) => [...s.agents.flatMap((a) => asked(s, a, now, afterMs)), ...finished(s, s.agents.find((a) => a.id === MAIN), from, afterMs)])
    .filter(({ key }) => !told.has(key));
}

/** The budgets that Emberdoor found passed at the end of a session, from the metrics of `readMetrics`. */
export function budgetNotices(metrics, { told = new Set(), from = 0 } = {}) {
  return metrics.filter((m) => m.what === 'budget' && Date.parse(m.ts) >= from)
    .flatMap((m) => m.passed.map((b, i) => ({ key: `${m.ts}/budget/${i}`, kind: 'budget', text: `${budgetSentence(b)}, said at the end of ${m.session ? `session ${idOf(m.session)}` : 'a session'}.` })))
    .filter(({ key }) => !told.has(key));
}

/**
 * The part of a record that can hold a question that is still open: for each agent that asked in the last hour, its
 * last question and what it did after it, and the ends of its session. The rest cannot change the count, and a status
 * line has no time to go through it.
 */
export function openQuestions(text, now) {
  const inOrder = (lines) => readRecord(lines.join('\n')).events.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const lines = text.split('\n');
  const whoOf = (e) => `${e.session_id} ${e.agent_id ?? MAIN}`;
  const asked = inOrder(lines.filter((l) => l.includes('"PermissionRequest"'))).filter((e) => e.event === 'PermissionRequest' && now - Date.parse(e.ts) <= STALE_MS);
  if (asked.length === 0) return [];
  const last = new Map(asked.map((e) => [whoOf(e), Date.parse(e.ts)]));
  const sessions = [...new Set(asked.map((e) => JSON.stringify(e.session_id)))];
  const from = Math.min(...last.values());
  return inOrder(lines.filter((l) => sessions.some((id) => l.includes(id))))
    .filter((e) => Date.parse(e.ts) >= from && (e.event === 'SessionEnd' || Date.parse(e.ts) >= (last.get(whoOf(e)) ?? Infinity)));
}

/** How many asked the person in the last hour and were not heard of since, for a status line. */
export const askedNow = (sessions, now) => sessions.flatMap((s) => s.agents).filter((a) => isOpen(a, now)).length;
