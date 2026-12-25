/**
 * What the facts say of the analysis of a task (docs/adr/0013, sections 2 to 4). Pure functions. Node standard library only.
 *
 *   analysisOf(view, { rules, forge, group }) -> { latest, begun, approved }
 *     latest     the version with the highest number, or null
 *     begun      the fact that shows that the analysis began: a version, or its branch; null when there is none
 *     approved   the answer that approves `latest` for the text that the task has now, or null
 *
 * `rules` are the ones of tasks.json (lib/group-files.mjs), `forge` the platform that holds the code, `group` the accounts
 * that the delivery file lists.
 *
 * The answers are read in the order of their numbers, never of their times: each computer has its own clock. The last
 * one that counts decides. A yes or a no counts from an account of the list, on the platform of the code, that does not
 * judge its own work in a group. A withdrawal counts from such an account too, and always from who gave the yes.
 */
import { lastOf } from './facts.mjs';
import { sameAccount } from './decisions.mjs';

const has = (list, account) => list.some((a) => sameAccount(a, account));

/** Two or more people: whoever is on a list, and whoever worked on this task. An account of another platform can be the same person. */
function isGroup(view, { rules, forge, group }) {
  const worked = [...(view.analyses ?? []).flatMap((a) => a.authors ?? []), ...view.items.map((i) => i.assignee)];
  const people = [...rules.members, ...rules.approvers, ...group, ...worked].filter((a) => a?.provider === forge);
  return people.some((a) => !sameAccount(a, people[0]));
}

function mayAnswer(answer, view, ctx, isOwn) {
  return answer.by.provider === ctx.forge && has(ctx.rules.approvers, answer.by) && !(isOwn && isGroup(view, ctx));
}

/** The last answer that counts, whichever version it is about. */
function lastAnswer(view, ctx) {
  const wroteIt = ({ version, by }) => (view.analyses ?? []).some((a) => a.version === version && has(a.authors ?? [], by));
  return [...(view.approvals ?? [])].sort((a, b) => a.number - b.number).reduce((last, answer) => {
    const takesBack = answer.answer === 'withdrawn' && last?.answer === 'yes' && last.version === answer.version && sameAccount(last.by, answer.by);
    return takesBack || mayAnswer(answer, view, ctx, answer.ownWork || wroteIt(answer)) ? answer : last;
  }, null);
}

export function analysisOf(view, ctx) {
  const latest = (view.analyses ?? []).reduce((best, a) => (!best || a.version > best.version ? a : best), null);
  const begun = latest ?? lastOf(view.branches, (b) => b.analysis);
  const last = latest?.ready ? lastAnswer(view, ctx) : null;
  const isThisOne = last?.answer === 'yes' && last.version === latest.version && last.document === latest.document && last.task === lastOf(view.texts ?? [])?.digest;
  return { latest, begun, approved: isThisOne ? last : null };
}
