import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

const LEADS = Object.freeze({ before: 'team.lead.before', after: 'team.lead.after' });

/** Whether the answer is still for the task and the project that are on the page. */
const isFor = (kit, project, id) => kit.get().project === project && kit.get().team?.id === id;

async function load(kit) {
  const { project, task } = kit.get();
  const id = task?.id;
  if (!project || !id) return;
  const refused = kit.get().team?.id === id ? kit.get().team.refused : null;
  // What is on the page stays while it is read again: the keyboard is not thrown off it after a press.
  const view = kit.get().team?.id === id ? kit.get().team.view : null;
  kit.change({ team: { id, view, refused } });
  const reply = await kit.request('team.read', { project: project.path, id });
  if (isFor(kit, project, id)) kit.change({ team: { id, refused, view: reply.ok ? reply.data : { state: 'failed', error: reply.error } } });
}

async function change(kit, what) {
  const { project, team: { id, view } } = kit.get();
  await kit.act('team.change', { project: project.path, id, seen: view?.seen, ...what }, async ({ outcome, reason, isInHistory = true }) => {
    if (!isFor(kit, project, id)) return;
    kit.say(outcome !== 'saved' ? 'team.not-saved' : isInHistory ? 'team.saved' : 'team.saved.no-history');
    kit.change({ team: { ...kit.get().team, refused: outcome === 'saved' ? null : reason } });
    await load(kit);
  });
}

/**
 * The team of a task (screen E-34): who is proposed and why, what is lost when one is taken off, and who a person lets
 * write code that no shipped specialist writes.
 */
export default definePart({
  id: 'team', place: 'page', from: 'workspace', words, screen: () => import('./screen.jsx'),
  heading: (state) => ({ title: ['team.title'], lead: [LEADS[state.team?.view?.stage] ?? 'team.lead'] }),
  commands: ['team.read', 'team.change'],
  perProject: { team: null },
  onShow: load,
  onNews: { task: (kit) => (kit.get().team ? load(kit) : undefined) },
  actions: (kit) => ({
    readTeam: () => load(kit),
    changeTeam: (what) => change(kit, what),
  }),
});
