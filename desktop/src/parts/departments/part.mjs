import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

async function load(kit) {
  const project = kit.get().project?.path ?? null;
  kit.change({ departments: { view: null } });
  const reply = await kit.request('departments.read', { project });
  if ((kit.get().project?.path ?? null) === project) kit.change({ departments: { view: reply.ok ? reply.data : { state: 'failed' } } });
}

/** The departments that a team comes from (screen E-35). It only reads. */
export default definePart({
  id: 'departments', place: 'page', from: 'workspace', words, screen: () => import('./screen.jsx'),
  heading: () => ({ title: ['departments.title'], lead: ['departments.lead'] }),
  commands: ['departments.read'],
  perProject: { departments: null },
  onShow: load,
  actions: (kit) => ({ readDepartments: () => load(kit) }),
});
