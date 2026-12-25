/**
 * Matching the steps to the states of the platform (screen E-03): of Jira when the project keeps its tasks there, else of the board,
 * read with the person's `gh`. The file has one map, so it is of one platform. Nothing is ever created or changed there. What counts is tracker.json on the main branch; what is chosen is
 * written in the working folder, by slice F4, after its difference was shown. It also gives the fact `mapped` of a task.
 */
import { createGithubRead } from '../../computer/tasks/github-read.mjs';
import { createJiraProgram } from '../../computer/tasks/jira-program.mjs';
import { createMainBranchFile } from '../../computer/tasks/main-branch-file.mjs';
import { createProjectFileWriter } from '../../computer/tasks/project-file-writer.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { changesIn } from '../../core/line-changes.mjs';
import { limited } from '../../core/limit.mjs';
import { plain } from '../../core/plain.mjs';
import { COVER, withoutTokens } from '../../core/secrets.mjs';
import { jiraIn, trackerOf } from '../../core/tasks/jira-task.mjs';
import { TRACKER_NAME } from '../../core/tasks/rules.mjs';
import { chosenOf, disagreementsIn, extraStates, leftOut, mapsOf, nextText, proposalFor, readMap, wordsFor } from '../../core/tasks/state-map.mjs';
import { jiraStates } from './jira-states.mjs';

/** A reading asks the platform, and it counts for the person. */
const SELDOM = { most: 10, within: 60_000 };

const linesOf = (before, after) => changesIn(before ?? '', after ?? '').lines.map((line) => (line.text === undefined ? line : { ...line, text: withoutTokens(line.text, COVER) }));
const sameMain = (one, other) => one.state === other.state && one.text === other.text;
const kept = (map, states) => Object.fromEntries(Object.entries(map).filter(([, state]) => states.includes(state)));

/** For each state, how many tasks of the platform have it and the id of one of them; null when the records could not all be read, never a zero. */
async function heldIn(store, provider) {
  try {
    const { tasks, whole } = await store.entries();
    if (!whole) return null;
    const held = new Map();
    for (const { id } of tasks) {
      const task = await store.read(id);
      const state = task?.source.provider === provider ? task.fields.state.read : null;
      if (state !== null) held.set(state, { id: held.get(state)?.id ?? id, count: (held.get(state)?.count ?? 0) + 1 });
    }
    return Object.fromEntries(held);
  } catch {
    return null;
  }
}

/** The boards of the repository and the states of one, or why they could not be read. */
async function onBoards({ github: { places, states } }, wanted) {
  const list = await places();
  if (list.state === 'not-read') return { provider: 'github', reason: list.reason };
  const boards = list.value.filter(({ kind }) => kind === 'project').map(({ id, name }) => ({ id, name: plain(name) }));
  const board = boards.find(({ id }) => id === wanted) ?? boards[0] ?? null;
  if (!board) return { boards, board, states: null };
  const read = await states(board.id);
  return read.state === 'not-read' ? { provider: 'github', reason: read.reason } : { boards, board, states: read.value };
}

/** The same for Jira, which has no boards here. `file` is what the project says already: its states are never lost because no task has them. */
async function onJira({ jira }, held, file) {
  if (held === null) return { provider: 'jira', error: 'task-damaged' };
  return { boards: [], board: null, isFound: true, ...(await jiraStates(jira, held, file)) };
}

/** What the fields start from: the file of the folder, else what counts, else a proposal by the names. */
function startOf(working, maps, options, extra) {
  const states = options ?? [];
  const readable = [...states, ...extra];
  const from = (source, { map, others }) => ({
    source, choice: { map: kept(map, states), others: Object.fromEntries(Object.entries(others).filter(([state]) => readable.includes(state))) },
    // Without the options of a board nobody knows what it has, so nothing is said to be gone.
    gone: options ? [...new Set([...Object.values(map), ...Object.keys(others)])].filter((state) => !readable.includes(state)) : [],
  });
  if (working.state === 'read') return from('file', working);
  if (maps.state === 'known' && maps.source !== 'none') return from(maps.source, maps);
  return from('proposal', { map: proposalFor(states), others: {} });
}

/**
 * What is written for a choice. Without the options of a board no step can be chosen, so what the file says of the steps
 * stays, and so does the meaning of a state that the page did not offer.
 */
function toWrite(chosen, { filed, extra }) {
  if (!filed) return chosen;
  const unoffered = Object.entries(filed.others).filter(([state]) => !extra.includes(state));
  return { map: filed.map, others: { ...Object.fromEntries(unoffered), ...chosen.others } };
}

/** `{ page, seen }`: what the window draws, and what a choice made on it is checked against. */
async function pageOf({ delivery, tasks }, { platforms, mainBranchFile, projectFileWriter }, folder, wanted) {
  const none = (page) => ({ page, seen: null });
  const { state, repository } = await delivery.read(folder);
  const old = state === 'found' ? await delivery.text(folder) : null;
  const provider = trackerOf(old);
  if (state !== 'found' || (provider === 'github' && !repository)) return none({ state: 'no-platform' });
  if (jiraIn(old).state === 'no-site') return none({ state: 'failed', provider, reason: 'bad-site' });
  const board = provider === 'github' ? await onBoards(platforms, wanted) : null;
  if (board?.reason) return none({ state: 'failed', provider, reason: board.reason });
  const [working, main] = await Promise.all([projectFileWriter.read(folder, TRACKER_NAME), mainBranchFile.read(folder, TRACKER_NAME)]);
  const workingMap = working.problem ? null : readMap(working.text);
  if (!workingMap || workingMap.state === 'damaged') return none({ state: 'unreadable', problem: working.problem ?? 'damaged' });
  const maps = mapsOf({ found: main, delivery: old });
  const held = await heldIn(tasks?.store, provider);
  const found = board ?? await onJira(platforms, held, workingMap.state === 'read' ? workingMap : maps);
  if (found.error) return none({ state: 'failed', provider, error: found.error });
  const { states } = found;
  const counts = held && Object.fromEntries(Object.entries(held).map(([one, { count }]) => [one, count]));
  const extra = extraStates(states, Object.keys(counts ?? {}));
  const start = startOf(workingMap, maps, states, extra);
  return {
    seen: { folder, provider, main, working: working.text, old, states: states ?? [], extra, counts, filed: states ? null : workingMap },
    page: {
      state: 'read', provider, isFound: found.isFound ?? false, partly: found.partly ?? null, boards: found.boards, board: found.board, options: states, extra, counts,
      ...start,
      main: { state: main.state, branch: main.branch ?? null },
      differs: ['read', 'absent'].includes(main.state) ? main.text !== working.text : null,
      // Without a tracker.json on the main branch there is nothing to compare but what the fields start from.
      disagreements: maps.source === 'tracker' ? maps.disagreements : disagreementsIn(start.choice, old),
    },
  };
}

function createPage(given, adapters) {
  const { mainBranchFile, projectFileWriter } = adapters;
  /** What the last page was made from: `{ folder, main, working, states, counts }`. */
  let seen = null;

  async function read(folder, wanted) {
    seen = null;
    const made = await pageOf(given, adapters, folder, wanted);
    seen = made.seen;
    return made.page;
  }

  /** null when the main branch is still as it was read; else the answer, with both versions as a difference. */
  async function moved(folder) {
    const now = await mainBranchFile.read(folder, TRACKER_NAME);
    return sameMain(now, seen.main) ? null : { outcome: 'changed', where: 'main', state: now.state, lines: linesOf(seen.main.text, now.text) };
  }

  async function preview(folder, sent) {
    if (seen?.folder !== folder) return { outcome: 'stale' };
    const given = chosenOf(sent, seen.states, seen.extra);
    if (!given) throw new CommandError('unexpected');
    const chosen = toWrite(given, seen);
    const other = await moved(folder);
    if (other) return other;
    const answer = await projectFileWriter.propose(folder, TRACKER_NAME, { before: seen.working, next: nextText(seen.working, chosen, seen.provider) });
    if (answer.outcome === 'changed') return { outcome: 'changed', where: 'folder', lines: linesOf(seen.working, (await projectFileWriter.read(folder, TRACKER_NAME)).text) };
    const unmatched = leftOut([...seen.states, ...seen.extra], chosen.map, chosen.others).map((state) => ({ state, tasks: seen.counts ? seen.counts[state] ?? 0 : null }));
    return { ...answer, unmatched, disagreements: disagreementsIn(chosen, seen.old) };
  }

  async function save(folder, id) {
    if (seen?.folder !== folder) return { outcome: 'stale' };
    const other = await moved(folder);
    if (other) return other;
    const answer = await projectFileWriter.confirm(folder, id, ({ file, added, removed }) => ({
      title: ['confirm.taskStates.title'], button: ['confirm.taskStates.write'],
      lines: [['confirm.taskStates.file', { file }], ['confirm.taskStates.size', { added, removed }], ['confirm.taskStates.platform']],
    }));
    if (answer.outcome !== 'changed') return { outcome: answer.outcome };
    return { outcome: 'changed', where: 'folder', lines: linesOf(seen.working, (await projectFileWriter.read(folder, TRACKER_NAME)).text) };
  }

  return { read: limited(read, SELDOM), preview, save };
}

/** A list asks for one task after the other: the files read for the one before serve, if they were asked for so lately. */
const STILL_MS = 2_000;

/** The words of the framework for the state of a task on the platform; it throws when what counts could not be read. */
function mappedReader({ project, delivery }, { mainBranchFile, clock }) {
  /** `{ folder, at, maps }` of the last reading; `at` is when it was last used. */
  let last = null;
  const read = async (folder) => { const text = await delivery.text(folder); return { of: trackerOf(text), maps: mapsOf({ found: await mainBranchFile.read(folder, TRACKER_NAME), delivery: text }) }; };
  return async (task) => {
    if (!['github', 'jira'].includes(task.source.provider)) return null;
    const folder = project.folder();
    const serves = last?.folder === folder && clock() - last.at < STILL_MS;
    last = { folder, at: clock(), maps: serves ? last.maps : read(folder) };
    const { of, maps } = await last.maps;
    // The words of the other platform say nothing about these states, even when two of them have the same name.
    if (of !== task.source.provider) return null;
    if (maps.state !== 'known') throw new Error('the map of the states could not be read');
    return wordsFor(maps, task.fields.state.read);
  };
}

export function commands(given, adapters = {}) {
  const { project, tasks } = given;
  const used = {
    platforms: { github: (adapters.platform ?? createGithubRead)(given), jira: (adapters.jira ?? createJiraProgram)(given) },
    mainBranchFile: adapters.mainBranchFile ?? createMainBranchFile(given),
    projectFileWriter: adapters.projectFileWriter ?? createProjectFileWriter(given),
    clock: adapters.clock ?? (() => performance.now()),
  };
  tasks?.facts?.give('mapped', mappedReader(given, used));
  const page = createPage(given, used);
  return {
    'taskStates.read': async (request) => page.read(project.seen(request), request.place),
    'taskStates.preview': async (request) => page.preview(project.seen(request), { map: request.map, others: request.others }),
    'taskStates.save': async (request) => page.save(project.seen(request), request.id),
  };
}
