/**
 * What the tasks know of the engine (`EngineSide.runs`, interface 3.10): the run of a task, that something about it has
 * changed, and who takes or leaves a desk.
 *
 *   of(taskId)       { phase, waiting }, or null. `waiting` counts what the person has to do: the questions, and a folder
 *                    in which a program may still be at work
 *   watch(listener)  gets the id of a task whose run is another thing now
 *   seats(listener)  gets `seat-taken` and `seat-freed`
 *
 * SEATS. A figure stays at its desk when its work ends. Only a person's change of the team, or a task that is done or
 * cancelled, moves one, and only once. So what is true of a task is read when its records change and when its run is over,
 * and compared with what was read before. The first reading tells nothing: it was so already when the app was opened. What
 * could not be read changes nothing, and while a run holds the task nothing is told: somebody may be at work.
 *
 * The delivery record is read ahead for everybody, so a reading here can get an answer of a moment ago, or none. When the record
 * says something else the tasks that are not over are looked at again, for their end only.
 *
 * What another person changed on the platform or on a branch is seen when the app reads the task again.
 */
import { timeOf } from '../../core/engine/events.mjs';
import { stepOf } from '../../core/tasks/step-of.mjs';

const OVER = Object.freeze(['done', 'cancelled']);
const DOUBT = 'may-still-run';
const TELLS = Object.freeze(['handoff', 'phase-ended', 'run-ended']);

function createListeners() {
  const all = new Set();
  return { add(listener) { all.add(listener); return () => { all.delete(listener); }; }, tell(news) { for (const listener of [...all]) listener(news); }, isEmpty: () => all.size === 0 };
}

/** Nobody chose: the team as proposed, of which nothing was asked. */
const NOBODY_CHOSE = Object.freeze({ team: [], brought: [], off: [] });

/** Of one agent whom a person's change is about, or was about. Whoever is in the team by rule keeps the desk. */
function moveOf(agent, before, now) {
  if (now.off.includes(agent)) return before.off.includes(agent) ? null : 'seat-freed';
  if (now.brought.includes(agent)) return before.brought.includes(agent) ? null : 'seat-taken';
  const isIn = now.team.includes(agent);
  if (before.off.includes(agent)) return isIn ? 'seat-taken' : null;
  return isIn ? null : 'seat-freed';
}

/** `seat-…` for each thing that is another now. An entry that is gone was taken back: the file has no other way to say it. */
function movesBetween(before, now) {
  if (before.isOver === false && now.isOver) return [{ kind: 'seat-freed', agent: null, because: 'task-ended' }];
  if (now.isOver !== false || before.team === null || now.team === null) return [];
  const about = new Set([before.team, now.team].flatMap(({ brought, off }) => [...brought, ...off]));
  return [...about].map((agent) => ({ agent, kind: moveOf(agent, before.team, now.team) })).filter(({ kind }) => kind !== null)
    .map(({ agent, kind }) => ({ kind, agent, ...(kind === 'seat-freed' ? { because: 'taken-off' } : {}) }));
}

function createSeats({ isHeld, factsOf, teamOf, now, note }) {
  const listeners = createListeners();
  /** What was true of each task when it was last read: `{ isOver, team }`, null for what nobody knows. */
  const known = new Map();
  /** The tasks that wait to be read, and whether their team is asked for too. */
  const waiting = new Map();
  let last = Promise.resolve();
  /** The task that is being read. */
  let reading = null;

  /** Null for a task that is not here, or that could not be read. */
  async function read(taskId, withTeam) {
    const facts = await factsOf(taskId);
    if (!facts) return null;
    // A fact that was not read could be the one that says something else.
    const isOver = facts.unread.length > 0 ? null : OVER.includes(stepOf(facts).step);
    // Nobody moves for the team of a task that is over, and to know a team can start a program.
    const team = isOver || !withTeam ? null : await teamOf(facts.task).then((members) => members ?? NOBODY_CHOSE, () => null);
    return { isOver, team };
  }
  async function look(taskId, withTeam) {
    const found = await read(taskId, withTeam);
    if (found === null) return;
    const before = known.get(taskId) ?? { isOver: null, team: null };
    const first = { isOver: before.isOver ?? found.isOver, team: before.team ?? found.team };
    if (isHeld(taskId)) { known.set(taskId, first); return; }
    const current = { isOver: found.isOver ?? before.isOver, team: found.team ?? before.team };
    known.set(taskId, current);
    for (const move of movesBetween(first, current)) listeners.tell(Object.freeze({ v: 1, kind: move.kind, taskId, agent: move.agent, ...(move.because ? { because: move.because } : {}), at: timeOf(now()) }));
  }
  /** One after the other, and each task once however often it was asked for. */
  function ask(taskId, withTeam = true) {
    if (listeners.isEmpty()) return;
    const isWaiting = waiting.has(taskId);
    waiting.set(taskId, withTeam || waiting.get(taskId) === true);
    if (isWaiting) return;
    last = last.then(() => { const isWhole = waiting.get(taskId); waiting.delete(taskId); reading = taskId; return look(taskId, isWhole); }).catch(() => note('seats-not-read')).finally(() => { reading = null; });
  }
  return {
    add: listeners.add,
    /** Somebody reads the task: from now on it is known what was so already. The reading of this file asks the same. */
    seen(taskId) { if (reading !== taskId && !known.has(taskId)) ask(taskId); },
    changed(taskId) { if (known.has(taskId)) ask(taskId); },
    deliveryChanged() { for (const [taskId, { isOver }] of known) if (isOver !== true) ask(taskId, false); },
    settled: () => last,
  };
}

/**
 *   engine            the port: its events and its holds
 *   factsOf(taskId)   the facts of the task as the services read them, or null
 *   teamOf(task)      `{ team, brought, off }` by the program of the plugin (computer/engine/team-of.mjs), or null when nobody
 *                     chose. It fails when nobody can say, when the program refuses the choice, and while a write of it is not
 *                     known to have arrived
 *   onRecord(listener)   calls it with the id of a task whose records in the app were written
 *   onDelivery(listener) calls it when the delivery record says something else than before
 */
export function createRuns({ engine, factsOf, teamOf, onRecord, onDelivery = () => {}, now = Date.now, note = () => {} }) {
  const watchers = createListeners();
  /** The questions that wait, by run. */
  const questions = new Map();
  const holdsOf = (taskId) => engine.holds().filter((hold) => hold.taskId === taskId);
  const seats = createSeats({ isHeld: (taskId) => holdsOf(taskId).length > 0, factsOf, teamOf, now, note });

  function runOf(taskId) {
    const holds = holdsOf(taskId);
    if (holds.length === 0) return null;
    const { phase } = holds.find(({ state }) => state !== DOUBT) ?? holds.at(-1);
    return { phase, waiting: holds.reduce((sum, { runId, state }) => sum + (questions.get(runId)?.size ?? 0) + (state === DOUBT ? 1 : 0), 0) };
  }
  /** What was last told of each task that has a run. */
  let told = new Map();
  function compare(news) {
    const ids = new Set([...told.keys(), ...engine.holds().map(({ taskId }) => taskId).filter((id) => id !== null), ...(TELLS.includes(news.kind) ? [news.taskId] : [])]);
    const next = new Map([...ids].map((id) => [id, JSON.stringify(runOf(id))]));
    const changed = [...ids].filter((id) => next.get(id) !== (told.get(id) ?? 'null') || (TELLS.includes(news.kind) && id === news.taskId));
    const freed = [...told.keys()].filter((id) => next.get(id) === 'null');
    told = new Map([...next].filter(([, said]) => said !== 'null'));
    for (const id of changed) watchers.tell(id);
    for (const id of freed) seats.changed(id);
  }
  function hear(news) {
    const { kind, runId, question } = news;
    if (kind === 'question') questions.set(runId, new Set([...questions.get(runId) ?? [], question.id]));
    if (kind === 'question-closed') questions.set(runId, new Set([...questions.get(runId) ?? []].filter((id) => id !== question.id)));
    if (kind === 'run-ended') questions.delete(runId);
    compare(news);
  }
  engine.subscribe(hear);
  onRecord((taskId) => seats.changed(taskId));
  onDelivery(() => seats.deliveryChanged());

  return Object.freeze({
    runs: Object.freeze({ of(taskId) { seats.seen(taskId); return runOf(taskId); }, watch: watchers.add, seats: seats.add }),
    /** Kept when everything that was asked for so far was read. */
    settled: seats.settled,
  });
}
