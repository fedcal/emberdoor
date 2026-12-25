/**
 * New tasks on GitHub and on Jira (slices W3 and J2): one that is typed, one that was only on this computer, and the parts of one that is divided.
 * All of them go the same way. **Each is a task of this computer first**, under a key of its own, so that an answer that never
 * comes leaves something in the list, and nobody can take it for another one. It goes through the `writes` of the tasks, which shows, asks,
 * sends once and reads back, and as soon as it has a number it takes the key of the platform (place.mjs).
 *
 * When nothing has left the computer, nothing that the person did not ask for stays: a task that was made for the sending goes away.
 */
import { access } from 'node:fs/promises';
import path from 'node:path';
import { createGithubPlaces } from '../../computer/tasks/github-places.mjs';
import { createGithubRead } from '../../computer/tasks/github-read.mjs';
import { createJiraProgram } from '../../computer/tasks/jira-program.mjs';
import { freeKeys } from '../../computer/tasks/local-key.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { isDraft, isOnlyHere, localRecord, localTask, sourceAt } from '../../core/tasks/create.mjs';
import { conditionsFor, isSplit, partsOf } from '../../core/tasks/split.mjs';
import { idNow, placeAll } from './place.mjs';
import { pageOf, placesIn, waysOf } from './platforms.mjs';
import { after, createRoad } from './road.mjs';

/** Each reads the platform, and counts for the person: a page that asks again and again is stopped. */
const SELDOM = { most: 30, within: 60_000 };
const isWord = (value) => typeof value === 'string' && value.length <= 300;

/** The place of the open project on the platform that the window names, or null. The window never says the place. */
async function placeOn(given, folder, provider) {
  if (!['github', 'jira'].includes(provider)) throw new CommandError('unexpected');
  return (await placesIn(given, folder))[provider];
}

/** The task of a write, as the project that is open has it, or null. The list of the writes is one for all the projects. */
const recordOf = async ({ store, history }, task) => (task?.startsWith('local:') ? store.read(await idNow(history, task)).catch(() => null) : null);

/**
 * What is not over: `{ writeId, id, key, title, provider, account, at, outcome, calls }`, only of the tasks of the project that is open. One
 * that is all done is here only while its task has no place under its number: after that nothing of it is left to say.
 */
async function unfinished(services, writes) {
  const found = [];
  for (const { task, ...write } of writes) {
    const record = await recordOf(services, task);
    if (record && (write.outcome !== 'done' || isOnlyHere(record))) found.push({ ...write, id: record.id, key: record.key, title: record.fields.title.read, provider: sourceAt(write.place).provider });
  }
  return found;
}

/** The task that a request names, and what is asked of it. */
async function wanted(given, request) {
  const folder = given.project.seen(request);
  const { provider, board = null, kind = null, assignee = null } = request;
  const isBoard = board === null || (isWord(board?.id) && (board.status === null || isWord(board.status)));
  if (!isBoard || [kind, assignee].some((one) => one !== null && !isWord(one))) throw new CommandError('unexpected');
  const place = await placeOn(given, folder, provider);
  // What was chosen is sent or refused: it is never left out in silence.
  if (provider === 'jira' && (board !== null || assignee !== null)) throw new CommandError('unexpected');
  return { folder, choice: { provider, place, board: board && { id: board.id, status: board.status }, kind, assignee } };
}
/** Why nothing can be shown for this choice, or null. Jira always wants a type. */
const refusedBy = ({ provider, place, kind }) => (place === null ? { state: 'no-platform' } : provider === 'jira' && kind === null ? { state: 'no', reason: 'not-allowed', detail: 'no-kind' } : null);

/** What is divided and its parts. `isThere` says whether the parts can be made in the place where the task is. */
async function wholeOf({ tasks }, { id, split, typed = '' }, isThere) {
  if (typeof typed !== 'string') throw new CommandError('unexpected');
  const task = await tasks.store.read(String(id));
  const conditions = task ? conditionsFor(task, typed) : [];
  if (!isSplit(split, conditions) || !isThere(task)) throw new CommandError('unexpected');
  return { task, parts: partsOf(split, conditions) };
}

const fresh = (records, of = null) => ({ records, of, isSaved: false, isOut: false });
/** The page can still be about a task that has just taken its number: it is told which one. */
async function movedOn(road, id) {
  const made = id.startsWith('local:') ? await road.already(id, road.withGuard()) : null;
  if (!made) throw new CommandError('unexpected');
  return { state: 'no', reason: 'not-allowed', detail: 'made-already', ...made };
}

function preparing(given, road, draw) {
  const { project, tasks } = given;
  const recordsFor = async (folder, parts) => {
    const keys = await freeKeys(folder, tasks.store, { count: parts.length, draw });
    project.need();
    return parts.map((part, i) => localRecord(keys[i], { title: part.title, text: '', conditions: part.conditions }));
  };
  return {
    /** Of a task that is here already the words come from its record, and never from the window. */
    async one(request) {
      const { folder, choice } = await wanted(given, request);
      if (refusedBy(choice)) return refusedBy(choice);
      if (request.id === null || request.id === undefined) {
        if (!isDraft(request.draft)) throw new CommandError('unexpected');
        const [key] = await freeKeys(folder, tasks.store, { draw });
        const record = localTask(key, { ...request.draft, kind: null });
        return road.prepare(folder, record, fresh([record]), choice);
      }
      const id = String(request.id);
      const record = await tasks.store.read(id);
      if (!record) return movedOn(road, id);
      if (!isOnlyHere(record)) throw new CommandError('unexpected');
      return road.prepare(folder, record, { ...fresh([]), isSaved: true, isOut: true }, choice);
    },
    /** All the parts are read and shown together; each is sent with a yes of its own. */
    async parts(request) {
      const { folder, choice } = await wanted(given, request);
      if (refusedBy(choice)) return refusedBy(choice);
      const { task, parts } = await wholeOf(given, request, ({ source }) => source.provider === choice.provider && source.place === choice.place);
      const group = fresh(await recordsFor(folder, parts), { id: task.id, key: task.key });
      const ready = [];
      for (const record of group.records) {
        const answer = await road.prepare(folder, record, group, choice);
        if (answer.state !== 'ready') return answer;
        ready.push(answer);
      }
      return { state: 'ready', parts: ready };
    },
    /** The parts of a task of this computer stay here with it. Nothing is sent. */
    async partsHere(request) {
      const folder = project.seen(request);
      const { task, parts } = await wholeOf(given, request, isOnlyHere);
      const group = fresh(await recordsFor(folder, parts), { id: task.id, key: task.key });
      await road.keeping.save(group);
      for (const { id, key, fields } of group.records) await tasks.history.add(task.id, { what: 'split', id: `split:${id}`, part: { id, key, title: fields.title.read } });
      road.news();
      return { parts: group.records.map(({ id, key, fields }) => ({ id, key, title: fields.title.read })) };
    },
  };
}

/** A task of the list, and whether the project has papers of it under its key of this computer: they do not follow it by themselves. */
async function lookedAt({ tasks }, folder, id) {
  const task = await tasks.store.read(String(id));
  const papers = task && isOnlyHere(task) ? path.join('docs', 'tasks', task.key) : null;
  const isThere = papers && await access(path.join(folder, papers)).then(() => true, () => false);
  return { task, papers: isThere ? papers : null };
}

/** The write of a new task that a request names. */
function finding({ store, history, writes }) {
  async function find(writeId) {
    const open = await writes.open();
    const one = open.state === 'ok' ? open.writes.find((write) => write.writeId === writeId && write.kind === 'create') : null;
    if (!one) throw new CommandError('unexpected');
    return one;
  }
  /**
   * The same, only when the open project has its task: for what sends, and for what says which number the task has, because only the
   * tasks of the open project are compared then. A write of another one can hold a task here, so it can be looked at and let go from here.
   */
  async function findOwn(writeId) {
    const one = await find(writeId);
    if (!await recordOf({ store, history }, one.task)) throw new CommandError('unexpected');
    return one;
  }
  return { find, findOwn };
}

/** The writes that are not over, and the three things that a person can do with one. Each names it by its `writeId`. */
function finishing({ tasks: { store, history, writes } = {} }, road) {
  const { find, findOwn } = finding({ store, history, writes });
  return {
    async all() {
      const answer = await writes.open();
      const open = answer.state === 'ok' ? answer.writes.filter(({ kind }) => kind === 'create') : [];
      const guarded = road.withGuard();
      const placed = await placeAll({ ...guarded, skip: road.sending, open }).catch((error) => { if (error instanceof CommandError) throw error; return []; });
      if (placed.length > 0) road.news();
      const now = open.filter(({ task }) => !road.sending.has(task));
      return { state: answer.state, writes: await unfinished({ store, history }, now), placed: placed.map(({ id, key }) => ({ id, key })) };
    },
    /** What is left of one that stopped half way, shown again. The task has its number already. */
    async resume(folder, writeId) {
      const { task, place } = await findOwn(writeId);
      const answer = await writes.resume(writeId);
      if (answer.state !== 'ready') return answer;
      road.previews.set(answer.preview.id, { folder, group: { records: [], of: null, isSaved: true, isOut: true }, id: task, place });
      return { state: 'ready', id: task, provider: sourceAt(place).provider, preview: answer.preview };
    },
    async look(writeId) {
      const { task, place } = await find(writeId);
      const guarded = road.withGuard();
      const result = await writes.look(writeId);
      const answer = { result, ...(await after(task, place, result, guarded)) };
      road.news();
      return answer;
    },
    /** The person points at one that looks the same. `said` and `ended` are the only answers after which the task may have a number. */
    async itIsThis(writeId, number) {
      const { task, place } = await findOwn(writeId);
      const guarded = road.withGuard();
      const { answer, result } = await writes.itIsThis(writeId, number);
      const known = ['said', 'ended'].includes(answer) ? await after(task, place, result, guarded) : { placed: null };
      road.news();
      return { answer, result, ...known };
    },
    /** Null is for a list that cannot be read: it begins anew, after a question of its own. */
    async letGo(writeId) { if (writeId !== null) await find(writeId); return { answer: await writes.letGo(writeId) }; },
  };
}

/**
 * A refusal that names a write to look at first, with `elsewhere`: the folder of the project that has its task, when the open one does not.
 * It can be decided only there. Without one that is known the answer stays as it was: this only tells. What another project can hold here is
 * a new task without a number, so the one of that write is still under its key of this computer.
 */
async function withFolder({ tasks: { store, writes } }, folder, answer) {
  if (!answer.writeId) return answer;
  try {
    const { task } = (await writes.open()).writes.find(({ writeId }) => writeId === answer.writeId);
    const having = (await store.folders()).filter(({ tasks }) => tasks.some(({ id }) => id === task)).map((one) => one.folder);
    return having.length === 0 || having.includes(folder) ? answer : { ...answer, elsewhere: having[0] };
  } catch { return answer; }
}

/** `places`, `platforms` and `draw` are for the tests. */
export function commands(given, { places = createGithubPlaces(given), platforms = { github: createGithubRead(given), jira: createJiraProgram(given) }, draw } = {}) {
  const { project, openListed } = given;
  const road = createRoad(given, platforms);
  const prepare = preparing(given, road, draw);
  const finish = finishing(given, road);
  const here = (act) => async (request) => act(project.seen(request), request);
  const told = (act) => async (folder, request) => withFolder(given, folder, await act(request));
  return {
    'taskCreate.ways': limited(here((folder) => waysOf(given, folder, { places, jira: platforms.jira })), SELDOM),
    'taskCreate.task': here((folder, { id }) => lookedAt(given, folder, id)),
    'taskCreate.open': here(() => finish.all()),
    'taskCreate.prepare': limited(here(told(prepare.one)), SELDOM),
    'taskCreate.prepareParts': limited(here(told(prepare.parts)), SELDOM),
    'taskCreate.keepParts': project.changing(limited(prepare.partsHere, SELDOM)),
    'taskCreate.send': project.changing(here((folder, { previewId }) => road.send(folder, previewId))),
    'taskCreate.resume': here((folder, { writeId }) => finish.resume(folder, writeId)),
    'taskCreate.look': here((_, { writeId }) => finish.look(writeId)),
    'taskCreate.itIsThis': limited(here((_, { writeId, number }) => finish.itIsThis(writeId, number)), SELDOM),
    'taskCreate.letGo': here((_, { writeId }) => finish.letGo(writeId)),
    /** The address is made here: the window says only a number, and on which platform. */
    'taskCreate.page': here(async (folder, { provider, number }) => openListed(pageOf(await placeOn(given, folder, provider), number))),
  };
}
