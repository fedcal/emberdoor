import { definePart } from '../../core/part.mjs';
import { PLATFORM_NAMES } from '../../core/tasks/write-dialog.mjs';
import words from './words.mjs';

const RECENT = Object.freeze({ place: null, much: 'recent' });
const merged = (kit, next) => kit.change({ taskImport: { ...kit.get().taskImport, ...next } });

/** Asks what can be imported from. What was chosen stays, when it is still there. */
async function load(kit) {
  const { project, taskImport } = kit.get();
  if (!project || taskImport?.running) return;
  const reply = await kit.request('taskImport.ways', { project: project.path });
  if (kit.get().project !== project) return;
  const ways = reply.ok ? reply.data : { state: 'failed', error: reply.error };
  const places = ways.places ?? [];
  const chosen = kit.get().taskImport?.choice ?? RECENT;
  const place = places.some(({ id }) => id === chosen.place) ? chosen.place : places[0]?.id ?? null;
  // The last outcome of the computer is for a window that was loaded again: it has nothing of its own.
  merged(kit, { ways, choice: { ...chosen, place }, outcome: taskImport ? kit.get().taskImport.outcome ?? null : ways.last ?? null });
}

async function progress(kit) {
  const { project, taskImport } = kit.get();
  if (!project || !taskImport?.running) return;
  const reply = await kit.request('taskImport.state', { project: project.path });
  const now = kit.get();
  if (reply.ok && now.project === project && now.taskImport?.running) merged(kit, { read: reply.data.read });
}

/** A reading of the list, the first one or the next: the page says how far it is until it ends. */
async function read(kit, command, input) {
  const before = kit.get().taskImport?.outcome ?? null;
  merged(kit, { running: true, read: 0, outcome: null });
  let answered = false;
  await kit.act(command, input, (outcome) => {
    answered = true;
    merged(kit, { running: false, outcome });
    kit.say(`taskImport.ended.${outcome.ended}`);
  }, 'taskImport.working');
  // Refused: what was there before is said again, beside the reason.
  if (!answered && kit.get().taskImport?.running) merged(kit, { running: false, outcome: before });
}

/**
 * Importing tasks from GitHub and from Jira (screens E-02 and E-04): where from, how many, and what arrived. Nothing is written there.
 * The window sends a choice from the list that the computer's side gave, never an address.
 */
export default definePart({
  id: 'taskImport', place: 'page', from: 'tasks', words, screen: () => import('./screen.jsx'),
  heading: ({ taskImport }) => (taskImport?.outcome?.counts
    ? { title: ['taskImport.arrived'], lead: ['taskImport.arrived.lead', { platform: PLATFORM_NAMES[taskImport.outcome.provider] }] }
    : { title: ['taskImport.title'], lead: ['taskImport.lead'] }),
  commands: ['taskImport.ways', 'taskImport.start', 'taskImport.resume', 'taskImport.stop', 'taskImport.state'],
  perProject: { taskImport: null },
  // What was read stays: a reading of the ways counts for the person, so the page asks for it once.
  onShow: (kit) => (kit.get().taskImport?.ways?.state === 'read' ? undefined : load(kit)),
  onNews: { taskImport: progress },
  actions: (kit) => ({
    askImportWays: () => load(kit),
    chooseImport: (change) => merged(kit, { choice: { ...RECENT, ...kit.get().taskImport?.choice, ...change } }),
    startImport: () => {
      const { project, taskImport: { choice } } = kit.get();
      return read(kit, 'taskImport.start', { project: project.path, place: choice.place, much: choice.much });
    },
    resumeImport: () => read(kit, 'taskImport.resume', { project: kit.get().project.path }),
    stopImport: () => kit.request('taskImport.stop', { project: kit.get().project?.path }),
    /** Back to the choices, to import something else. */
    chooseImportAgain: () => { merged(kit, { outcome: null }); return load(kit); },
  }),
});
