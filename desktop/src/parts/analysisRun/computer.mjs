/**
 * The analysis that the team makes (E-11 and E-12): what is there before it starts, the start in a folder of its own, what is
 * known while it goes on, and its end, which is seen here so that it needs no page to be open.
 *
 * Every start asks the person in a dialog of the system: that is the engine's, and its no is an answer. A run is written down
 * for each task of each folder, so that an app that was closed knows what had begun.
 */
import { createReading } from '../../computer/engine/reading.mjs';
import { createTaskText } from '../../computer/engine/task-text.mjs';
import { createTeamProgram } from '../../computer/engine/team-program.mjs';
import { createWorktrees } from '../../computer/engine/worktree.mjs';
import { createAnalysisBranch } from '../../computer/tasks/analysis-branch.mjs';
import { createDigest } from '../../computer/tasks/digest.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { blockedBy, chaptersIn, isAway, ordersIn, textFor } from '../../core/engine/analysis-run.mjs';
import { DEPTHS, isHoldsChanged } from '../../core/engine/events.mjs';
import { inTheWayOf } from '../../core/engine/order-rules.mjs';
import { emptyRoom, enter } from '../../core/engine/room.mjs';
import { limited } from '../../core/limit.mjs';
import { branchOf, LANGUAGES, pathOf } from '../../core/tasks/analysis.mjs';
import { stepOf } from '../../core/tasks/step-of.mjs';
import { textToHash } from '../../core/tasks/task.mjs';
import { createRecords } from '../../services/records.mjs';
import { createFinish } from './finish.mjs';

const SELDOM = { most: 5, within: 60_000 };
const LONGEST_NOTE = 4_000;
const { sha256 } = createDigest();
/** Of what an approval is about: the title, the text and the conditions (interface 1.3). */
const digestOf = (task) => sha256(textToHash(task));
const GOING = ['going', 'ended'];
/** A task of a project. */
const idOf = (folder, taskId) => JSON.stringify([folder, taskId]);

/** What is known of the runs since the app was opened: the last room of each task. */
function createRooms({ engine, onNews, onOver }) {
  const rooms = new Map();
  engine.subscribe((news) => {
    if (isHoldsChanged(news)) return;
    const before = rooms.get(news.taskId);
    const next = enter(before?.runId === news.runId ? before : emptyRoom(), news);
    if (next === before) return;
    rooms.set(news.taskId, next);
    onNews();
    if (next.ended !== null) onOver(next);
  });
  return (taskId, runId) => { const room = rooms.get(taskId); return room?.runId === runId ? room : null; };
}

/** The run of each task as it is on the disk: `{ runId, folder, depth, team, leftOut, digest, before, since, state, why, number, hasDraft }`. `digest` is that of the text that the agents were given, `before` that of the document that was there already, or null. */
function createNotes(dataStore) {
  const records = createRecords(dataStore, { collection: 'analysis-runs', format: 1 });
  return {
    async read(project, task) { const { state, value, aside } = await records.load(idOf(project, task)); return state === 'found' && !aside && typeof value?.runId === 'string' ? value : null; },
    write: (project, task, value) => records.save(idOf(project, task), value),
  };
}

function howEnded({ phase, cause, ended }) {
  if (phase === 'completed') return { state: 'ended' };
  if (ended === 'stopped') return { state: 'stopped', why: 'stopped' };
  return { state: 'failed', why: ended === 'finished' && cause === 'blocked' ? 'blocked' : ended };
}

/**
 * The end of each run, once, in the project that it is of. With another project open it waits until the task is read there again.
 * When it cannot be written down, as on a full disk, that is told once, and it is tried again only when a person asks: each
 * news makes the page read, so a read that tried again would never end.
 *
 * `mayWrite(folder, taskId, note)`: whether nobody can be at work where a run was left. It is asked for no other end.
 */
function createEnds({ project, tasks, notes, finish, tell, mayWrite }) {
  const running = new Map();
  /** The runs whose end could not be written down. */
  const failed = new Set();
  async function end(folder, taskId, room) {
    const note = await notes.read(folder, taskId);
    if (!note || !GOING.includes(note.state)) return;
    if (room && room.runId !== note.runId) return;
    // Without a room it is of an earlier start of the app: a person asked for the document, and how it ended stays unknown.
    const isLeft = note.state === 'going' && !room;
    const how = isLeft ? { state: 'ended', isEndKnown: false } : note.state === 'ended' ? { state: 'ended' } : howEnded(room);
    if (!isLeft) await notes.write(folder, taskId, { ...note, ...how });
    if (how.state === 'ended' && project.folder() === folder) {
      const task = await tasks.store.read(taskId);
      const care = isLeft ? { mayWrite: () => mayWrite(folder, taskId, note), isEndKnown: false } : {};
      const done = task ? await finish(folder, task, note, care).catch(() => ({ state: 'refused', why: 'not-saved', number: null, hasDraft: false })) : { state: 'refused', why: 'task-gone' };
      // Somebody may be at work there after all: the note stays as it was.
      if (done !== null) await notes.write(folder, taskId, { ...note, ...how, ...done });
    }
    tell('analysisRun');
    tell('task');
  }
  function once(folder, taskId, runId, room) {
    const id = idOf(folder, taskId);
    if (running.has(id)) return running.get(id);
    failed.delete(runId);
    const work = end(folder, taskId, room).then(() => true, () => { failed.add(runId); return false; });
    running.set(id, work.then((isDone) => { running.delete(id); if (!isDone) tell('analysisRun'); }));
    return running.get(id);
  }
  return { once, isOpen: (folder, taskId) => running.has(idOf(folder, taskId)), hasFailed: (runId) => failed.has(runId) };
}

const repositoryOf = ({ state }) => (state === 'ok' ? null : state);

function createAsking({ project, tasks, engine, ask, reading, step }) {
  const teamOf = async (folder, depth) => (await ask(folder, { ask: 'analysis-team', depth })).agents.map(({ id, available }) => ({ id, available }));
  async function now(folder, task) {
    const [facts, read, check] = await Promise.all([tasks.facts.read(task.id), reading(folder), engine.check(folder)]);
    const { program, signedIn, plugins } = check;
    return { orders: ordersIn(task, sha256), hasText: Boolean(task.fields.text.read?.trim()), reading: read, engine: { program, signedIn, plugins }, step: step(facts).action, hasAnalysis: facts.analysis !== null };
  }
  return {
    now, teamOf,
    /** All that the page shows before the start. A team that nobody can say is null. */
    async page({ folder, task }) {
      const [it, ...all] = await Promise.all([now(folder, task), ...DEPTHS.map((depth) => teamOf(folder, depth).catch(() => null))]);
      project.seen({ project: folder });
      return { ...it, comments: task.comments.length, byDepth: Object.fromEntries(DEPTHS.map((depth, i) => [depth, all[i]])), where: { branch: branchOf(task.key), files: LANGUAGES.map((language) => pathOf(task.key, language)) } };
    },
  };
}

/** What the port says when nothing of a run is left. */
const GONE = ['stopped', 'over'];

/** `beginning` has the tasks for which a start is being made, by project. */
function createStart({ asking, worktrees, texts, engine, notes, now, beginning, isEnding }) {
  const refused = (reason) => ({ outcome: 'not-started', reason });

  /** Without its note nobody could follow or stop the run, and its document would be lost: it is stopped at once, before it costs more. */
  async function keep({ folder, task }, note) {
    try { await notes.write(folder, task.id, note); return { outcome: 'started', runId: note.runId }; } catch {
      const said = await engine.stop(note.runId, 'now').catch(() => 'not-known');
      return refused(GONE.includes(said) ? 'not-kept' : 'may-still-run');
    }
  }

  async function begin({ folder, task }, { depth, choices, note, limit }) {
    if (!DEPTHS.includes(depth) || typeof note !== 'string' || note.length > LONGEST_NOTE) throw new CommandError('unexpected');
    const it = await asking.now(folder, task);
    if (blockedBy({ ...it, choices: { ...choices }, note, limit, repository: repositoryOf(it.reading) }).length > 0) throw new CommandError('analysisRun-not-ready');
    const team = await asking.teamOf(folder, depth);
    // Nobody takes the place of who is missing, and the check of the security is in every depth.
    if (team.some(isAway)) throw new CommandError('analysisRun-team');
    // Before anything is written: whoever is at work there keeps the files and the branch that they began with.
    const there = await worktrees.analysisFolder(folder, task.key);
    await engine.heldNow();
    const held = inTheWayOf(engine.holds(), { taskId: task.id, folder: there });
    if (held !== null) return refused(held);
    const place = await worktrees.analysis(folder, task.key);
    if (place.state !== 'ready') return { outcome: 'no-folder', reason: place.reason, folder: place.folder ?? null };
    // A document of an earlier run is not the work of this one. When it cannot be read nobody can tell them apart, and the note does not say it.
    const before = await texts.read(place.folder, task.key).then((found) => (found ? sha256(found.text) : null), () => undefined);
    const without = it.orders.filter(({ id }) => choices[id] === 'without');
    const materials = await texts.write(place.folder, task.key, { text: textFor(task, { without }), note });
    const order = { taskId: task.id, phase: 'analysis', folder: place.folder, team: team.map(({ id }) => id), materials, approval: null, resume: null, limitUsd: limit, depth };
    const said = await engine.start(order);
    if (said.state !== 'started') return said.reason === 'declined' ? { outcome: 'declined' } : refused(said.reason);
    return keep({ folder, task }, { runId: said.runId, folder: place.folder, depth, team: order.team, leftOut: without.map(({ place: where }) => where), digest: digestOf(task), before, since: now().toISOString(), state: 'going', why: null, number: null, hasDraft: false });
  }

  return async function start(of, request) {
    // The dialog of the first can be open: the files that it was asked about are not changed under it.
    const id = idOf(of.folder, of.task.id);
    if (beginning.has(id) || isEnding(of.folder, of.task.id)) return refused('running');
    beginning.add(id);
    try { return await begin(of, request); } finally { beginning.delete(id); }
  };
}

/**
 * How far the run of a task is, for the page: `read`, by which a run whose end was not looked after yet is looked after now. And
 * `save`, what a person asks for: an end that could not be written down, or the document of a run that was left.
 */
const chaptersOf = (found) => chaptersIn(found?.text ?? null, found?.language);
function createReader({ engine, notes, texts, roomOf, ends, beginning }) {
  /**
   * A run that is written down as going, and of which nobody has heard since the app was opened, was cut short, unless a program may still be
   * there: of the task, in its folder, or nobody knows where. It is `left` when its document has every part and is not the one that was there
   * before it began: then nobody knows whether it had ended, and what was paid for is there.
   */
  function stateOf(taskId, note, room, found) {
    if (note.state === 'ended') return 'finishing';
    if (note.state !== 'going') return note.state;
    const holds = engine.holds();
    const hold = holds.find(({ runId }) => runId === note.runId);
    if (hold?.state === 'may-still-run') return 'not-known';
    if (room?.ended) return 'finishing';
    if (hold || room) return 'going';
    if (inTheWayOf(holds, { taskId, folder: note.folder }) !== null) return 'not-known';
    const { written, total } = chaptersOf(found);
    return written.length === total && note.before !== undefined && note.before !== sha256(found.text) ? 'left' : 'interrupted';
  }
  /** An end is looked after by itself once. After a failure, and for a document that was left, only when a person asks. */
  function stateNow(known, isOpen, runId) {
    if (!['finishing', 'left'].includes(known)) return known;
    return isOpen ? 'finishing' : ends.hasFailed(runId) ? 'not-closed' : known;
  }
  async function look({ folder, task }) {
    const note = await notes.read(folder, task.id);
    if (!note) return null;
    // Just after a start of the app the engine does not know yet what is still at work.
    if (note.state === 'going') await engine.heldNow();
    const found = note.state === 'saved' ? null : await texts.read(note.folder, task.key).catch(() => null);
    const room = roomOf(task.id, note.runId);
    return { note, room, found, state: stateNow(stateOf(task.id, note, room, found), ends.isOpen(folder, task.id), note.runId) };
  }
  async function read({ folder, task }) {
    const it = await look({ folder, task });
    if (!it) return { run: null, room: null, questions: [], chapters: null };
    const { note, room, found, state } = it;
    if (state === 'finishing') ends.once(folder, task.id, note.runId, room);
    const questions = state !== 'going' ? [] : await Promise.all((room?.questions ?? []).map(async (one) => { const what = await engine.question(one.id); return what && { ...what, id: one.id, worker: one.worker }; }));
    return { run: { ...note, state, isTextChanged: note.digest !== digestOf(task) }, room, questions: questions.filter(Boolean), chapters: state === 'saved' ? null : chaptersOf(found) };
  }
  /** The outcome is how the run is afterwards. While a start is being made for the task nothing is saved. */
  async function save({ folder, task }) {
    const it = await look({ folder, task });
    if (!it) throw new CommandError('analysisRun-no-run');
    if (!['left', 'not-closed', 'finishing'].includes(it.state) || beginning.has(idOf(folder, task.id))) return { outcome: it.state };
    await ends.once(folder, task.id, it.note.runId, it.room);
    return { outcome: (await look({ folder, task })).state };
  }
  return { read, save };
}

/** Only a run and a question of the task that is shown are stopped and answered. */
function createCalls({ engine, notes, roomOf }) {
  async function stop({ folder, task }, { runId }) {
    const note = await notes.read(folder, task.id);
    if (!note || note.runId !== runId) throw new CommandError('analysisRun-no-run');
    return { outcome: await engine.stop(runId, 'now').catch(() => 'not-known') };
  }
  async function answer({ folder, task }, { question, reply }) {
    const note = await notes.read(folder, task.id);
    const isMine = note && roomOf(task.id, note.runId)?.questions.some(({ id }) => id === question);
    if (!isMine) throw new CommandError('analysisRun-no-question');
    return { outcome: await engine.answer(question, reply) };
  }
  return { stop, answer };
}

export function commands(given, more = {}) {
  const { project, tasks, engine, dataStore, tell } = given;
  const { ask = createTeamProgram({ describe: given.workbench.describe }), stepOf: step = stepOf, now = () => new Date() } = more;
  const [branch, worktrees, texts, notes] = [createAnalysisBranch(given), createWorktrees(given), createTaskText(), createNotes(dataStore)];
  const beginning = new Set();
  const mayWrite = (folder, taskId, note) => !beginning.has(idOf(folder, taskId)) && inTheWayOf(engine.holds(), { taskId, folder: note.folder }) === null;
  const ends = createEnds({ project, tasks, notes, tell, mayWrite, finish: createFinish({ tasks, branch, worktrees, texts, now }) });
  /** The project of each run that began here. */
  const homes = new Map();
  const roomOf = createRooms({ engine, onNews: () => tell('analysisRun'), onOver: (room) => { if (homes.has(room.runId)) ends.once(homes.get(room.runId), room.taskId, room.runId, room); } });
  const asking = createAsking({ project, tasks, engine, ask, reading: createReading(given), step });
  const { read, save } = createReader({ engine, notes, texts, roomOf, ends, beginning });
  const { stop, answer } = createCalls({ engine, notes, roomOf });
  const begin = createStart({ asking, worktrees, texts, engine, notes, now, beginning, isEnding: ends.isOpen });

  const about = (act) => async (request) => {
    const folder = project.seen(request);
    const task = await tasks.store.read(request.id);
    if (!task) throw new CommandError('task-gone');
    project.seen(request);
    return act({ folder, task }, request);
  };

  async function start(of, request) {
    const { runId, ...said } = await begin(of, request);
    if (runId) {
      homes.set(runId, of.folder);
      // It may have ended while it was written down.
      const room = roomOf(of.task.id, runId);
      if (room?.ended) ends.once(of.folder, of.task.id, runId, room);
      tell('analysisRun');
      tell('task');
    }
    return said;
  }
  return {
    'analysisRun.read': about(read),
    'analysisRun.ask': about(asking.page),
    'analysisRun.start': project.changing(limited(about(start), SELDOM)),
    'analysisRun.save': project.changing(about(save)),
    'analysisRun.stop': about(stop),
    'analysisRun.answer': about(answer),
  };
}
