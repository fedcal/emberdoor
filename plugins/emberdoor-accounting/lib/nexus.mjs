/**
 * The facts about sales tax, state by state. Node standard library only.
 *
 *   nexusFindings(rows)   { findings, unmeasured, notes }
 *
 * It asks whether each fact is there. It never compares sales with a threshold: how a state counts is in its
 * statute, and what follows is a decision of a professional.
 */

import { kernel } from './kernel.mjs';

const at = (r) => `state ${kernel.brief(r.state)}`;

export function nexusFindings(rows) {
  const undated = rows.filter((r) => r.source && !kernel.isFilled(r.source.expires));
  const unknown = rows.filter((r) => r.physicalPresence === 'unknown');
  const open = rows.filter((r) => r.decision === 'open');
  return {
    findings: undated.map((r) => ({ at: at(r), rule: 'no-day-to-read-again', message: 'the source has no expires', why: 'States change these rules one by one. Choose the day somebody reads the statute again' })),
    unmeasured: unknown.map((r) => `${at(r)}: undetermined. Do you have people, stock, an office or a warehouse there?`),
    notes: open.length ? [`${open.length} ${open.length === 1 ? 'state waits' : 'states wait'} for the decision of a professional: ${open.map((r) => kernel.brief(r.state)).join(', ')}.`] : [],
  };
}
