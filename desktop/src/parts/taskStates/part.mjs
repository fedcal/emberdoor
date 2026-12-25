import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

/** What `taskStates.save` or `.preview` came to, as the status says it. */
const SAID = Object.freeze({ written: 'written', cancelled: 'cancelled', nothing: 'nothing', stale: 'stale' });
const merged = (kit, next) => kit.change({ taskStates: { ...kit.get().taskStates, ...next } });
const sayOutcome = (kit, outcome) => kit.say(`taskStates.said.${SAID[outcome] ?? 'refused'}`);

async function load(kit, place = null) {
  const { project } = kit.get();
  if (!project) return;
  kit.change({ taskStates: null });
  const reply = await kit.request('taskStates.read', { project: project.path, place });
  if (kit.get().project !== project) return;
  const page = reply.ok ? reply.data : { state: 'failed', error: reply.error };
  kit.change({ taskStates: { page, choice: page.choice ?? { map: {}, others: {} }, review: null } });
}

async function preview(kit) {
  const { project, taskStates: { choice } } = kit.get();
  await kit.act('taskStates.preview', { project: project.path, map: choice.map, others: choice.others }, (review) => {
    if (['shown', 'changed'].includes(review.outcome)) merged(kit, { review });
    else sayOutcome(kit, review.outcome);
  });
}

async function save(kit) {
  const { project, taskStates: { review } } = kit.get();
  await kit.act('taskStates.save', { project: project.path, id: review.id }, async (answer) => {
    if (answer.outcome === 'changed') { merged(kit, { review: answer }); return; }
    merged(kit, { review: null });
    sayOutcome(kit, answer.outcome);
    // The next change is checked against the file that was just written.
    if (answer.outcome === 'written') await load(kit, kit.get().taskStates.page.board?.id ?? null);
  });
}

/** A field of the choice; what was shown of an older one is gone. */
const chosen = (kit, side, key, value) => {
  const { choice } = kit.get().taskStates;
  merged(kit, { choice: { ...choice, [side]: { ...choice[side], [key]: value } }, review: null });
};

/**
 * Matching the steps of a task to the states of the board (screen E-03). Nothing changes on the platform; the file of the
 * project is written only after its difference was shown, and after the question of the system.
 */
export default definePart({
  id: 'taskStates', place: 'page', from: 'tasks', words, screen: () => import('./screen.jsx'),
  commands: ['taskStates.read', 'taskStates.preview', 'taskStates.save'],
  perProject: { taskStates: null },
  onShow: (kit) => (kit.get().taskStates ? undefined : load(kit)),
  actions: (kit) => ({
    readStates: (place) => load(kit, place ?? kit.get().taskStates?.page?.board?.id ?? null),
    chooseState: (step, state) => chosen(kit, 'map', step, state),
    chooseMeaning: (state, step) => chosen(kit, 'others', state, step),
    previewStates: () => preview(kit),
    saveStates: () => save(kit),
    leaveStates: () => merged(kit, { review: null }),
  }),
});
