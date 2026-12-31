/**
 * What was forgotten in the work of all engagements (ROADMAP M111, M114). Node standard library only. It
 * reads the blackboard and the records, and writes nothing.
 *
 *   sweep(root, { rules, now })   { engagements, findings, notes, counts, unmeasured }
 *
 * `counts` are "n of m", never a percentage alone: three of four and 300 of 400 are not the same evidence.
 */

import { directory } from './departments.mjs';
import { listEngagements } from './engagement.mjs';
import { agentsHere } from './engagement-intake.mjs';
import { RULES_FILE } from './engagement-rules.mjs';
import { engagementState } from './engagement-state.mjs';
import { DAY_MS, agentSlug } from './register-values.mjs';
import { today } from './registers.mjs';

/** Can anybody receive what is addressed to `to`: the person, an agent that is here, or a department. */
export function addressees({ root, agents }) {
  const departments = new Set(directory({ root }).rows.map((r) => r.id));
  const names = new Set(agents.map((a) => a.name));
  return (to) => to.trim().toLowerCase() === 'user' || names.has(agentSlug(to)) || departments.has(to) || departments.has(`emberdoor-${to}`);
}

/** The closed engagements whose expected result is to be looked at by now, and nobody said what became of it. */
export const reviewsDue = (items, on) => items.filter((d) => d.status === 'closed' && d.reviewOn && d.reviewOn <= on && !d.outcome);

function dueSince(day, on) {
  const days = Math.round((Date.parse(on) - Date.parse(day)) / DAY_MS);
  return days ? ` is overdue by ${days} day${days === 1 ? '' : 's'}: its result was to be looked at on ${day}` : ': its result is to be looked at today';
}

export function sweep(root, { rules, now = new Date() }) {
  const agents = agentsHere();
  const { items, unmeasured } = listEngagements(root);
  const known = addressees({ root, agents });
  const states = items.filter((d) => ['accepted', 'on-hold', 'proposed'].includes(d.status)).map((d) => engagementState(d, { root, now, agents }));
  const all = states.flatMap((s) => s.sent.map((h) => ({ ...h, id: s.id })));
  const lost = all.filter((h) => !h.to.length || h.to.some((t) => !known(t)));
  const asked = all.filter((h) => h.asks);
  const open = asked.filter((h) => !h.answered);
  const limit = rules.values.overdueDays;
  const late = open.filter((h) => h.days > limit);
  const signals = states.flatMap((s) => s.signals.map((x) => ({ ...x, engagement: s.id })));
  const pending = signals.filter((x) => !x.answered);
  return {
    engagements: items.length,
    findings: [
      ...lost.map((h) => `${h.file} is addressed to ${h.to.filter((t) => !known(t)).join(', ') || 'nobody'}: there is no such agent or department`),
      ...late.map((h) => `${h.file} has waited ${h.days} days for ${h.to.join(', ')} (limit ${limit})`),
      ...pending.map((x) => `${x.file}: the signal ${x.id} has no disposition`),
      ...reviewsDue(items, today(now)).map((d) => `${d.id}${dueSince(d.reviewOn, today(now))}: ${d.expectedResult ?? d.title}`),
    ],
    notes: [
      ...open.filter((h) => !late.includes(h)).map((h) => `${h.file} waits for ${h.to.join(', ')}, ${h.days} days`),
      ...(open.length && !rules.overrides.some((o) => o.key === 'overdueDays') ? [`the limit of ${limit} days is Emberdoor's own default: no requirement sets one. To change it, write "overdueDays" in .emberdoor/${RULES_FILE}`] : []),
    ],
    counts: [
      ['hand-overs with an addressee that exists', all.length - lost.length, all.length],
      ['questions answered', asked.length - open.length, asked.length],
      ['signals with a disposition', signals.length - pending.length, signals.length],
    ].map(([what, done, of]) => ({ what, done, of })),
    unmeasured: [...unmeasured, ...states.flatMap((s) => s.unmeasured)],
  };
}
