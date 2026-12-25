import { nameOf, seen } from '../../core/engine/places.mjs';
import { definePart } from '../../core/part.mjs';
import { plain } from '../../core/plain.mjs';
import { tradeOf } from './trades.mjs';
import words from './words.mjs';

/** The desk of the page: the one that was opened, or the first. Undefined when nobody sits there, or the desks are not read. */
export function deskOf({ workspace, worker }) {
  const desks = seen(workspace?.desks ?? [], Date.now());
  return worker.desk === null ? desks[0] : desks.find(({ id }) => id === worker.desk);
}

/** Looks at the document of a desk again. The answer names its file, so the page never shows it beside a newer one. */
async function look(kit, desk) {
  const { project } = kit.get();
  if (!project || !desk?.document) return;
  const { taskId: id, document: file } = desk;
  const reply = await kit.request('worker.read', { project: project.path, id, file });
  const now = kit.get();
  if (now.project !== project || deskOf(now)?.id !== desk.id) return;
  kit.change({ worker: { ...now.worker, read: { file, ...(reply.ok ? reply.data : { state: 'not-read', reason: 'answer' }) } } });
}
const show = (kit) => look(kit, deskOf(kit.get()));

/** A document has arrived. The desks of the window may not know it yet, so they are asked for here. */
async function hear(kit) {
  const { view, project } = kit.get();
  if (view !== 'worker' || !project) return;
  const reply = await kit.request('workspace.read', { project: project.path });
  if (reply.ok) await look(kit, deskOf({ ...kit.get(), workspace: reply.data }));
}

function headingOf(state) {
  const desk = deskOf(state);
  if (!desk) return { title: ['worker.title'], lead: null };
  const trade = tradeOf(desk.agent);
  return { title: desk.agent === null ? ['workspace.helper'] : ['worker.title.of', { name: plain(nameOf(desk.agent)) }], lead: [trade ? `worker.does.${trade}` : 'worker.does.unknown'] };
}

/** One worker (E-32): its trade, what it does and for which task, and what it wrote, read and delivered, as far as it is recorded. */
export default definePart({
  id: 'worker', place: 'page', from: 'workspace', words, screen: () => import('./screen.jsx'),
  heading: headingOf,
  commands: ['worker.read'],
  perProject: { worker: Object.freeze({ desk: null, read: null }) },
  onShow: show,
  onNews: { handoffs: hear },
  actions: (kit) => ({
    /** From another page it is only chosen: its document is looked at when this page is shown. */
    openWorker: (desk) => { kit.change({ worker: { desk, read: null } }); return kit.get().view === 'worker' ? show(kit) : undefined; },
    readWorker: () => { kit.change({ worker: { ...kit.get().worker, read: null } }); return show(kit); },
  }),
});
