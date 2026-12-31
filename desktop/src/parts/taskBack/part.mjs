import { definePart } from '../../core/part.mjs';
import { NEEDS_REASON, whyNotReason } from '../../core/tasks/back.mjs';
import { STEPS } from '../../core/tasks/steps.mjs';
import words from './words.mjs';

const PANEL = 'panel-taskBack';
/** What a person does here for the open task. `review` is what was prepared and not sent, `answer` what the last press came to. */
const FRESH = Object.freeze({ view: null, way: null, reason: '', problem: null, review: null, answer: null });
const viewOf = (kit) => kit.get().taskBack ?? { id: null, ...FRESH };
const merged = (kit, next) => kit.change({ taskBack: { ...viewOf(kit), ...next } });
/** Whether the answer is still for the task and the project that are on the page. */
const isFor = (kit, project, id) => kit.get().project === project && viewOf(kit).id === id;

/** What is typed and what was said stay while the page is read again. */
async function load(kit, id) {
  const { project } = kit.get();
  if (!project || !id) return;
  if (viewOf(kit).id !== id) kit.change({ taskBack: { ...FRESH, id } });
  const reply = await kit.request('taskBack.read', { project: project.path, id });
  if (!isFor(kit, project, id)) return;
  merged(kit, { view: reply.ok ? reply.data : { state: 'failed', error: reply.error } });
}

/** One press for the open task; `use` gets the answer while it is still for it. */
function press(kit, command, input, use) {
  const { project } = kit.get();
  const { id } = viewOf(kit);
  return kit.act(command, { project: project.path, id, ...input }, (answer) => (isFor(kit, project, id) ? use(answer, id) : undefined));
}

/** Shows what would be written. Nothing is sent. */
function prepare(kit, way) {
  const { reason } = viewOf(kit);
  const problem = NEEDS_REASON.includes(way) ? whyNotReason(reason) : null;
  if (problem) { merged(kit, { problem }); kit.moveTo('back-reason'); return undefined; }
  return press(kit, 'taskBack.prepare', { way, reason }, async (answer, id) => {
    if (answer.state === 'reason') { merged(kit, { problem: answer.problem }); kit.moveTo('back-reason'); return; }
    if (answer.state === 'ready') merged(kit, { review: answer, answer: null, problem: null });
    else { merged(kit, { review: null, answer: { outcome: 'refused', done: [], left: [], ...answer } }); await load(kit, id); }
    kit.moveTo(PANEL);
  });
}

const SAID = ['done', 'cancelled', 'unknown', 'stale'];
const send = (kit) => press(kit, 'taskBack.send', {}, async (answer, id) => {
  const isPart = answer.outcome !== 'done' && answer.done?.length > 0;
  kit.say(`taskBack.said.${isPart ? 'half' : SAID.includes(answer.outcome) ? answer.outcome : 'refused'}`);
  // After a no nothing was written, so what was typed is still there.
  const isWritten = answer.outcome === 'done' || isPart;
  merged(kit, { review: null, answer, ...(isWritten ? { way: null, reason: '' } : {}) });
  await load(kit, id);
  kit.moveTo(PANEL);
});

/**
 * Pausing, going on, going back, cancelling and opening again (screen E-29): what happens to the branch, to the version and
 * on the platform is read before anything is pressed. It is on the page at every step, below the others.
 */
export default definePart({
  id: 'taskBack', place: 'task', panel: { steps: [...STEPS], order: 90 }, words, screen: () => import('./screen.jsx'),
  commands: ['taskBack.read', 'taskBack.prepare', 'taskBack.send', 'taskBack.leave'],
  quiet: ['taskBack.read'],
  perProject: { taskBack: null },
  actions: (kit) => ({
    readBack: (id) => load(kit, id),
    chooseBack: (way) => merged(kit, { way, problem: null, answer: null }),
    writeBackReason: (reason) => merged(kit, { reason, problem: null }),
    /** A new task has its reason too, and is written on its own page: true when it can go there. */
    checkBackReason() {
      const problem = whyNotReason(viewOf(kit).reason);
      merged(kit, { problem });
      if (problem) kit.moveTo('back-reason');
      return problem === null;
    },
    prepareBack: (way) => prepare(kit, way),
    dropBackReview() { merged(kit, { review: null }); kit.moveTo(PANEL); },
    sendBack: () => send(kit),
    leaveBackHalf: () => press(kit, 'taskBack.leave', {}, async (_, id) => { merged(kit, { answer: null }); await load(kit, id); kit.moveTo(PANEL); }),
  }),
});
