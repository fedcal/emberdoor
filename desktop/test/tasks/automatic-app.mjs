/** The rules of what happens by itself over the real service of the writes, a disk in memory, a main branch and a platform that are invented. */
import { CommandError } from '../../src/core/command-error.mjs';
import { COLLECTION, createAutomatic } from '../../src/services/tasks/automatic.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createWrites } from '../../src/services/tasks/writes.mjs';
import { createMemoryStore } from '../memory-store.mjs';

export const PLACE = 'example/orders';
export const TASK = `github:${PLACE}#70`;
export const PROJECT = '/work/orders';
export const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
export const RULES = Object.freeze({
  schema: 'task-rules.v1', members: [{ provider: 'github', accountId: '7' }], approvers: { analysis: [{ provider: 'github', accountId: '9' }] }, automatic: { taking: 'alone-and-tell' },
});
/** What the group matched: two states say "to do", and one says it beside another step. */
export const MAP = Object.freeze({ provider: 'github', stepStates: { 'to-do': 'Todo', 'in-analysis': 'In Progress', done: 'Done', stopped: 'On Hold' }, otherStates: { Backlog: 'to-do', 'On Hold': 'to-do' } });
export const MOVE =Object.freeze({ kind: 'state', place: PLACE, target: TASK, with: { item: 'PVTI_a', from: 'Todo', to: 'In Progress' } });
export const TO_ANALYSIS = Object.freeze({ ...MOVE, because: 'taking' });
export const TAKE = Object.freeze({ kind: 'assignee', place: PLACE, target: TASK, with: { from: [], to: ['7'] }, because: 'taking' });

const ENDS = Object.freeze({ refused: { outcome: 'refused', reason: 'no-right' }, unknown: { outcome: 'unknown', reason: 'no-network' } });

/** A platform that keeps nothing: each call goes as `goes` says, and rightly without it. `moved` is somebody who changed the task after the preview. */
function createWriter() {
  let count = 0;
  const writer = {
    provider: 'github', kinds: ['state', 'assignee', 'close'], sent: [], goes: null, moved: false, during: () => {},
    newId: () => `w-invented-${String(count += 1).padStart(8, '0')}`,
    isRunning: () => false,
    plan: async ({ change }) => ({ state: 'ready', account: { accountId: '7', name: 'octocat' }, calls: [{ what: change.kind === 'assignee' ? 'assignees' : 'state', before: writer.moved ? 'Elsewhere' : 'Todo', after: 'In Progress' }] }),
    async write({ change, call }) {
      writer.sent.push(change.target);
      await writer.during();
      return ENDS[writer.goes] ?? { outcome: 'done', before: call.before, readBack: call.after };
    },
    look: async () => ({ outcome: 'unknown', reason: 'no-network' }),
  };
  return writer;
}

/** The project of the page; `open` is a person who opens another one. */
function createProject() {
  let folder = PROJECT;
  const project = {
    example: false, open(next) { folder = next; }, folder: () => folder, need: () => folder,
    changing: (act) => async (...given) => { if (project.example) throw new CommandError('example-open'); return act(...given); },
  };
  return project;
}

export function opened({ rules = RULES, answer = true, memory = createMemoryStore(), writer = createWriter(), main = { rules, map: MAP, found: null, reads: 0, during: () => {} }, platform = { people: ['7'], answer: null, asked: [], during: () => {} }, project = createProject() } = {}) {
  const disk = { full: false };
  const dataStore = { ...memory.store, async write(collection, ...given) { if (disk.full && collection === COLLECTION) throw new Error('ENOSPC'); return memory.store.write(collection, ...given); } };
  const said = { dialogs: [], during: () => {} };
  const now = () => new Date('2026-12-25T10:00:00Z');
  const history = createHistory({ dataStore, now });
  const writes = createWrites({ dataStore, askToConfirm: async (dialog) => { said.dialogs.push(dialog); await said.during(); return answer; }, githubWrite: writer, project, tasks: { history }, now, uptime: () => 0 });
  const fileOf = (doc) => (doc ? { state: 'read', text: typeof doc === 'string' ? doc : json(doc), branch: 'main', commit: 'a'.repeat(40) } : { state: 'absent', text: null, branch: 'main' });
  const fetched = { 'tasks.json': () => fileOf(main.rules), 'tracker.json': () => fileOf(main.map) };
  async function fetchAll(names) {
    main.reads += 1;
    await main.during();
    return Object.fromEntries(names.map((name) => [name, main.found ?? fetched[name]()]));
  }
  const mainBranchFile = {
    // Of the map this is the copy that was fetched last, which matches everything: a rule that believes it is caught.
    read: async (_, name) => (name === 'tracker.json' ? fileOf(MAP) : (await fetchAll([name]))[name]),
    latest: (_, names) => fetchAll(names),
  };
  const githubRead = {
    async read(id) {
      platform.asked.push(id);
      await platform.during();
      return platform.answer ?? { state: 'ok', value: { fields: { assignees: { read: platform.people } } } };
    },
  };
  // The file of this computer matches the states too, and may not be asked.
  const delivery = { text: async () => json({ tracker: { stateMap: { Todo: 'planned', 'In Progress': 'in-progress' } } }) };
  const automatic = createAutomatic({ dataStore, project, mainBranchFile, delivery, githubRead, tasks: { writes }, now });
  const prepare = ({ task = 70, because = 'taking' } = {}) => writes.prepare({ ...MOVE, target: `github:${PLACE}#${task}`, because });
  return {
    automatic, writes, history, writer, said, main, platform, disk, project, prepare,
    /** Prepared and sent, as after one press. */
    async press(given) { return writes.send((await prepare(given)).preview.id); },
    /** The app started anew over the same disk. */
    again: () => opened({ memory, writer, main, platform, project, answer }),
    settled: async () => { for (let i = 0; i < 50; i += 1) await new Promise((resolve) => { setImmediate(resolve); }); },
    damage: () => memory.plant(COLLECTION, PROJECT, 'not JSON'),
  };
}
