/**
 * Whether the approval of an analysis holds now, asked by the port just before it starts a phase that needs one.
 *
 * It is what the step of the task says when only its analysis and its approvals are looked at: the last valid answer is a yes
 * to the analysis and the text that are there now, and nothing is open or missing. What was not read is not a yes. The order
 * has to name the file of that very answer, and its folder has to have that answer and the analysis that it is about: agents
 * work with what is in the folder. Anything else is refused, as `not-approved`.
 *
 * First the platform is asked for the answers of this task: a colleague may have taken the yes back, and this clone does not know. Without its
 * answer nothing starts, and the reason is a word of its own. A run that goes on is not stopped.
 */
import { approvalIn } from '../../core/tasks/rules.mjs';
import { stepOf } from '../../core/tasks/step-of.mjs';

export const NOT_READ = 'platform-not-read';
const NEEDS = Object.freeze(['analysis', 'approvals']);
/** The platform answered, and no yes counts with what it said: latest-branches.mjs. */
const LOST = Object.freeze(['gone', 'analysis-gone']);
const isSame = (text, approval) => text !== null && JSON.stringify(approvalIn(text, { now: Infinity }).approval) === JSON.stringify(approval);

/** `inFolder(folder, key, file)` is readApproved of computer/engine/approved-files.mjs, and `latest(taskId)` is `latest` of the service of the approvals. */
export const createApproved = (factsOf, inFolder, latest) => async ({ taskId, folder, approval }) => {
  const asked = await latest(taskId);
  if (asked !== 'ok') return LOST.includes(asked) ? false : NOT_READ;
  const facts = await factsOf(taskId);
  if (!facts || NEEDS.some((name) => facts[name] === null || facts.unread.includes(name))) return false;
  const last = facts.approvals.findLast(({ valid, approval: given }) => valid === true && given?.answer === 'yes' && given.subject.kind === 'analysis' && given.subject.id === facts.task.key);
  if (typeof last?.file !== 'string' || last.file !== approval) return false;
  if (stepOf({ ...facts, mapped: null, delivery: null, run: null }).step !== 'in-development') return false;
  const there = await inFolder(folder, facts.task.key, approval);
  return there.documents.includes(last.approval.subject.document) && isSame(there.approval, last.approval);
};
