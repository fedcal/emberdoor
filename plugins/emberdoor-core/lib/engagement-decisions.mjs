/**
 * What an engagement asks its person (ROADMAP M111, REQ-CONS-ORG-019, -021, -025), as items of the one queue
 * of lib/decisions.mjs. Node standard library only. Derived, never written.
 *
 *   engagementItems(root, unmeasured)   the proposals to accept, the reviews that stop a closing, and the budgets
 *                                       that are used up.
 *   withWaivers(rows, id, items)        the rows, with "waived" where a person's answer still holds.
 *
 * An answer is bound to the question: a review that was missing and is now blocked is asked again, and so is a
 * budget at each further whole budget.
 */

import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { listEngagements } from './engagement.mjs';
import { FAILING, reviewRows } from './engagement-reviews.mjs';
import { loadRules } from './engagement-rules.mjs';
import { spendOf, wavesOf } from './engagement-state.mjs';

const sha = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const item = (kind, subject, question, more = {}) => ({ kind, subject, question, from: 'emberdoor', since: null, choices: null, sha256: sha([kind, subject, question]), ...more });

/** The command of this version: `engagement` is not a verb of the `emberdoor` program yet, so the script is named. */
const SCRIPT = fileURLToPath(new URL('../scripts/engagement.mjs', import.meta.url));
const proposal = (doc) => item('engagement', doc.id, `Accept this work? ${doc.title}`, { since: doc.opened, sha256: sha(doc), command: `node "${SCRIPT}" accept ${doc.id} --by "${doc.request.decisionOwner}"` });

function waivers(doc, root, rules) {
  return reviewRows(doc, { root, rules, waves: wavesOf(root, doc.id) }).filter((r) => r.disposition === 'gate' && [...FAILING, 'could-not-measure'].includes(r.state))
    .map((r) => item('waiver', `${doc.id} ${r.id}`, `The review of ${r.about} is ${r.state} (${r.why}). May ${doc.id} close without it, until a day you choose?`, { choices: ['waive'] }));
}

function budget(doc, root) {
  const limit = doc.budget?.tokens;
  const used = limit ? spendOf(root, doc.id)?.tokens ?? 0 : 0;
  if (!limit || used <= limit) return [];
  const times = Math.ceil(used / limit) - 1;
  return [item('budget', doc.id, `${doc.id} has used more than ${times === 1 ? 'its budget' : `${times} times its budget`} of ${limit} tokens (measured). Go on?`, { choices: ['continue', 'hold'] })];
}

export function engagementItems(root, unmeasured) {
  const { items, unmeasured: unread } = listEngagements(root);
  unmeasured.push(...unread);
  const live = items.filter((d) => ['accepted', 'on-hold'].includes(d.status));
  const rules = live.length ? loadRules(root) : null;
  if (rules?.problems.length) unmeasured.push(...rules.problems);
  return [...items.filter((d) => d.status === 'proposed').map(proposal), ...live.flatMap((d) => [...waivers(d, root, rules), ...budget(d, root)])];
}

export function withWaivers(rows, id, items) {
  return rows.map((r) => {
    const given = items.find((i) => i.kind === 'waiver' && i.subject === `${id} ${r.id}` && i.decision?.choice === 'waive' && !i.expired);
    return given ? { ...r, state: 'waived', was: r.state, waiver: { by: given.decision.by, reason: given.decision.reason, expires: given.decision.expires } } : r;
  });
}
