/**
 * Who is at work in one run, and what is known of each: a plain function from events to a state, so the same events
 * always give the same room. Nothing is guessed: what no event said is `not-known`.
 *
 *   room = events.reduce(enter, emptyRoom());  seen(room, now)
 *
 * A page draws `seen`, never the room itself: only there a raised hand and a silence have their place.
 *   the run:    going | waiting (for the service) | asking | not-known | ended
 *   a worker:   working | waiting | asking | not-known | ended, and then `status` says how
 *
 * A worker can be started again under the same id, and an end of its earlier run can come late. So `id` with `run` is one
 * piece of work: a higher run begins again, and news of a lower one changes nothing.
 */
import { isHoldsChanged, isSilent, readEvent, worse } from './events.mjs';

/** More than any run has: beyond it the ones that ended make room first, and `leftOut` counts them. */
export const MOST_WORKERS = 200;
export const MOST_HANDOFFS = 200;

const NONE = Object.freeze([]);
/** `phase`, its `cause` and `ended` are null until an event says them. `lost` is how many events never arrived, or were refused. */
export const emptyRoom = () => Object.freeze({
  runId: null, taskId: null, seq: 0, lost: 0, leftOut: 0, state: 'not-known', heardAt: null, phase: null, cause: null, ended: null, workers: NONE, questions: NONE, handoffs: NONE,
});

const newcomer = ({ id, run }) => ({ id, run, agent: null, parent: null, state: 'not-known', status: null, tool: null, since: null, heardAt: null });
const isOver = ({ state }) => state === 'ended';
const unknown = (worker) => (isOver(worker) || worker.state === 'not-known' ? worker : Object.freeze({ ...worker, state: 'not-known', tool: null }));
/** Nobody can be said to be at work any more. What was asked, and how somebody ended, stays true. */
const unsure = (room) => ({ state: 'not-known', workers: Object.freeze(room.workers.map(unknown)) });

/** Keeps the latest `most`; `leaves` says who goes before the others. */
function atMost(list, most, leaves = () => false) {
  if (list.length <= most) return list;
  const going = new Set([...list.filter(leaves), ...list.filter((one) => !leaves(one))].slice(0, list.length - most));
  return list.filter((one) => !going.has(one));
}

/** The room in which the worker of a higher run has just come in: nothing of its earlier run holds, but who it is, unless that is told anew. */
function renewed(room, { worker }) {
  const known = worker && room.workers.find(({ id }) => id === worker.id);
  if (!known || known.run >= worker.run) return room;
  const { agent = known.agent, parent = known.parent } = worker;
  const again = Object.freeze({ ...newcomer(worker), agent, parent });
  return { ...room, workers: Object.freeze(room.workers.map((one) => (one === known ? again : one))), questions: Object.freeze(room.questions.filter((one) => one.worker !== worker.id)) };
}
const isEarlier = (room, { worker }) => worker !== undefined && room.workers.some(({ id, run }) => id === worker.id && run > worker.run);

/** The room with one worker changed. Who has ended is changed only by a new start. */
function withWorker(room, { worker, at }, change, restarts = false) {
  const known = room.workers.find(({ id }) => id === worker.id);
  if (known && isOver(known) && !restarts) return {};
  const old = known ?? newcomer(worker);
  const next = Object.freeze({ ...old, agent: worker.agent ?? old.agent, parent: worker.parent ?? old.parent, tool: null, ...change, heardAt: at });
  const everyone = known ? room.workers.map((one) => (one === known ? next : one)) : [...room.workers, next];
  const workers = atMost(everyone, MOST_WORKERS, isOver);
  return { workers: Object.freeze(workers), leftOut: room.leftOut + everyone.length - workers.length };
}

function begin(room, event) {
  const known = room.workers.find(({ id }) => id === event.worker.id);
  const goesOn = known !== undefined && !isOver(known) && known.since !== null;
  return withWorker(room, event, { state: 'working', status: null, since: goesOn ? known.since : event.at }, true);
}
function ask(room, event) {
  const one = Object.freeze({ ...event.question, worker: event.worker?.id ?? null, tool: event.tool ?? null, at: event.at });
  return { ...(event.worker ? withWorker(room, event, { state: 'working' }) : {}), questions: Object.freeze([...room.questions.filter(({ id }) => id !== one.id), one]) };
}
/** A hand that went down is not news of who raised it: the person answered, and the worker may be gone for long. */
const closeQuestion = (room, { question }) => ({ state: room.state, heardAt: room.heardAt, questions: Object.freeze(room.questions.filter(({ id }) => id !== question.id)) });
function handOver(room, { handoff, worker, at }) {
  const one = Object.freeze({ ...handoff, worker: worker?.id ?? null, at });
  return { handoffs: Object.freeze(atMost([...room.handoffs.filter(({ file }) => file !== one.file), one], MOST_HANDOFFS)) };
}

/**
 * The port tells the end of a phase once, when nobody works any more. These two hold for events that come another way:
 * the worst that was said stays, and a phase is not completed while somebody works or when something came after it.
 */
function endOf(room, { status, cause = null }) {
  const isWorking = room.workers.some(({ state }) => state === 'working' || state === 'waiting');
  const said = status === 'completed' && isWorking ? 'not-known' : status;
  const phase = room.phase === null ? said : worse(room.phase, said);
  return { phase, cause: phase === room.phase ? room.cause : cause };
}
const doubted = ({ phase }) => (phase === 'completed' ? 'not-known' : phase);

/** What each kind changes. The run is `going` whenever something is heard, unless it is said otherwise here. */
const CHANGES = Object.freeze({
  ready: () => ({}),
  'worker-started': begin,
  'worker-busy': (room, event) => withWorker(room, event, { state: 'working', tool: event.tool ?? null }),
  'worker-ended': (room, event) => ({ ...withWorker(room, event, { state: 'ended', status: event.status }), questions: Object.freeze(room.questions.filter(({ worker }) => worker !== event.worker.id)) }),
  question: ask,
  'question-closed': closeQuestion,
  handoff: handOver,
  'waiting-for-service': (room, event) => (event.worker ? withWorker(room, event, { state: 'waiting' }) : { state: 'waiting' }),
  quiet: (room, { worker }) => ({ ...(worker ? { workers: Object.freeze(room.workers.map((one) => (one.id === worker.id ? unknown(one) : one))) } : unsure(room)), heardAt: room.heardAt }),
  'phase-ended': endOf,
  // With the run gone nobody will say how the others ended, and nobody can be answered.
  'run-ended': (room, { ended }) => ({ ...unsure(room), state: 'ended', ended, phase: room.phase ?? 'not-known', questions: NONE }),
});

/**
 * The room after one event. What is not an event, and a number that is missing, mean that something was lost: whoever
 * was at work is not known until heard again. An event told twice, of another run or after the end changes nothing, and
 * neither does the news that the holds have changed.
 */
export function enter(room, raw) {
  if (room.ended !== null || isHoldsChanged(raw)) return room;
  const event = readEvent(raw);
  if (event === null) return Object.freeze({ ...room, ...unsure(room), phase: doubted(room) });
  if ((room.runId !== null && event.runId !== room.runId) || event.seq <= room.seq) return room;
  const missed = event.seq - room.seq - 1;
  const complete = missed > 0 ? { ...room, ...unsure(room), phase: doubted(room), lost: room.lost + missed } : room;
  if (isEarlier(room, event)) return Object.freeze({ ...complete, seq: event.seq });
  const before = renewed(complete, event);
  const isLast = ['quiet', 'phase-ended', 'run-ended'].includes(event.kind);
  const heard = { ...(event.kind === 'quiet' ? {} : { state: 'going' }), ...(isLast ? {} : { phase: doubted(room) }) };
  return Object.freeze({ ...before, ...heard, runId: event.runId, taskId: event.taskId, seq: event.seq, heardAt: event.at, ...CHANGES[event.kind](before, event) });
}

const silentAt = (heardAt, now) => heardAt === null || isSilent(Date.parse(heardAt), now);

/** What can be said at the moment `now`, in milliseconds. A silence is seen here also when the news of it is late. */
export function seen(room, now) {
  const asking = new Set(room.questions.map(({ worker }) => worker));
  const stateOf = ({ id, state, heardAt }) => {
    if (state === 'ended') return state;
    if (asking.has(id)) return 'asking';
    return silentAt(heardAt, now) ? 'not-known' : state;
  };
  const workers = room.workers.map((worker) => {
    const state = stateOf(worker);
    return Object.freeze({ ...worker, state, tool: state === 'working' ? worker.tool : null });
  });
  const known = room.state === 'ended' || !silentAt(room.heardAt, now) ? room.state : 'not-known';
  return Object.freeze({ ...room, state: known === 'not-known' && room.questions.length > 0 ? 'asking' : known, workers: Object.freeze(workers) });
}
