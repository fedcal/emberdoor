/** Starts phases, one at a time for a task (port.mjs says what holds for it). */
import { readOrder } from './events.mjs';
import { hold, isHeld, moved, NO_HOLDS, stateOf } from './holds.mjs';
import { answerOf, branchOf, createRun, inTime } from './run.mjs';

export const REASONS = Object.freeze(['switched-off', 'program-missing', 'too-old', 'signed-out', 'plugins-missing', 'mode', 'not-approved', 'running', 'declined', 'failed']);
/** The program can need this long to start; nobody is asked anything in this time. */
export const LONGEST_START_MS = 10 * 60_000;
/** These may not change the branch, and an analysis nothing but its own folder, which `branchNow` leaves out for it. */
const BRANCH_STAYS = Object.freeze(['draft', 'analysis', 'analysis-changes', 'checks', 'prepare-release']);
/** These make or change the analysis, so no approval of it can be asked for. */
const BEFORE_APPROVAL = Object.freeze(['draft', 'analysis', 'analysis-changes']);

const no = (reason) => Object.freeze({ state: 'no', reason: REASONS.includes(reason) ? reason : 'failed' });

/** What an answer to the start is for the hold. One that cannot be read may have begun something. */
function holdNewsOf(state) {
  if (state === 'started') return state;
  return state === 'no' ? 'refused' : 'failed';
}

/** Starts phases, one at a time for a task (holds.mjs). `runs` are those that go on, by their id. */
export function starter({ given, runs, tell }) {
  const { program, newId, approved, note, clock } = given;
  let holds = NO_HOLDS;
  const step = (runId, news) => { holds = moved(holds, runId, news); return stateOf(holds, runId); };
  const isAsked = (id) => [...runs.values()].some(({ questions }) => questions.has(id));
  const stop = (runId) => Promise.resolve().then(() => program.stop(runId, 'now')).catch(() => { note('program-failed'); throw new Error('not stopped'); });

  /** What the program answers to the start, in time or not. Whatever began and is waited for by nobody has to go. */
  async function ask(run, runId, order) {
    const answer = await Promise.resolve().then(() => program.start({ runId, order, say: run.take })).catch(() => { note('program-failed'); return null; });
    const state = step(runId, holdNewsOf(answer?.state));
    if (state === 'leaving' || (state === 'free' && answer?.state === 'started')) stop(runId).then(() => step(runId, 'stopped'), () => {});
    return answer;
  }
  /** Too late: this stop frees nothing, because the start is still open and can begin after it. */
  function giveUp(runId) {
    note('program-late');
    if (step(runId, 'late') === 'late') stop(runId).catch(() => {});
    return null;
  }
  async function begin(order, runId) {
    const refuse = (reason) => { step(runId, 'refused'); return no(reason); };
    const stays = BRANCH_STAYS.includes(order.phase);
    const before = stays ? await branchOf(given, order) : null;
    // Without it nobody could say at the end that the branch is the same.
    if (stays && before === null) return refuse('failed');
    const isApproved = BEFORE_APPROVAL.includes(order.phase) || (order.approval !== null && (await answerOf(given, () => approved(order))) === true);
    if (!isApproved) return refuse('not-approved');
    const run = createRun({ runId, order, before, given, tell, isAsked, onGone: () => { runs.delete(runId); step(runId, 'gone'); } });
    const answer = await inTime(clock, LONGEST_START_MS, () => ask(run, runId, order), () => giveUp(runId));
    if (answer?.state !== 'started') { run.drop(); return no(answer?.reason); }
    runs.set(runId, run);
    run.open();
    return Object.freeze({ state: 'started', runId });
  }
  return async (raw) => {
    const order = readOrder(raw);
    if (order === null) return no('failed');
    if (isHeld(holds, order.taskId)) return no('running');
    const runId = newId();
    holds = hold(holds, { runId, taskId: order.taskId });
    return begin(order, runId);
  };
}
