/**
 * Whether the approval of an analysis holds now, asked by the port just before it starts a phase that needs one.
 *
 * It is what the step of the task says when only its analysis and its approvals are looked at: the last valid answer is a yes
 * to the analysis and the text that are there now, and nothing is open or missing. What was not read is not a yes. And the
 * order has to name the file of that very answer: one that was made for another yes is refused, as `not-approved`.
 */
import { stepOf } from '../../core/tasks/step-of.mjs';

const NEEDS = Object.freeze(['analysis', 'approvals']);

export const createApproved = (factsOf) => async ({ taskId, approval }) => {
  const facts = await factsOf(taskId);
  if (!facts || NEEDS.some((name) => facts[name] === null || facts.unread.includes(name))) return false;
  const last = facts.approvals.findLast(({ valid, approval: given }) => valid === true && given?.answer === 'yes');
  return typeof last?.file === 'string' && last.file === approval && stepOf({ ...facts, mapped: null, delivery: null, run: null }).step === 'in-development';
};
