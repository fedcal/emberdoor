/**
 * What starts a phase, holds its folder and its task, and frees them (interface 3, 3.9; port.mjs is what uses it).
 *
 * Two programs must never work in one folder, and one task has one program. So both are held from the moment that a start
 * is asked for until nothing of its run is left, and only two things say that: the program, or a person. No time does.
 *
 *   running         a start was asked for, a run is at work, or a stop was asked for less than ten seconds ago
 *   may-still-run   a stop has failed or did not settle, or an earlier start of the app has left a program there
 *
 * A hold also has what nobody outside needs: `isSpent` when a stop for now was asked for, after which that run never
 * works; `hasEnded` when its program has said `run-ended`; `from`, the number of the first stop that can free it, because
 * one that was asked for before a late start began says nothing of it; `gone`, what a stop that waits is answered; and
 * `isNamed`, false when the program did not say which run it is: then the port gave it a name, and only a person frees it.
 *
 * Who listens is told `holds-changed` whenever `holds` answers another thing, unless an event of the run says it at once.
 */
import { holdsChanged, isName, readLeft, readOrder, readRelease, timeOf } from './events.mjs';
import { needsApproval } from './order-rules.mjs';
import { answerOf, branchOf, createRun, inTime, LONGEST_STOP_MS } from './run.mjs';

export const REASONS = Object.freeze(['switched-off', 'program-missing', 'too-old', 'signed-out', 'plugins-missing', 'mode', 'no-gates', 'not-approved', 'platform-not-read', 'running', 'may-still-run', 'declined', 'no-limit', 'wrong-folder', 'unknown-run', 'already-merged', 'task-cancelled', 'changed', 'failed']);
/** The program can need this long to start; nobody is asked anything in this time. */
export const LONGEST_START_MS = 10 * 60_000;
/** These may not change the branch, and an analysis nothing but its own folder, which `branchNow` leaves out for it. */
const BRANCH_STAYS = Object.freeze(['draft', 'analysis', 'analysis-changes', 'checks', 'prepare-release']);
const DOUBT = 'may-still-run';

const no = (reason) => Object.freeze({ state: 'no', reason: REASONS.includes(reason) ? reason : 'failed' });
const outside = ({ folder, taskId, phase, runId, since, state }) => Object.freeze({ folder, taskId, phase, runId, since, state });

/** The folders that are held, and by which run. Two runs can hold one. `onChange` hears that `told` is another thing now. */
function createHolds(onChange) {
  let all = [];
  let isTogether = false;
  const of = (runId) => all.find((one) => one.runId === runId);
  const drawn = () => JSON.stringify(all.map(outside));
  function set(next, isTold = false) {
    const before = drawn();
    all = next;
    if (!isTold && !isTogether && drawn() !== before) onChange();
  }
  /** All that `work` changes is one change, told once and only when it is whole. */
  function together(work) {
    const before = drawn();
    isTogether = true;
    try { work(); } finally { isTogether = false; }
    if (drawn() !== before) onChange();
  }
  const change = (runId, more) => set(all.map((one) => (one.runId === runId ? { ...one, ...more } : one)));
  return {
    of,
    change,
    together,
    in: (folder) => all.filter((one) => one.folder === folder),
    /** What is in the way of an order: `running`, `may-still-run`, or null. A hold whose folder is not known could be in any. */
    against({ folder, taskId }) {
      const met = all.filter((one) => one.folder === folder || one.taskId === taskId || one.folder === null);
      return met.find(({ state }) => state === DOUBT)?.state ?? met[0]?.state ?? null;
    },
    /** Holds, or begins again to hold, as if nothing had been said of this run. */
    put(hold, more = {}) {
      const { promise: gone, resolve: leave } = Promise.withResolvers();
      const made = { ...outside({ ...hold, state: 'running' }), isSpent: false, hasEnded: false, isNamed: true, from: 0, gone, leave, ...more };
      if (of(hold.runId)) change(hold.runId, made); else set([...all, made]);
    },
    /** Its program is gone. The folder is held until it was looked at how the phase ended. */
    ended(runId) { of(runId)?.leave('stopped'); change(runId, { state: 'running', hasEnded: true }); },
    /** `isTold` when an event of the run says it at once. */
    free(runId, { answer = 'stopped', isTold = false } = {}) { of(runId)?.leave(answer); set(all.filter((one) => one.runId !== runId), isTold); },
    told: () => Object.freeze(all.map(outside)),
  };
}

/** Asks the program to stop a run now. Each request has a number: the later one knows more. */
function createStops({ given: { program, clock, note }, holds, runs }) {
  let asked = 0;
  const isAbout = (runId, number) => number >= (holds.of(runId)?.from ?? 0);
  function doubt(runId, number) {
    if (isAbout(runId, number) && holds.of(runId)?.hasEnded === false) holds.change(runId, { state: DOUBT });
  }
  /** The stop has settled: every process of the run is gone, whether the program says `run-ended` or not. */
  function settled(runId, number) {
    if (!isAbout(runId, number)) return 'not-known';
    if (runs.has(runId)) runs.get(runId).stopped(); else holds.free(runId);
    return 'stopped';
  }
  function now(runId) {
    asked += 1;
    const number = asked;
    holds.change(runId, { isSpent: true });
    const { gone } = holds.of(runId);
    const fails = (error) => { note('program-failed'); doubt(runId, number); throw error; };
    const request = () => Promise.resolve().then(() => program.stop(runId, 'now')).then(() => settled(runId, number), fails);
    const late = () => { note('program-late'); doubt(runId, number); return 'not-known'; };
    return inTime(clock, LONGEST_STOP_MS, () => Promise.race([gone, request()]), late);
  }
  return {
    now,
    /** For a start that failed, came late or was not wanted any more: whatever began has to go, and nobody waits for it. */
    again(hold) { holds.put(hold, { from: asked + 1 }); now(hold.runId).catch(() => {}); },
  };
}

/** The ids of runs, each for one run only. One that comes twice, or is no name, is refused: it never takes another's hold. */
function createIds(note) {
  const used = new Set();
  function take(runId) {
    if (!isName(runId) || used.has(runId)) { note('run-id-repeated'); return false; }
    used.add(runId);
    return true;
  }
  return {
    take,
    /** For what a program has left and has given no name. */
    make() {
      let number = 1;
      while (used.has(`left-${number}`)) number += 1;
      take(`left-${number}`);
      return `left-${number}`;
    },
  };
}

const NO_ANSWER = Symbol('no answer');
/**
 * What an earlier start of the app has left. A row that cannot be read is held with what could be read of it. As long as
 * nothing was answered, one hold of the port stands for all that could be there: it blocks every start, and it goes when
 * the program answers or when a person frees it.
 */
function createLeft({ given: { program, clock, note }, holds, ids }) {
  let isKnown = false;
  let asking = null;
  let unknown = null;
  const keep = (one, runId, isNamed) => holds.put({ ...one, runId }, { state: DOUBT, isNamed });
  const readRow = (raw) => { try { return readLeft(raw); } catch { return readLeft(null); } };
  function keepRow(one) {
    if (Object.values(one).includes(null)) note('left-unreadable');
    if (one.runId === null) { keep(one, ids.make(), false); return; }
    const known = holds.of(one.runId);
    if (ids.take(one.runId)) keep(one, one.runId, true);
    // The same row twice says one thing. With another folder it is another program.
    else if (!known?.isNamed || known.folder !== one.folder || known.taskId !== one.taskId) keep(one, ids.make(), false);
  }
  async function ask() {
    const late = () => { note('program-late'); return NO_ANSWER; };
    const answer = await inTime(clock, LONGEST_STOP_MS, () => program.left(), late).catch(() => { note('program-failed'); return NO_ANSWER; });
    // What the program names is there, also when a person has freed the hold in the meantime.
    if (Array.isArray(answer)) {
      const rows = answer.map(readRow);
      holds.together(() => { rows.forEach(keepRow); holds.free(unknown); });
      // Only now: who hears of the change and starts at once waits for this same answer, and meets every row.
      isKnown = true;
      return;
    }
    if (answer !== NO_ANSWER) note('left-unreadable');
    if (unknown === null) { unknown = ids.make(); keep(readLeft(null), unknown, false); }
  }
  return {
    isKnown: () => isKnown,
    ask() { asking ??= ask().finally(() => { asking = null; }); return asking; },
    /** A person has freed `runId`. When that stood for all that could be there, it is known now, and not asked again. */
    freed(runId) { if (runId === unknown) isKnown = true; },
  };
}

/** What has to be known just before a start: how the branch is, that the approval holds, and which results there are already. */
async function lookBefore(given, order) {
  const stays = BRANCH_STAYS.includes(order.phase);
  const branch = stays ? await branchOf(given, order) : null;
  // Without it nobody could say at the end that the branch is the same.
  if (stays && branch === null) return { reason: 'failed' };
  const approved = !needsApproval(order.phase) || (order.approval !== null && await answerOf(given, () => given.approved(order)));
  if (approved !== true) return { reason: approved === 'platform-not-read' ? approved : 'not-approved' };
  const results = await answerOf(given, () => given.resultsNow(order));
  // Without them nobody could tell the result of this run from an older one.
  return typeof results === 'string' ? { before: Object.freeze({ branch, results }) } : { reason: 'failed' };
}

/** Starts one phase whose folder is held. `runs` are those that go on, by their id. */
function createBeginning({ given, runs, tell, holds, stops }) {
  const { program, clock, note } = given;
  const isAsked = (id) => [...runs.values()].some(({ questions }) => questions.has(id));
  /** What the program answers in time, or null. A start that begins after that is stopped again, and holds its folder. */
  async function launch(run, hold, order) {
    const answer = Promise.resolve().then(() => program.start({ runId: hold.runId, order, say: run.take })).catch(() => { note('program-failed'); return null; });
    const late = () => { note('program-late'); answer.then((one) => { if (one?.state === 'started') stops.again(hold); }); return null; };
    return inTime(clock, LONGEST_START_MS, () => answer, late);
  }
  return async (order, hold) => {
    const { runId } = hold;
    const isSpent = () => holds.of(runId)?.isSpent !== false;
    const { reason, before } = await lookBefore(given, order);
    if (reason || isSpent()) { holds.free(runId); return no(reason); }
    const onGone = () => holds.ended(runId);
    const onOver = () => holds.free(runId, { isTold: runs.delete(runId) });
    const run = createRun({ runId, order, before, given, tell, isAsked, onGone, onOver });
    const answer = await launch(run, hold, order);
    if (answer?.state === 'started' && !isSpent()) {
      runs.set(runId, run);
      run.open();
      return Object.freeze({ state: 'started', runId });
    }
    run.drop();
    if (answer?.state === 'no') { holds.free(runId); return no(answer.reason); }
    // An end that was said before says that nothing is left, but not of a start that says now that it began.
    if (answer?.state === 'started' || holds.of(runId)?.hasEnded === false) stops.again(hold); else holds.free(runId);
    return no('failed');
  };
}

/** Frees a folder for a person. Who calls has written in the history who frees what, before it calls. */
function createRelease({ given: { program, note }, runs, holds, left }) {
  return async (folder, confirmation) => {
    const runId = readRelease(confirmation);
    if (runId === null) throw new TypeError('a folder is released from one run, by somebody, at a time');
    const held = holds.in(folder);
    const hold = held.find((one) => one.runId === runId);
    if (!hold) return held.length === 0 ? 'free' : 'other-run';
    if (hold.state !== DOUBT) return 'running';
    left.freed(runId);
    holds.free(runId, { answer: 'not-known', isTold: runs.has(runId) });
    runs.get(runId)?.giveUp();
    if (hold.isNamed) Promise.resolve().then(() => program.forget(runId)).catch(() => note('program-failed'));
    return 'released';
  };
}

/** Starts phases, stops runs, and says which folders are held. `left` is asked at once, and before a start until it is known. */
export function createStarts({ given, runs, tell }) {
  const { program, clock, note, newId } = given;
  const holds = createHolds(() => tell(holdsChanged(clock.now())));
  const ids = createIds(note);
  const stops = createStops({ given, holds, runs });
  const left = createLeft({ given, holds, ids });
  const begin = createBeginning({ given, runs, tell, holds, stops });
  const firstAnswer = left.ask();
  return {
    holds: holds.told,
    /** The same, when the program has said once what was left, or has not in ten seconds. Until then `holds` cannot know of it. */
    heldNow: () => firstAnswer.then(holds.told),
    async start(raw) {
      const order = readOrder(raw);
      if (order === null) return no('failed');
      if (order.limitUsd === null) return no('no-limit');
      if (!left.isKnown()) await left.ask();
      const inTheWay = holds.against(order);
      if (inTheWay !== null) return no(inTheWay);
      const { folder, taskId, phase } = order;
      const runId = newId();
      if (!ids.take(runId)) return no('failed');
      const hold = Object.freeze({ folder, taskId, phase, runId, since: timeOf(clock.now()) });
      holds.put(hold);
      return begin(order, hold);
    },
    /** `stopped` when nothing of the run is left. It fails when the program says that it could not. */
    async stop(runId, when) {
      if (!left.isKnown() && !holds.of(runId)?.isNamed) await left.ask();
      const hold = holds.of(runId);
      if (!hold) return left.isKnown() ? 'over' : 'not-known';
      // The program could not know which one is meant.
      if (!hold.isNamed) return 'not-known';
      if (hold.hasEnded) return hold.gone;
      if (when === 'now') return stops.now(runId);
      // One that has no phase to end cannot be asked to stop after it.
      if (!runs.has(runId)) return 'not-known';
      const request = async () => { await program.stop(runId, when); return 'asked'; };
      return inTime(clock, LONGEST_STOP_MS, () => Promise.race([hold.gone, request()]), () => { note('program-late'); return 'not-known'; });
    },
    release: createRelease({ given, runs, holds, left }),
  };
}
