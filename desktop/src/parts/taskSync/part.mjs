import { definePart } from '../../core/part.mjs';
import { STEPS } from '../../core/tasks/steps.mjs';
import words from './words.mjs';

/**
 * What the window knows of each task that was opened, by its id: `picks` are choices that are not saved yet, and `left` has what a
 * person typed for a conflict that ended before it was saved, `{ [field]: text }`. It stays until the person puts it away.
 */
export const EMPTY = Object.freeze({ view: null, picks: Object.freeze({}), left: Object.freeze({}), prepared: null, result: null, asked: null });
export const syncOf = ({ taskSync }, id) => taskSync[id] ?? EMPTY;

/** Whether a conflict has its choice. A text of one's own with nothing in it is none yet. */
export const isPicked = (pick) => ['mine', 'theirs'].includes(pick?.keep) || (pick?.keep === 'own' && Boolean(pick.own?.trim()));
export const missingIn = ({ view, picks }) => view.conflicts.filter(({ name }) => !isPicked(picks[name])).map(({ name }) => name);
/** Those that changed on the platform, or here, after a person began to choose. */
export const movedIn = ({ view, picks }) => (view?.conflicts ?? []).filter(({ name, seen }) => picks[name] && picks[name].seen !== seen).map(({ name }) => name);

const put = (kit, id, more) => kit.change({ taskSync: { ...kit.get().taskSync, [id]: { ...syncOf(kit.get(), id), ...more } } });
const isOpen = (kit, project, id) => kit.get().project === project && kit.get().task?.id === id;
/** A choice about what is no longer a conflict is nothing any more, but its words are. A view without conflicts could not look: it ends none. */
function stillThere({ picks, left }, { conflicts }) {
  if (!conflicts) return { picks, left };
  const [there, over] = [true, false].map((wanted) => Object.entries(picks).filter(([name]) => conflicts.some((one) => one.name === name) === wanted));
  const words = over.filter(([, { isTyped, own }]) => isTyped && own.trim()).map(([name, { own }]) => [name, own]);
  return { picks: Object.fromEntries(there), left: { ...left, ...Object.fromEntries(words) } };
}
const take = (kit, id, view, more = {}) => put(kit, id, { view, ...stillThere(syncOf(kit.get(), id), view), ...more });

async function load(kit) {
  const { project, task } = kit.get();
  if (!project || !task) return;
  const { id } = task;
  const reply = await kit.request('taskSync.state', { project: project.path, id });
  if (!isOpen(kit, project, id)) return;
  take(kit, id, reply.ok && reply.data ? reply.data : { state: 'failed', error: reply.error ?? 'unexpected' });
}

/** `act` on the open task, and then what is on the page is asked again. `use(answer, id)` keeps what was answered. */
async function act(kit, command, input, use, working) {
  const { project, task: { id } } = kit.get();
  await kit.act(command, { project: project.path, id, ...input }, async (answer) => {
    // The page can be of another task by now: what was answered stays with its own.
    await use(answer, id);
    await load(kit);
  }, working);
}

const pick = (kit, name, more) => {
  const { id } = kit.get().task;
  const { view, picks } = syncOf(kit.get(), id);
  const { mine, seen } = view.conflicts.find((one) => one.name === name);
  put(kit, id, { picks: { ...picks, [name]: { own: typeof mine === 'string' ? mine : '', seen, ...picks[name], ...more } }, asked: null, result: null });
  kit.change({ leaving: false });
};

const prepare = (kit, write) => act(kit, 'taskSync.prepare', write ? { write } : {}, (prepared, id) => {
  put(kit, id, { prepared, result: null });
  kit.say(prepared.state === 'ready' ? 'taskSync.ready' : 'taskSync.not-ready');
  kit.moveTo('sync-review');
}, 'taskSync.preparing');

const actions = (kit) => ({
  loadSync: () => load(kit),
  readSync: () => act(kit, 'taskSync.read', {}, (view, id) => { take(kit, id, view, { prepared: null, result: null, asked: null }); kit.say(view.last?.state === 'not-read' ? 'taskSync.said.not-read' : 'taskSync.said.read'); }, 'taskSync.reading'),
  pickSync: (name, keep) => pick(kit, name, { keep }),
  typeSync: (name, own) => pick(kit, name, { own, isTyped: true }),
  putAwaySync(name) {
    const { id } = kit.get().task;
    const { [name]: _, ...left } = syncOf(kit.get(), id).left;
    put(kit, id, { left });
    kit.moveTo('panel-taskSync');
  },
  /** The person looked at the new values: their choices are about those now, and can still be changed. */
  seeSync() {
    const { id } = kit.get().task;
    const { view, picks } = syncOf(kit.get(), id);
    put(kit, id, { picks: Object.fromEntries(Object.entries(picks).map(([name, one]) => [name, { ...one, seen: view.conflicts.find((other) => other.name === name).seen }])), asked: null });
    kit.moveTo(`sync-${view.conflicts[0].name}`);
  },
  async saveSync() {
    const { id } = kit.get().task;
    const { view, picks } = syncOf(kit.get(), id);
    const missing = missingIn({ view, picks });
    if (missing.length > 0) { kit.say('taskSync.missing', { count: missing.length }); kit.moveTo(`sync-${missing[0]}`); return; }
    const choices = Object.entries(picks).map(([name, { keep, own, seen }]) => ({ name, keep, seen, ...(keep === 'own' ? { own } : {}) }));
    let goesOn = false;
    await act(kit, 'taskSync.choose', { choices }, (answer) => {
      goesOn = Boolean(answer.toSend);
      if (answer.state === 'chosen') { put(kit, id, { picks: {}, asked: null, prepared: null }); kit.confirm('taskSync.chosen'); } else { put(kit, id, { asked: answer }); kit.say(`taskSync.kept.${answer.state}`); }
    }, 'taskSync.saving');
    // What was chosen is shown as it will be written, and nothing is written before the next press.
    if (goesOn && kit.get().task?.id === id) await prepare(kit);
  },
  dropSync: (name, seen) => act(kit, 'taskSync.drop', { name, seen }, ({ state }, id) => { put(kit, id, { prepared: null }); kit.say(`taskSync.drop.${state}`); }, 'taskSync.asking'),
  prepareSync: (write) => prepare(kit, write),
  leaveSync() { put(kit, kit.get().task.id, { prepared: null }); kit.moveTo('panel-taskSync'); },
  sendSync() {
    const { prepared: { preview } } = syncOf(kit.get(), kit.get().task.id);
    return act(kit, 'taskSync.send', { preview: preview.id }, (result, id) => { put(kit, id, { prepared: null, result }); kit.say(`taskSync.sent.${result.outcome}`); kit.moveTo('sync-result'); }, 'taskSync.sending');
  },
  lookSync: (write) => act(kit, 'taskSync.look', { write }, (result, id) => { put(kit, id, { result }); kit.say(`taskSync.sent.${result.outcome}`); }, 'taskSync.looking'),
  letGoSync: (write) => act(kit, 'taskSync.letGo', { write }, ({ answer }) => kit.say(`taskSync.let-go.${answer}`), 'taskSync.asking'),
});

/**
 * A panel of the page of a task (screen E-10): how old what is shown is, what changed on the platform, what both sides
 * changed, and what waits to be sent. It is there at every step, because the main button leads to it from several.
 */
export default definePart({
  id: 'taskSync', place: 'task', panel: { steps: [...STEPS], order: 80 }, words, screen: () => import('./screen.jsx'),
  commands: ['taskSync.state', 'taskSync.read', 'taskSync.choose', 'taskSync.drop', 'taskSync.prepare', 'taskSync.send', 'taskSync.look', 'taskSync.letGo'],
  perProject: { taskSync: {} },
  /** Choices are typed and thought about: they are not lost without a question. */
  unsaved: ({ taskSync }) => Object.values(taskSync).some(({ picks, left }) => Object.keys(left).length > 0 || Object.values(picks).some(({ keep }) => keep)),
  // The screen asks each time that the page has read the task, so only what comes by itself is news here.
  onNews: { taskSync: load },
  actions,
});
