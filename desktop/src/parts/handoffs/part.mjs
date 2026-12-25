import { keyOf } from '../../core/engine/handoffs.mjs';
import { definePart } from '../../core/part.mjs';
import { plain } from '../../core/plain.mjs';
import words from './words.mjs';

/** Where the keyboard goes when a document was opened, or refused. */
export const TOP = 'handoff-paper';

/** The tasks there is something to say of: the one that is open, and those that have desks. */
export const tasksOf = ({ task, workspace }) => [...new Set([task?.id, ...(workspace?.desks ?? []).map(({ taskId }) => taskId)].filter(Boolean))];
/** The task of the page: the one that was chosen, or the open one, or the first with a desk. */
export function chosenOf(state) {
  const all = tasksOf(state);
  return all.includes(state.handoffsLook.task) ? state.handoffsLook.task : all[0] ?? null;
}

/** What the page keeps after an answer. One that failed never takes the place of what was read: it says since when that is old. */
function after(before, taskId, reply) {
  if (reply.ok && reply.data.state === 'read') return { ...reply.data, taskId };
  const reason = reply.ok ? reply.data.reason : 'answer';
  return before?.state === 'read' && before.taskId === taskId ? { ...before, missed: reason } : { taskId, state: 'not-read', reason };
}

/** Which question is the last: the answer to an earlier one is dropped. */
const asked = new WeakMap();
async function load(kit, file) {
  const { project, handoffs: before, ...state } = kit.get();
  const id = chosenOf(state);
  if (!project || id === null) return false;
  const mine = {};
  asked.set(kit, mine);
  if (before?.taskId !== id) kit.change({ handoffs: { taskId: id, state: 'reading' } });
  const reply = await kit.request('handoffs.read', { project: project.path, id, file });
  const now = kit.get();
  if (asked.get(kit) !== mine || now.project !== project) return false;
  kit.change({ handoffs: after(now.handoffs, id, reply) });
  const { state: read, missed } = kit.get().handoffs;
  return read === 'read' && missed === undefined;
}

/** What was asked for on another page is opened once: after that the page begins with the newest. */
async function show(kit) {
  const { file, ...look } = kit.get().handoffsLook;
  kit.change({ handoffsLook: { ...look, file: null } });
  await load(kit, file);
}
const again = (kit) => load(kit, kit.get().handoffs?.paper?.file ?? null);

/** A person asked for it: it can take seconds, so the wait is said, and so is its end. */
async function onRequest(kit, file) {
  kit.goOn();
  kit.say('handoffs.reading');
  const isRead = await load(kit, file);
  if (isRead) kit.change({ status: null });
  else if (kit.get().view === 'handoffs') kit.say('handoffs.not-opened');
  return isRead;
}
async function open(kit, file) { if (await onRequest(kit, file)) kit.moveTo(TOP); }

function headingOf(state) {
  const { handoffs } = state;
  const isRead = handoffs?.state === 'read' && handoffs.passages.length > 0;
  return { title: ['handoffs.title'], lead: isRead ? ['handoffs.lead', { key: plain(keyOf(handoffs.taskId)), count: handoffs.passages.length }] : null };
}

/**
 * The passages of a task (E-33): every document that went from one agent to another, what it asks, and what was sent back.
 * Each time one is opened all of them are looked at again.
 */
export default definePart({
  id: 'handoffs', place: 'page', from: 'workspace', words, screen: () => import('./screen.jsx'),
  heading: headingOf,
  commands: ['handoffs.read'],
  perProject: { handoffs: null, handoffsLook: Object.freeze({ task: null, file: null }) },
  onShow: show,
  onNews: { handoffs: (kit) => (kit.get().view === 'handoffs' ? again(kit) : undefined) },
  actions: (kit) => ({
    readHandoffs: () => onRequest(kit, kit.get().handoffs?.paper?.file ?? null),
    openHandoff: (file) => open(kit, file),
    /** Another task, and one of its documents or the newest. On another page it waits until this one is shown. */
    chooseHandoffs: ({ task, file = null }) => { kit.change({ handoffsLook: { task, file } }); return kit.get().view === 'handoffs' ? show(kit) : undefined; },
  }),
});
