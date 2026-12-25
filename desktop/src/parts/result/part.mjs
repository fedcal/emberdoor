import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

async function load(kit, id) {
  const { project } = kit.get();
  if (!project || !id) return;
  kit.change({ result: { id, view: null } });
  const reply = await kit.request('result.read', { project: project.path, id });
  const now = kit.get();
  if (now.project !== project || now.result?.id !== id) return;
  kit.change({ result: { id, view: reply.ok ? reply.data : { state: 'failed', error: reply.error } } });
}

/** What was built, condition by condition (screen E-21): docs/requirements/app-tasks-plan.md, slice R1. It only reads. */
export default definePart({
  id: 'result', place: 'task', words, screen: () => import('./screen.jsx'),
  panel: { steps: ['in-development', 'ready-to-merge', 'merged'], order: 30 },
  commands: ['result.read'],
  perProject: { result: null },
  actions: (kit) => ({ readResult: (id) => load(kit, id) }),
});
