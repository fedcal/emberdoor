import { definePart } from '../../core/part.mjs';
import { HALTS, LINE, TO_READ } from '../../core/tasks/steps.mjs';
import words from './words.mjs';

const ANALYSIS = `panel-${TO_READ['in-analysis']}`;
const FRESH = Object.freeze({ reason: '', isAsking: false });

const merged = (kit, next) => kit.change({ analysisApproval: { ...kit.get().analysisApproval, ...next } });
const isFor = (kit, project, id) => kit.get().project === project && kit.get().analysisApproval?.id === id;

/** What is on the page, and a reason that is half written, stay while it is read again. When it cannot be read nothing old stays. */
async function load(kit, id, answer = null) {
  const { project, analysisApproval: before } = kit.get();
  if (!project || !id) return;
  if (before?.id !== id) kit.change({ analysisApproval: { ...FRESH, id, state: 'reading', answer: null } });
  const reply = await kit.request('analysisApproval.read', { project: project.path, id });
  if (!isFor(kit, project, id)) return;
  merged(kit, { ...(reply.ok ? { state: 'read', data: reply.data, error: null } : { state: 'failed', data: null, error: reply.error }), ...(answer ? { answer } : {}) });
  if (reply.ok && reply.data.asks) hear(kit, project, id);
}

/**
 * The same once more, after the platform was asked what it has now. Nobody waits for it: what this computer knows is on the page by then, and
 * stays when this fails. Only the last one that was asked for counts.
 */
async function hear(kit, project, id) {
  const asked = {};
  merged(kit, { asked, hearing: 'asking' });
  const reply = await kit.request('analysisApproval.ask', { project: project.path, id });
  if (!isFor(kit, project, id) || kit.get().analysisApproval.asked !== asked) return;
  const hearing = reply.ok && !reply.data.isSilent ? null : 'silent';
  merged(kit, reply.ok ? { state: 'read', data: reply.data, error: null, hearing } : { hearing });
}

const SAID = ['done', 'cancelled', 'waits', 'unknown'];

/** One press. Whatever came of it is read again, and said. */
function press(kit, command, more = () => ({})) {
  const { project, analysisApproval: { id } } = kit.get();
  return kit.act(command, { project: project.path, id, ...more() }, async (answer) => {
    if (!isFor(kit, project, id)) return;
    kit.say(`analysisApproval.said.${SAID.includes(answer.outcome) ? answer.outcome : 'refused'}`);
    // Not agreed: the page is as it was, with the reason that was typed.
    if (answer.outcome === 'cancelled') { merged(kit, { answer: null }); return; }
    if (answer.outcome !== 'refused') merged(kit, FRESH);
    await load(kit, id, answer);
    kit.moveTo('panel-analysisApproval');
  });
}

/**
 * The answer to an analysis (E-16), and why one no longer counts (E-17). `analysisApproval` is `{ id, state: 'reading' | 'read' |
 * 'failed', data, error, answer, reason, isAsking, asked, hearing }`: `answer` is what the last press came to, `reason` the words of a withdrawal,
 * `asked` the reading after the platform that is still to come, and `hearing` is 'asking', 'silent' when the platform did not answer, or null.
 */
export default definePart({
  id: 'analysisApproval', place: 'task', words, screen: () => import('./screen.jsx'),
  // Until the end, and for a task that is stopped or that nobody will do: a yes can be taken back, and a withdrawal that waits is shown.
  panel: { steps: [...LINE.filter((step) => step !== 'to-do'), ...HALTS], order: 30 },
  commands: ['analysisApproval.read', 'analysisApproval.ask', 'analysisApproval.approve', 'analysisApproval.withdraw', 'analysisApproval.finish', 'analysisApproval.drop', 'analysisApproval.restore'],
  quiet: ['analysisApproval.read', 'analysisApproval.ask'],
  perProject: { analysisApproval: null },
  onNews: { task: (kit) => load(kit, kit.get().analysisApproval?.id) },
  actions: (kit) => ({
    readApproval: (id) => load(kit, id),
    readBeforeApproval: () => kit.moveTo(ANALYSIS),
    /** With what is on the page: the computer compares it with what is there now. */
    approveAnalysis: () => press(kit, 'analysisApproval.approve', () => { const { data } = kit.get().analysisApproval; return { version: data.version, document: data.document, taskNow: data.taskNow }; }),
    askWithdrawal(isAsking) { merged(kit, { ...FRESH, isAsking }); kit.moveTo(isAsking ? 'approval-reason' : 'withdraw-approval'); },
    writeWithdrawal: (reason) => merged(kit, { reason }),
    withdrawApproval: () => press(kit, 'analysisApproval.withdraw', () => ({ reason: kit.get().analysisApproval.reason })),
    finishApproval: () => press(kit, 'analysisApproval.finish'),
    dropWithdrawal: () => press(kit, 'analysisApproval.drop'),
    restoreAnswers: () => press(kit, 'analysisApproval.restore'),
  }),
});
