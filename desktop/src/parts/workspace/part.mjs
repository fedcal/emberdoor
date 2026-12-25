import { countsOf, seen } from '../../core/engine/places.mjs';
import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

/** Asks for the desks again. When there is no answer, those of before stay, and the page says so. */
async function load(kit) {
  const { project } = kit.get();
  if (!project) return;
  const reply = await kit.request('workspace.read', { project: project.path });
  const now = kit.get();
  if (now.project !== project) return;
  kit.change({ workspace: reply.ok ? { ...reply.data, state: 'read' } : { ...now.workspace, state: 'failed', error: reply.error } });
}

const countsIn = ({ workspace }) => countsOf(seen(workspace?.desks ?? [], Date.now()));

function headingOf(state) {
  const { working, asking, unknown } = countsIn(state);
  const lead = !state.workspace?.desks ? null : working + asking + unknown === 0 ? ['workspace.lead.nobody'] : ['workspace.lead', { working, asking, unknown }];
  return { title: ['workspace.title'], lead };
}

/**
 * The workspace (E-31): who works on the tasks, as figures or as a list. Which desks there are comes from the events of the
 * engine alone (core/engine/places.mjs), and so does every movement: the page is asked again when there is news.
 */
export default definePart({
  id: 'workspace', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  heading: headingOf,
  count: (state) => countsIn(state).asking,
  commands: ['workspace.read'],
  perProject: { workspace: null, workspaceLook: Object.freeze({ view: 'house', only: 'all' }) },
  onProject: load,
  onShow: load,
  onNews: { workspace: load },
  actions: (kit) => ({
    readWorkspace: () => load(kit),
    lookAtWorkspace: (more) => kit.change({ workspaceLook: { ...kit.get().workspaceLook, ...more } }),
  }),
});
