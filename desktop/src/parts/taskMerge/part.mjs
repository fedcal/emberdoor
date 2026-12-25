import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

const isFor = (kit, project, id) => kit.get().project === project && kit.get().taskMerge?.id === id;

/** `answer`: what the last press came to, kept while the page is read again. */
async function load(kit, id, answer = null) {
  const { project } = kit.get();
  if (!project || !id) return;
  kit.change({ taskMerge: { id, view: null, answer } });
  const reply = await kit.request('taskMerge.read', { project: project.path, id });
  if (isFor(kit, project, id)) kit.change({ taskMerge: { id, answer, view: reply.ok ? reply.data : { state: 'failed', error: reply.error } } });
}

async function merge(kit) {
  const { project, taskMerge: { id, view } } = kit.get();
  await kit.act('taskMerge.merge', { project: project.path, id, head: view.head }, async (answer) => {
    if (!isFor(kit, project, id)) return;
    kit.say(`taskMerge.said.${['done', 'cancelled', 'unknown', 'stale'].includes(answer.outcome) ? answer.outcome : 'refused'}`);
    await load(kit, id, { ...answer, base: view.base, head: view.head });
  });
}

async function look(kit, writeId) {
  const { project, taskMerge: { id, answer } } = kit.get();
  await kit.act('taskMerge.look', { project: project.path, writeId }, (result) => load(kit, id, { ...answer, outcome: result.outcome }));
}

/** The panel of the merge (screen E-23): docs/requirements/app-tasks-plan.md, slice D1. */
export default definePart({
  id: 'taskMerge', place: 'task', words, screen: () => import('./screen.jsx'),
  panel: { steps: ['ready-to-merge'], order: 10 },
  commands: ['taskMerge.read', 'taskMerge.merge', 'taskMerge.look'],
  perProject: { taskMerge: null },
  actions: (kit) => ({
    readMerge: (id) => load(kit, id),
    mergeWork: () => merge(kit),
    lookMerge: (writeId) => look(kit, writeId),
  }),
});
