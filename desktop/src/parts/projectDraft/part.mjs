import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

const here = (kit) => ({ project: kit.get().project?.path });
const fresh = (stored) => ({ ...stored, problems: [], unsaved: false });

async function load(kit, project = kit.get().project, still = () => kit.get().project === project) {
  const reply = await kit.request('projectDraft.open', { project: project?.path });
  if (still()) kit.change({ projectDraft: reply.ok ? fresh(reply.data) : null });
}

/** The idea of a project and its people, on the page of the configuration. */
export default definePart({
  id: 'projectDraft', place: 'config', words, screen: () => import('./screen.jsx'),
  commands: ['projectDraft.open', 'projectDraft.save'],
  quiet: ['projectDraft.open'],
  perProject: { projectDraft: null },
  unsaved: ({ projectDraft }) => projectDraft?.unsaved === true,
  onProject: load,
  actions: (kit) => ({
    typeDraft(name, text) {
      kit.goOn();
      kit.change({ projectDraft: { ...kit.get().projectDraft, [name]: text, problems: [], unsaved: true } });
    },
    saveDraft() {
      const { idea, people } = kit.get().projectDraft;
      return kit.act('projectDraft.save', { ...here(kit), draft: { idea, people } }, ({ outcome, problems, draft }) => {
        if (outcome === 'wrong') kit.change({ projectDraft: { ...kit.get().projectDraft, problems } });
        if (!draft) return;
        kit.change({ projectDraft: fresh(draft), unsaved: false });
        kit.say(`projectDraft.${outcome}`);
      });
    },
  }),
});
