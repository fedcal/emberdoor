import { definePart } from '../../core/part.mjs';
import { strictest } from '../../core/tasks/automatic.mjs';
import words from './words.mjs';

const merged = (kit, next) => kit.change({ taskRules: { ...kit.get().taskRules, ...next } });
const sayOutcome = (kit, outcome) => kit.say(`taskRules.said.${['written', 'cancelled', 'nothing'].includes(outcome) ? outcome : 'refused'}`);

async function load(kit, written = false) {
  const { project } = kit.get();
  if (!project) return;
  const reply = await kit.request('taskRules.read', { project: project.path });
  if (kit.get().project !== project) return;
  const page = reply.ok ? reply.data : { state: 'failed', error: reply.error };
  kit.change({ taskRules: { page, choice: {}, review: null, written } });
}

/** The choice of the group that differs from what the file of the folder says. */
export function changedIn({ page, choice }) {
  return Object.fromEntries(Object.entries(choice).filter(([name, how]) => page.file.choice?.[name] !== how));
}

/** The choice of this person is kept at once; what counts follows from it, without asking the remote again. */
async function chooseMine(kit, name, how) {
  const { project } = kit.get();
  await kit.act('taskRules.choose', { project: project.path, name, how }, async () => {
    const { page } = kit.get().taskRules;
    // What could not be read before is written strict now, so it is all read again.
    if (!page.mineRead) { await load(kit); return; }
    const mine = Object.fromEntries(Object.entries({ ...page.mine, [name]: how }).filter(([, value]) => value !== null));
    merged(kit, { page: { ...page, mine, how: strictest({ automatic: page.group }, { mine, agreed: {}, stopped: {} }) } });
  });
}

async function preview(kit) {
  const { project, taskRules } = kit.get();
  await kit.act('taskRules.preview', { project: project.path, choice: changedIn(taskRules) }, (review) => {
    // A choice made meanwhile: the difference is of another one.
    if (kit.get().taskRules?.choice !== taskRules.choice) return;
    if (review.outcome === 'shown') merged(kit, { review });
    else sayOutcome(kit, review.outcome);
  });
}

async function save(kit) {
  const { project, taskRules: { review } } = kit.get();
  await kit.act('taskRules.save', { project: project.path, id: review.id }, async ({ outcome }) => {
    sayOutcome(kit, outcome);
    if (outcome === 'written') await load(kit, true);
    else merged(kit, { review: null });
  });
}

/**
 * What happens by itself (screen E-30). The choice of the group is written in the file of the project, after its difference
 * was shown and after the question of the system; that of this person stays on this computer and can only be stricter.
 */
export default definePart({
  id: 'taskRules', place: 'page', from: 'tasks', words, screen: () => import('./screen.jsx'),
  commands: ['taskRules.read', 'taskRules.choose', 'taskRules.preview', 'taskRules.save'],
  heading: () => ({ title: ['taskRules.title'], lead: ['taskRules.lead'] }),
  perProject: { taskRules: null },
  // A rule may have stopped since, so it is read again, unless a difference is waiting for its yes.
  onShow: (kit) => (kit.get().taskRules?.review ? undefined : load(kit)),
  actions: (kit) => ({
    readRules: () => load(kit),
    chooseGroupRule: (name, how) => merged(kit, { choice: { ...kit.get().taskRules.choice, [name]: how }, review: null, written: false }),
    chooseMyRule: (name, how) => chooseMine(kit, name, how),
    previewRules: () => preview(kit),
    saveRules: () => save(kit),
    leaveRules: () => merged(kit, { review: null }),
  }),
});
