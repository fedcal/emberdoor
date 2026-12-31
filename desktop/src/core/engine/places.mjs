/**
 * Who sits at which desk, and what is known of each: a plain function from news to a state (interface 3.2 and 3.10 of
 * docs/requirements/app-tasks-interfaces.md). The news are the events of the engine, `seat-taken` and `seat-freed`.
 *
 *   places = news.reduce(enter, emptyPlaces());  const { desks, last } = shownOf(places);  seen(desks, now)
 *
 * What an event does to a worker is for the room to say (room.mjs). Here is what outlives a run: a desk belongs to an
 * agent of a task, stays from one run to the next, and only `seat-freed` empties it. A desk is one of
 *   seated (came, has not started) | working | waiting (for the service) | asking | delivered (and which `document`)
 *   | ended (without a document) | stopped (or failed: `status`) | not-known
 *
 * `walk` ('sit', 'leave' or null) and `fresh`, a state that has just begun, belong to the news of `at` and go with the next
 * news of that desk: a page starts a movement for these only. `key` names one piece of work, a run of a worker in a run of
 * the engine, so what moved for an earlier one never goes on in a later one.
 *
 * `unsure`: a document of its run was delivered and no event says by whom, so it is not said that this desk has none.
 * `unread`: the app could not read every document of its run, so that is not said either.
 */
import { isHoldsChanged, isName, isObject, isSilent, isTaskId, readEvent, timeOf } from './events.mjs';
import { emptyRoom, enter as enterRoom } from './room.mjs';

const NONE = Object.freeze([]);
const MOST_PAST = 50;
export const emptyPlaces = () => Object.freeze({ made: 0, tasks: Object.freeze({}), last: null });
const EMPTY_TASK = Object.freeze({ room: emptyRoom(), past: NONE, desks: NONE });
const NOBODY = Object.freeze({ state: 'seated', status: null, tool: null, caller: null, document: null, handed: false, over: false, late: false, unsure: false, unread: false, at: null, walk: null, fresh: false, left: false, worker: null });

const newDesk = (places, taskId, agent, more) => {
  const id = `desk-${places.made + 1}`;
  return Object.freeze({ id, key: id, taskId, agent, ...NOBODY, ...more });
};
const withTask = (places, taskId, task, more = {}) => Object.freeze({ ...places, ...more, tasks: Object.freeze({ ...places.tasks, [taskId]: Object.freeze({ ...task, desks: Object.freeze(task.desks) }) }) });
const withDesk = (desks, desk) => (desks.some(({ id }) => id === desk.id) ? desks.map((one) => (one.id === desk.id ? desk : one)) : [...desks, desk]);

/* ---------- A person changes the team, or the task ends ---------- */
const SEATS = Object.freeze({ 'seat-taken': ['v', 'kind', 'taskId', 'agent', 'at'], 'seat-freed': ['v', 'kind', 'taskId', 'agent', 'because', 'at'] });
const isTime = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value)) && timeOf(Date.parse(value)) === value;

function readSeat(raw) {
  if (!isObject(raw) || !Object.hasOwn(SEATS, raw.kind)) return null;
  const isFreed = raw.kind === 'seat-freed';
  const isWhole = Object.keys(raw).toSorted().join() === SEATS[raw.kind].toSorted().join();
  const isRight = raw.v === 1 && isTaskId(raw.taskId) && isTime(raw.at) && (isName(raw.agent) || (isFreed && raw.agent === null)) && (!isFreed || ['task-ended', 'taken-off'].includes(raw.because));
  return isWhole && isRight ? raw : null;
}

function take(places, { taskId, agent, at, kind }) {
  const task = places.tasks[taskId] ?? EMPTY_TASK;
  const mine = task.desks.filter((desk) => desk.agent === agent);
  if (mine.some(({ left }) => !left)) return places;
  const desk = mine.length > 0 ? Object.freeze({ ...mine[0], ...NOBODY, key: mine[0].id, at, walk: 'sit' }) : newDesk(places, taskId, agent, { at, walk: 'sit' });
  return withTask(places, taskId, { ...task, desks: withDesk(task.desks, desk) }, { made: places.made + (mine.length > 0 ? 0 : 1), last: Object.freeze({ kind, taskId, agent, at }) });
}

function free(places, { taskId, agent, at, kind, because }) {
  const task = places.tasks[taskId];
  const leaves = (desk) => !desk.left && (agent === null || desk.agent === agent);
  if (!task?.desks.some(leaves)) return places;
  const isGone = (desk) => desk.left && isSilent(Date.parse(desk.at), Date.parse(at));
  const desks = task.desks.filter((desk) => !isGone(desk)).map((desk) => (leaves(desk) ? Object.freeze({ ...desk, left: true, walk: 'leave', fresh: false, at }) : desk));
  return withTask(places, taskId, { ...task, desks }, { last: Object.freeze({ kind, taskId, agent, at, because }) });
}

/* ---------- The engine tells ---------- */
const isAt = (desk, runId, { id, run }) => desk.worker?.runId === runId && desk.worker.id === id && desk.worker.run === run;
const isBusyIn = (desk, runId) => !desk.left && !desk.over && desk.worker?.runId === runId;

/** What the desk of a worker says, from what the room knows of it. A document that was delivered is not taken back by a silence. */
function stateOf({ state, status }, { asking, handed, paper }) {
  if (state === 'ended' && status !== 'completed') return status === 'not-known' ? 'not-known' : 'stopped';
  if (state === 'ended') return paper === null ? 'ended' : 'delivered';
  if (asking) return 'asking';
  return handed ? 'delivered' : state;
}

/** The run is over, or another one has begun, and nobody will say how this work ended. */
const abandoned = (desk) => (desk.worker === null || desk.over || desk.left ? desk
  : Object.freeze({ ...desk, state: desk.handed ? 'delivered' : 'not-known', status: 'not-known', tool: null, over: true, walk: null, fresh: false }));

/** News of the worker itself, that says it is at work: what it handed over is no longer the last thing it did. */
const GOES_ON = Object.freeze(['worker-started', 'worker-busy', 'question', 'waiting-for-service']);

/**
 * A desk after an event. Once its worker has ended it takes no more news of that run, but for one valid document, and that
 * once: it is told when the program has read it, which can be after the end. Without it the desk would say that there is none.
 */
function changed(desk, room, event) {
  const { worker } = desk;
  const record = worker && !desk.left && worker.runId === room.runId ? room.workers.find(({ id, run }) => id === worker.id && run === worker.run) : undefined;
  const isMine = event.worker !== undefined && event.worker.id === worker?.id && event.worker.run === worker.run;
  const given = isMine && event.kind === 'handoff' && event.handoff.valid;
  if (record === undefined || (desk.over && (!given || desk.late))) return desk;
  if (room.ended !== null) return abandoned(desk);
  const paper = given ? event.handoff.file : desk.document;
  const handed = given || (desk.handed && !(isMine && GOES_ON.includes(event.kind)));
  const state = stateOf(record, { asking: room.questions.some((one) => one.worker === worker.id), handed, paper });
  const heard = given || (isMine && record.heardAt === event.at);
  if (!heard && state === desk.state) return desk;
  const over = record.state === 'ended';
  return Object.freeze({ ...desk, state, tool: state === 'working' ? record.tool : null, document: paper, handed, over, late: desk.over, status: over ? record.status : null, at: heard ? event.at : desk.at, walk: null, fresh: state !== desk.state && state !== 'not-known' });
}

/** The desk of a worker that starts: the one it had, or a free one of its agent, or a new one beside them. */
function deskFor(places, desks, { taskId, runId, worker: { id, run }, at }, { agent, parent }, workers) {
  const isOwn = (desk) => !desk.left && desk.worker?.runId === runId && desk.worker.id === id;
  const mine = desks.filter((desk) => desk.agent === agent && (isOwn(desk) || !isBusyIn(desk, runId)));
  const own = mine.find(isOwn);
  const old = own ?? mine.find(({ left }) => !left) ?? mine[0];
  const desk = old ?? newDesk(places, taskId, agent);
  const arrives = old === undefined || old.left;
  const caller = workers.find((one) => one.id === parent)?.agent ?? null;
  return Object.freeze({ ...desk, ...NOBODY, caller, key: `${desk.id}-${runId}-${id}-${run}`, state: 'working', at, walk: arrives ? 'sit' : null, fresh: true, worker: Object.freeze({ id, run, runId }) });
}

const TOLD = Object.freeze(['worker-started', 'worker-ended', 'question', 'handoff', 'waiting-for-service']);
/** What has just happened, for a page that says it in words. Null when the event is nothing to tell. */
function toldOf(event, before, desks) {
  const { kind, taskId, at } = event;
  if (kind === 'run-ended') return Object.freeze({ kind, taskId, agent: null, at, ended: event.ended });
  if (kind === 'handoff' && !event.worker) return Object.freeze({ kind, taskId, agent: null, unnamed: true, at, document: event.handoff.file, valid: event.handoff.valid });
  if (!TOLD.includes(kind) || !event.worker) return null;
  const desk = desks.find((one) => isAt(one, event.runId, event.worker));
  if (!desk || desk.left || (before.includes(desk) && (desk.over || kind !== 'handoff'))) return null;
  const more = { 'worker-ended': { status: event.status }, handoff: { document: event.handoff?.file, valid: event.handoff?.valid } }[kind] ?? {};
  return Object.freeze({ kind, taskId, agent: desk.agent, at, ...more });
}

/** Once a document of the run has no name, nobody of that run is said to have none: also who comes later, or has ended. */
function inDoubt(desks, { runId, handoffs }) {
  if (!handoffs.some(({ worker, valid }) => valid && worker === null)) return desks;
  return desks.map((desk) => (desk.worker?.runId === runId && !desk.unsure ? Object.freeze({ ...desk, unsure: true }) : desk));
}

/** The last word on the documents of a run that could not all be read. */
const leftUnread = (desks, { runId, unread }) => (unread ? desks.map((desk) => (desk.worker?.runId === runId ? Object.freeze({ ...desk, unread }) : desk)) : desks);

function hear(places, event) {
  const { taskId, runId } = event;
  const known = places.tasks[taskId] ?? EMPTY_TASK;
  if (known.past.includes(runId)) return places;
  const isNew = known.room.runId !== runId;
  const past = isNew && known.room.runId !== null ? [...known.past, known.room.runId].slice(-MOST_PAST) : known.past;
  const task = isNew ? { room: emptyRoom(), past, desks: known.desks.map(abandoned) } : known;
  const room = enterRoom(task.room, event);
  if (room === task.room) return places;
  const desks = task.desks.map((desk) => changed(desk, room, event));
  const comes = event.kind === 'worker-started' && !desks.some((desk) => !desk.left && isAt(desk, runId, event.worker));
  const desk = comes ? deskFor(places, desks, event, room.workers.find(({ id }) => id === event.worker.id), room.workers) : null;
  const all = desk ? withDesk(desks, desk) : desks;
  const last = toldOf(event, task.desks, all) ?? places.last;
  return withTask(places, taskId, { ...task, room, desks: leftUnread(inDoubt(all, room), event) }, { made: places.made + (all.length > desks.length ? 1 : 0), last });
}

/** The places after one piece of news. What is none, or has no meaning for a desk, changes nothing. */
export function enter(places, raw) {
  if (isHoldsChanged(raw)) return places;
  const seat = readSeat(raw);
  if (seat) return seat.kind === 'seat-taken' ? take(places, seat) : free(places, seat);
  const event = readEvent(raw);
  return event ? hear(places, event) : places;
}

/** Who sat there already when the app was opened, as `{ taskId, agent, document }`: at rest, and without a movement. */
export function alreadySeated(places, seats) {
  return seats.reduce((before, { taskId, agent, document: paper }) => {
    const task = before.tasks[taskId] ?? EMPTY_TASK;
    if (task.desks.some((desk) => desk.agent === agent)) return before;
    const desk = newDesk(before, taskId, agent, { document: paper, state: paper === null ? 'seated' : 'delivered' });
    return withTask(before, taskId, { ...task, desks: [...task.desks, desk] }, { made: before.made + 1 });
  }, places);
}

/* ---------- For the page ---------- */
const FOR_THE_PAGE = Object.freeze(['id', 'key', 'taskId', 'agent', 'state', 'status', 'tool', 'caller', 'document', 'unsure', 'unread', 'at', 'walk', 'fresh', 'left']);
const pageOf = (desk) => Object.fromEntries(FOR_THE_PAGE.map((name) => [name, desk[name]]));

/** Whether agents of a run are at work: `some`, or `none-now` when somebody has a desk and none works in it, or `none-yet`. */
function agentsOf(tasks, { taskId, runId }) {
  const desks = tasks[taskId]?.desks ?? [];
  if (desks.some((desk) => isBusyIn(desk, runId))) return 'some';
  return desks.some(({ left, worker }) => !left || worker?.runId === runId) ? 'none-now' : 'none-yet';
}
const programOf = (tasks, { taskId, phase, since, state, runId }) => ({ taskId, phase, since, state, agents: agentsOf(tasks, { taskId, runId }) });

/** The questions that no desk shows: they name no worker, or one that nobody heard begin. */
function asksOf([taskId, { room, desks }]) {
  const hasDesk = ({ worker: id }) => id !== null && desks.some(({ worker, left }) => !left && worker?.runId === room.runId && worker.id === id);
  return room.questions.filter((one) => !hasDesk(one)).map(() => ({ taskId }));
}

/**
 * What the window is given of one project: the desks, the last thing that happened, the programs that are at work or may
 * be (`held`, those of `engine.holds()` that are of this project), and the open questions that no desk shows.
 */
export function shownOf({ tasks, last }, held = []) {
  const all = Object.entries(tasks);
  return { desks: all.flatMap(([, task]) => task.desks.map(pageOf)), last, programs: held.map((one) => programOf(tasks, one)), asks: all.flatMap(asksOf) };
}

const NEEDS_NEWS = Object.freeze(['working', 'waiting']);
/** The desks at the moment `now`, in milliseconds. After a minute without news nobody is said to be at work, and who left is gone. */
export const seen = (desks, now) => desks.map((desk) => ({ ...desk, silent: desk.at === null || isSilent(Date.parse(desk.at), now) }))
  .filter(({ left, silent }) => !(left && silent))
  .map(({ silent, ...desk }) => (silent && NEEDS_NEWS.includes(desk.state) ? { ...desk, state: 'not-known', tool: null, walk: null, fresh: false, live: false } : { ...desk, live: !silent && !desk.left }));

const POSES = Object.freeze({ seated: 'resting', working: 'working', waiting: 'waiting', asking: 'asking', delivered: 'delivered', ended: 'resting', stopped: 'stopped', 'not-known': 'unknown' });
/** The pose of the figure at a desk, one of STATES in brand/source/figures. Two of ours look the same there: the page writes which. */
export const poseOf = ({ state }) => POSES[state];

export const countsOf = (desks) => {
  const count = (...states) => desks.filter(({ left, state }) => !left && states.includes(state)).length;
  return { working: count(...NEEDS_NEWS), asking: count('asking'), unknown: count('not-known') };
};

/** `usual` are always in the house, also with nobody in them; `more` only when somebody sits there. */
export const ROOMS = Object.freeze({
  usual: Object.freeze(['pmo', 'dev', 'quality', 'security', 'research', 'ops', 'economics', 'legal', 'growth']),
  more: Object.freeze(['data', 'ai', 'oss', 'business', 'core', 'others']),
});
/** `departmentOf(agent)` is one of the rooms, or null for who is in none of them. */
export function roomsOf(desks, departmentOf) {
  const roomOf = ({ agent }) => { const id = departmentOf(agent); return ROOMS.usual.includes(id) || ROOMS.more.includes(id) ? id : 'others'; };
  return [...ROOMS.usual, ...ROOMS.more].map((id) => ({ id, desks: desks.filter((desk) => roomOf(desk) === id) })).filter((room) => ROOMS.usual.includes(room.id) || room.desks.length > 0);
}

/** The name of an agent in words, `appsec-reviewer` as "Appsec reviewer", or null for a helper that is not in the team. */
export function nameOf(agent) {
  if (agent === null) return null;
  const words = agent.split(':').at(-1).replaceAll('-', ' ');
  return `${words.slice(0, 1).toUpperCase()}${words.slice(1)}`;
}
