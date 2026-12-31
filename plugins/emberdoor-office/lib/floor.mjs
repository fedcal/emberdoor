/**
 * The plan of the office for one session: rooms, desks and what each person at a desk is doing. A plain
 * function of the state, used by the page and by the pane, so both draw the same plan.
 */
import { MAIN, oldestOf } from './office.mjs';
import { doingOf, nameOf, roomOf, stateOf, timeOf } from './text-view.mjs';

/** The six things a figure can show. None says "busy" on silence, and none says that somebody still waits. */
export const POSES = Object.freeze(['working', 'asked', 'blocked', 'done', 'idle', 'unknown']);
const STOPS = ['gate_blocked', 'gate_escalated'];

/**
 * `blocked` needs a fact: a failed or refused call with nothing after it, a gate that stopped the last call,
 * a run that ended badly, or a handoff that says so.
 */
export function poseOf(agent, { gate = null, handoff = null } = {}) {
  if (agent.shown === 'asked') return 'asked';
  if (agent.shown === 'unknown' || agent.shown === 'known') return 'unknown';
  if (handoff?.status === 'blocked') return 'blocked';
  if (['failed', 'limit', 'sign-in', 'refused', 'crashed'].includes(agent.outcome) || agent.trouble) return 'blocked';
  if (gate && STOPS.includes(gate.kind) && agent.shown !== 'ended') return 'blocked';
  if (agent.shown === 'ended') return 'done';
  return agent.shown === 'idle' ? 'idle' : 'working';
}

const latestOf = (list) => list.reduce((last, one) => (last && Date.parse(last.ts) > Date.parse(one.ts) ? last : one), null);
/** A gate stops counting as "what holds this agent" once the agent has made another call. */
const holds = (gate, agent) => Boolean(gate) && (!agent.lastCallAt || Date.parse(gate.ts) >= Date.parse(agent.lastCallAt));

/** A call that a gate stopped never ran, and no event ends it before its batch is over: it is taken out of the open ones. */
function withoutStopped(agent, gates) {
  const stopped = new Set(gates.filter((g) => g.kind === 'gate_blocked' && g.call).map((g) => g.call));
  const left = agent.open.filter((c) => !stopped.has(c.id));
  if (left.length === agent.open.length || agent.before !== 'tool') return agent;
  const free = (state) => (left.length === 0 && state === 'tool' ? 'active' : state);
  return { ...agent, ...oldestOf(left), shown: free(agent.shown), before: free(agent.before) };
}
/** The tool on a desk and the words beside it. Whether a call goes on after a gate asked a person is not known. */
function callOf(agent, seen, gate, now) {
  if (gate?.kind === 'gate_escalated') return { tool: seen.tool, call: '' };
  if (gate && agent.tool && !seen.tool) return { tool: agent.tool, call: 'stopped' };
  return { tool: seen.tool, call: doingOf(seen, now) };
}

const GATE_SAYS = { gate_blocked: 'stopped by a gate', gate_escalated: 'a gate asked a person' };
/** The words beside the pose. A gate or a handoff that holds the agent is said instead of the call it stopped. */
const wordsOf = (agent, pose, gate, handoff) => {
  if (pose === 'blocked' && handoff?.status === 'blocked') return 'its handoff says blocked';
  return pose === 'blocked' && gate && !agent.trouble && !agent.outcome ? GATE_SAYS[gate.kind] : stateOf(agent);
};
/** Two agents of one kind get the beginning of their id, so that they can be told apart. */
const marksOf = (agents) => {
  const names = agents.map(nameOf);
  return new Map(agents.map((a, i) => [a.id, names.filter((n) => n === names[i]).length > 1 && a.id !== MAIN ? a.id.slice(0, 6) : null]));
};

/** Cut in the middle: names that begin alike often differ at the end. */
export const cutMiddle = (text, most) => (text.length <= most ? text : `${text.slice(0, Math.ceil((most - 1) / 2))}\u2026${text.slice(text.length - Math.floor((most - 1) / 2))}`);
/** The two lines under a desk, each of at most `most` letters. What tells two desks apart is never cut. */
export function labelOf({ kind, mark }, most) {
  if (mark) return [cutMiddle(kind, most), mark];
  if (kind.length <= most) return [kind, ''];
  const cuts = [...kind.matchAll(/[-\s]/g)].map((m) => m.index + 1).filter((i) => i <= most && kind.length - i <= most);
  return cuts.length > 0 ? [kind.slice(0, cuts.at(-1)).trim(), kind.slice(cuts.at(-1))] : [cutMiddle(kind, most), ''];
}
/** The line below: the tool of who is at work, and for the others how they are, which matters more. */
export const underOf = (desk, word) => (desk.pose === 'working' ? desk.tool ?? word : word);
/** The pose and its words, said once when they begin alike. */
export const saidOf = (desk, word) => (desk.says.startsWith(word) ? desk.says : `${word}: ${desk.says}`);

const roomRank = (name) => (name === 'session' ? 0 : name === 'lobby' ? 1 : 2);

/** One session of `view()` as rooms with desks. `panels` is the output of `panelsFor` for that session, or nothing. */
export function floorOf(session, now, panels = null) {
  const marks = marksOf(session.agents);
  const desks = session.agents.map((agent) => {
    const gates = panels?.gates.filter((g) => g.agent === agent.id) ?? [];
    const seen = withoutStopped(agent, gates);
    const gate = latestOf(gates);
    const handoff = panels?.memory.handoffs?.filter((h) => h.fromId === agent.id).at(-1) ?? null;
    const holding = holds(gate, agent) ? gate : null;
    const pose = poseOf(seen, { gate: holding, handoff });
    const [kind, mark] = [nameOf(agent), marks.get(agent.id)];
    return {
      id: agent.id, room: roomOf(agent), name: mark ? `${kind} ${mark}` : kind, kind, mark, seed: agent.type ?? agent.id, pose, main: agent.id === MAIN,
      says: wordsOf(seen, pose, holding, handoff), asked: agent.before === 'asked', ...callOf(agent, seen, holding, now), time: timeOf(agent, now), parent: agent.parent,
      gates: gates.length, gate: gate?.gate ?? null, handoff: handoff ? { to: handoff.to, status: handoff.status } : null,
    };
  });
  const rooms = [...new Set(desks.map((d) => d.room))].sort((a, b) => roomRank(a) - roomRank(b) || (a < b ? -1 : 1));
  return rooms.map((name) => ({ name, desks: withHelpers(desks.filter((d) => d.room === name)) }));
}

/** A helper sits beside who called it, when that was said and both are in the same room. */
function withHelpers(desks) {
  const here = new Set(desks.map((d) => d.id));
  const helps = (desk) => desk.parent !== null && desk.parent !== desk.id && here.has(desk.parent);
  const seated = new Set();
  const seat = (desk) => {
    if (seated.has(desk.id)) return [];
    seated.add(desk.id);
    return [desk, ...desks.filter((d) => helps(d) && d.parent === desk.id).flatMap(seat)];
  };
  return [...desks.filter((d) => !helps(d)), ...desks].flatMap(seat);
}

export const DESK = Object.freeze({ width: 34, height: 45 });
/** Sizes in pixels of the drawing, before scaling; the terminal has its own, in cells. */
const SIZES = Object.freeze({ desk: DESK, title: 12, gap: 6 });

/** Where each room and desk goes in `columns` units of width. */
export function layoutOf(rooms, columns, { desk: DESK, title: TITLE, gap: GAP } = SIZES) {
  const most = Math.max(1, Math.floor((columns - GAP * 2) / DESK.width));
  const shelf = { x: 0, y: 0, tall: 0 };
  const placed = rooms.map((room) => {
    const across = Math.min(most, Math.max(2, Math.min(room.desks.length, 4)));
    const width = Math.min(columns, across * DESK.width + GAP * 2);
    const height = TITLE + Math.ceil(room.desks.length / across) * DESK.height + GAP;
    if (shelf.x > 0 && shelf.x + width > columns) { shelf.x = 0; shelf.y += shelf.tall + GAP; shelf.tall = 0; }
    const at = { x: shelf.x, y: shelf.y };
    shelf.x += width + GAP;
    shelf.tall = Math.max(shelf.tall, height);
    return {
      name: room.name, ...at, width, height,
      desks: room.desks.map((desk, i) => ({ ...desk, x: at.x + GAP + (i % across) * DESK.width, y: at.y + TITLE + Math.floor(i / across) * DESK.height })),
    };
  });
  return { width: columns, height: shelf.y + shelf.tall, rooms: placed };
}
