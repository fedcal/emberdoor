/**
 * How far real work follows the way of working (ROADMAP M111, REQ-CONS-ORG-034): eight measures, each with its two
 * numbers. Node standard library only. It reports and does not judge, and it writes nothing.
 *
 *   audit(root, { rules, now })   { engagements, measures: [{ id, what, done, of, percent, parts? }], unmeasured }
 *   measureLine(m)                "2 of 3 (67%)", or could-not-measure when there was nothing to count.
 *
 * A closed engagement is read from the record kept when it closed: its waves may be gone.
 */

import { listEngagements, workedOn } from './engagement.mjs';
import { readSnapshot, reviewsOf } from './engagement-closure.mjs';
import { agentsHere, intake } from './engagement-intake.mjs';
import { engagementOf } from './engagement-cost.mjs';
import { taught } from './engagement-learning.mjs';
import { FAILING } from './engagement-reviews.mjs';
import { allWaves, engagementState } from './engagement-state.mjs';
import { addressees } from './engagement-sweep.mjs';
import { instant } from './register-values.mjs';
import { readEvents } from './usage.mjs';

const ENG = /^eng-[0-9]{4,}\./;

/** Every plan on the blackboard that is worth an engagement, and whether it has one. A plan kept elsewhere is known only when an engagement names it. */
function plans(root, items, agents, unmeasured) {
  const own = new Set(items.map((d) => d.plan).filter(Boolean));
  return allWaves(root, unmeasured).flatMap((w) => w.files.flatMap((f) => f.docs.filter((d) => /^plan\.v[12]$/.test(d.schema) && Array.isArray(d.waves)).map((d) => ({ f, d })))).flatMap(({ f, d }) => {
    let met;
    try { met = intake(d, { agents }).met; } catch { unmeasured.push(`${f.file} is not a valid plan`); return []; }
    if (!met.length) return [];
    return [ENG.test(f.file) || d.waves.some((w) => ENG.test(w.id)) || [...own].some((p) => p.endsWith(`/blackboard/${f.file}`))];
  });
}

/** What is known of one engagement: from its waves while they are there, else from its closing record. */
function look(root, doc, { rules, now, agents, unmeasured }) {
  let kept = null;
  if (doc.status === 'closed') { try { kept = readSnapshot(root, doc.id); } catch { /* one that is gone is what `closings` counts */ } }
  if (doc.status === 'closed') return { doc, kept, sent: kept?.state.sent ?? [], reviews: kept?.reviews ?? [] };
  const state = engagementState(doc, { root, now, agents });
  unmeasured.push(...state.unmeasured);
  return { doc, kept, sent: state.sent, reviews: ['accepted', 'on-hold'].includes(doc.status) ? reviewsOf(root, doc, rules) : [] };
}

/** Usage recorded while some engagement was being worked on, and how much of it names one. */
function attributed(root, items) {
  const times = items.flatMap(workedOn);
  const during = readEvents(root).filter((e) => e.kind === 'usage' && times.some(([from, to]) => instant(e.ts) >= from && (to === null || instant(e.ts) <= to)));
  return { done: during.filter((e) => engagementOf(e)).length, of: during.length };
}

const withPercent = (all) => all.map(({ id, what, done, of, parts }) => ({ id, what, done, of, percent: of ? Math.round((done / of) * 100) : null, ...(parts ? { parts } : {}) }));

export function audit(root, { rules, now = new Date() }) {
  const agents = agentsHere();
  const { items, unmeasured } = listEngagements(root);
  const all = items.map((d) => look(root, d, { rules, now, agents, unmeasured }));
  const known = addressees({ root, agents });
  const sent = all.flatMap((x) => x.sent);
  const asked = sent.filter((h) => h.asks);
  const answered = asked.filter((h) => h.answered);
  const reviews = all.flatMap((x) => x.reviews.map((r) => ({ ...r, closed: x.doc.status === 'closed' }))).filter((r) => !['not-required', 'could-not-measure'].includes(r.state));
  const state = (s) => reviews.filter((r) => r.state === s).length;
  const given = reviews.filter((r) => !['missing', 'waived'].includes(r.state) || r.took);
  const closed = all.filter((x) => x.doc.status === 'closed');
  const expected = closed.filter((x) => x.doc.expectedResult);
  const worth = plans(root, items, agents, unmeasured);
  const count = (list, test) => ({ done: list.filter(test).length, of: list.length });
  const toUser = (h) => h.to.some((t) => t.trim().toLowerCase() === 'user');
  return {
    engagements: items.length,
    measures: withPercent([
      { id: 'plans', what: 'plans worth an engagement that have one', ...count(worth, Boolean) },
      { id: 'addressees', what: 'hand-overs addressed to somebody that exists', ...count(sent, (h) => h.to.length > 0 && h.to.every(known)) },
      { id: 'answers', what: 'hand-overs that waited for an answer and got one', ...count(asked, (h) => h.answered), parts: { 'a decision of the person': answered.filter(toUser).length, 'somebody wrote afterwards': answered.filter((h) => !toUser(h)).length } },
      { id: 'reviews', what: 'required reviews done or waived', ...count(reviews, (r) => ['satisfied', 'waived'].includes(r.state)), parts: { satisfied: state('satisfied'), waived: state('waived'), 'closed without it': reviews.filter((r) => r.closed && FAILING.includes(r.state)).length } },
      { id: 'outsiders', what: 'reviews turned down because the reviewer took part in the work', ...count(given, (r) => r.took) },
      { id: 'closings', what: 'closed engagements with their closing record', ...count(closed, (x) => x.kept), parts: { 'with nothing learned': closed.filter((x) => x.kept && !taught(x.kept.knowledge)).length } },
      { id: 'outcomes', what: 'expected results that somebody looked at afterwards', ...count(expected, (x) => x.doc.outcome) },
      { id: 'attribution', what: 'usage records, while one was open, that name an engagement', ...attributed(root, items) },
    ]),
    unmeasured,
  };
}

export function measureLine({ what, done, of, percent, parts }) {
  if (!of) return `${what}: could-not-measure (nothing to count)`;
  const more = parts ? `; ${Object.entries(parts).map(([k, n]) => `${k}: ${n} of ${of}`).join(', ')}` : '';
  return `${what}: ${done} of ${of} (${percent}%)${more}`;
}
