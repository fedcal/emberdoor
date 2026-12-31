/**
 * What `emberdoor doctor` and the start of a session say about engagements (ROADMAP M111, M112). Node standard
 * library only. Both callers are in the kernel and add one line each; everything else is here.
 *
 *   engagementHealth(root)        [{ level: 'error' | 'warn', message }]
 *   sessionLines(root, { now })   at most MAX_LINES short lines, none when there is nothing to say
 */

import { queue } from './decisions.mjs';
import { listEngagements } from './engagement.mjs';
import { loadRules } from './engagement-rules.mjs';
import { sweep } from './engagement-sweep.mjs';
import { projectActs } from './project-acts.mjs';
import { clean } from './register-values.mjs';

export const MAX_LINES = 5;
export const MAX_LINE = 160;
const DISABLED = 'boundary notice DISABLED: a deliverable near a reserved act can be closed with no notice';

export function engagementHealth(root) {
  const rules = loadRules(root);
  return [
    ...projectActs(root).problems.map((message) => ({ level: 'error', message })),
    ...rules.problems.map((message) => ({ level: 'error', message })),
    ...(rules.values.boundaryNotice === 'off' ? [{ level: 'warn', message: DISABLED }] : []),
    ...(rules.values.qualityReview === 'off' ? [{ level: 'warn', message: 'quality review DISABLED: nobody outside the work looks at it before it closes' }] : []),
    ...rules.removed.map((id) => ({ level: 'warn', message: `the review ${id} is REMOVED by this project` })),
  ];
}

const short = (s) => { const t = clean(String(s)).replace(/\s+/g, ' '); return t.length > MAX_LINE ? `${t.slice(0, MAX_LINE - 3)}...` : t; };

/** Nothing here is worth a session: a file that cannot be read is one line, never an error. */
export function sessionLines(root, { now = new Date() } = {}) {
  try {
    const rules = loadRules(root);
    const off = rules.values.boundaryNotice === 'off' ? [DISABLED] : [];
    if (!listEngagements(root).items.length) return off.map(short);
    const waiting = queue(root).waiting.length;
    const { findings } = sweep(root, { rules, now });
    const room = MAX_LINES - off.length - (waiting ? 1 : 0);
    const shown = findings.length > room ? [...findings.slice(0, room - 1), `and ${findings.length - room + 1} more: the sweep of the engagement command lists them`] : findings;
    return [...off, ...(waiting ? [`Decisions: ${waiting} waiting for the person: emberdoor decisions`] : []), ...shown].map(short);
  } catch (e) { return [short(`the engagements could not be read: ${e.message}`)]; }
}
