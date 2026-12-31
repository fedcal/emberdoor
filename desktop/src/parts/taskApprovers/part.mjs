import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

const merged = (kit, next) => kit.change({ taskApprovers: { ...kit.get().taskApprovers, ...next } });
const sayOutcome = (kit, outcome) => kit.say(`taskApprovers.said.${['cancelled', 'nothing', 'stale', 'held'].includes(outcome) ? outcome : 'refused'}`);
/** The page with the main branch as it is now. A file there and none in the folder: the folder is behind. */
const withMain = (page, main) => ({ ...page, main, behind: !page.exists && main.state === 'read' });
const FRESH = Object.freeze({ review: null, stored: false, refused: false, looked: null });

/** `keep` are ticks that stay over a new reading, of the accounts that are still listed. */
async function load(kit, keep = null) {
  const { project } = kit.get();
  if (!project) return;
  kit.change({ taskApprovers: null });
  const reply = await kit.request('taskApprovers.read', { project: project.path });
  if (kit.get().project !== project) return;
  const page = reply.ok ? reply.data : { state: 'failed', error: reply.error };
  const listed = (ids) => ids.filter((id) => page.rows?.some((row) => row.id === id));
  const chosen = keep ? { members: listed(keep.members), approvers: listed(keep.approvers) } : page.chosen ?? { members: [], approvers: [] };
  kit.change({ taskApprovers: { ...FRESH, page, chosen } });
}

/** Who approves is in the group: ticking one ticks the other, and out of the group there is no yes. */
export function ticked({ members, approvers }, id, { isIn, isOk }) {
  const set = (list, on) => (on ? [...list.filter((one) => one !== id), id] : list.filter((one) => one !== id));
  const wasOk = approvers.includes(id);
  const member = isOk && !wasOk ? true : isIn;
  return { members: set(members, member), approvers: set(approvers, isOk && member) };
}

async function preview(kit) {
  const { project, taskApprovers: { chosen } } = kit.get();
  await kit.act('taskApprovers.preview', { project: project.path, members: chosen.members, approvers: chosen.approvers }, (review) => {
    // A tick made meanwhile: the difference is of another choice than the one on the page.
    if (kit.get().taskApprovers?.chosen !== chosen) return;
    const { page } = kit.get().taskApprovers;
    if (review.outcome === 'held') merged(kit, { page: withMain(page, review.main) });
    else if (review.outcome === 'shown') merged(kit, { review, page: withMain(page, review.main) });
    else if (review.outcome === 'changed') merged(kit, { refused: true });
    else sayOutcome(kit, review.outcome);
  });
}

async function save(kit) {
  const { project, taskApprovers: { review } } = kit.get();
  await kit.act('taskApprovers.save', { project: project.path, id: review.id }, ({ outcome, main }) => {
    if (outcome === 'written') merged(kit, { stored: true });
    else if (outcome === 'changed') merged(kit, { refused: true });
    else if (outcome === 'held') { merged(kit, { review: null, page: withMain(kit.get().taskApprovers.page, main) }); sayOutcome(kit, outcome); }
    else sayOutcome(kit, outcome);
  });
}

async function look(kit) {
  const { project } = kit.get();
  await kit.act('taskApprovers.look', { project: project.path }, (looked) => merged(kit, { looked }));
}

/** The words under the title: what the page is for, then what is shown, then what is left. Once the file counts, nothing is. */
function leadOf(view) {
  if (view?.stored) return view.looked?.same ? null : ['taskApprovers.stored'];
  return [view?.review || view?.refused ? 'taskApprovers.file' : 'taskApprovers.lead'];
}

/**
 * Who approves (screen E-46), and the file before and after it is saved (E-47). The file is written only after it was shown
 * whole and after the question of the system, and it is never sent.
 */
export default definePart({
  id: 'taskApprovers', place: 'page', from: 'config', words, screen: () => import('./screen.jsx'),
  commands: ['taskApprovers.read', 'taskApprovers.preview', 'taskApprovers.save', 'taskApprovers.look'],
  heading: ({ taskApprovers }) => ({ title: ['taskApprovers.title'], lead: leadOf(taskApprovers) }),
  perProject: { taskApprovers: null },
  // What was saved, or could not be read, is read again by who comes back.
  onShow: (kit) => { const view = kit.get().taskApprovers; return view?.page?.state === 'read' && view.page.people.state === 'read' && !view.stored ? undefined : load(kit); },
  actions: (kit) => ({
    readApprovers: () => load(kit),
    readApproversAgain: () => load(kit, kit.get().taskApprovers.chosen),
    tickApprover: (id, ticks) => merged(kit, { chosen: ticked(kit.get().taskApprovers.chosen, id, ticks), review: null }),
    previewApprovers: () => preview(kit),
    saveApprovers: () => save(kit),
    leaveApprovers: () => merged(kit, FRESH),
    lookApprovers: () => look(kit),
  }),
});
