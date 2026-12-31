/**
 * The way of a figure from the first record to the tax return. Node standard library only.
 *
 *   chainFindings(steps, rules)   { findings, unmeasured }
 *   roadmapNotes(data, on)        what is announced and not law yet, with the day to look again
 *
 * The tax pack says which methods are digital, which steps may be done by hand, and how a return is sent.
 */

import { kernel } from './kernel.mjs';

const at = (s) => `step ${kernel.brief(s.id)}`;
const way = (s) => `${kernel.brief(s.from)} to ${kernel.brief(s.to)}`;
const ids = (list) => list.map((x) => x.id);
const place = (name) => kernel.normal(String(name)).toLowerCase();

function oneStep(step, rules, reached) {
  const why = `${rules.article}: ${rules.rule}`;
  if (step.method === 'other') return { unmeasured: `${at(step)}, ${way(step)}: the method is other. Who or what moves the figure, and does anybody type or paste it?` };
  if (step.step === 'submission') {
    return ids(rules.submissionMethods).includes(step.method) ? {} : { finding: { at: at(step), rule: 'not-sent-by-api', message: `the return goes from ${way(step)} by ${step.method}`, why } };
  }
  if (ids(rules.digitalMethods).includes(step.method)) return {};
  // A capture is the first time a figure is entered. What a program in this list already holds is not entered for the first time.
  if (step.step === 'capture' && reached.has(place(step.from))) {
    return { finding: { at: at(step), rule: 'manual-step', message: `${kernel.brief(step.carries)} goes from ${way(step)} by ${step.method}, and another step already brings figures to ${kernel.brief(step.from)}: this is not the first time they are entered`, why } };
  }
  if (ids(rules.stepsThatMayBeManual).includes(step.step)) return { byHand: step };
  return { finding: { at: at(step), rule: 'manual-step', message: `${kernel.brief(step.carries)} goes from ${way(step)} by ${step.method}, which is not a digital link`, why } };
}

/** A program that hands a figure on must have received it in some step of this list. */
function loose(steps, reached) {
  return steps.filter((s) => ['transfer', 'submission'].includes(s.step) && !reached.has(place(s.from)))
    .map((s) => ({ at: at(s), rule: 'link-missing', message: `nothing in this list brings a figure to ${kernel.brief(s.from)}`, why: 'Either a step is missing here, or the same program has two names' }));
}

/** From each captured figure, can the submission be reached? */
function deadEnds(steps) {
  const next = Map.groupBy(steps, (s) => place(s.from));
  const arrives = (from) => {
    const [seen, todo] = [new Set(), [from]];
    while (todo.length) {
      const here = todo.pop();
      if (seen.has(here)) continue;
      seen.add(here);
      for (const s of next.get(here) ?? []) { if (s.step === 'submission') return true; todo.push(place(s.to)); }
    }
    return false;
  };
  return steps.filter((s) => s.step === 'capture' && !arrives(place(s.to)))
    .map((s) => ({ at: at(s), rule: 'link-missing', message: `${kernel.brief(s.carries)} reaches ${kernel.brief(s.to)}, and no step takes it on to the return`, why: 'A step that nobody wrote down is often the one done by hand' }));
}

function byHandNote(steps, { stepsThatMayBeManual }) {
  const said = stepsThatMayBeManual.flatMap(({ id, article }) => {
    const mine = steps.filter((s) => s.step === id).map((s) => kernel.brief(s.id));
    return mine.length ? [`${mine.join(', ')} (${id}, ${article})`] : [];
  });
  return said.length ? [`By hand and accepted: ${said.join('; ')}. If one of them passes on a figure that a program already held, write it as a transfer.`] : [];
}

export function chainFindings(steps, rules) {
  if (!steps.some((s) => s.step === 'submission')) return { findings: [], unmeasured: [`no step is a submission, so the chain does not reach ${rules.authority}. How does the return get there?`] };
  const reached = new Set(steps.map((s) => place(s.to)));
  const each = steps.map((s) => oneStep(s, rules, reached));
  return {
    findings: [...each.flatMap((e) => e.finding ?? []), ...loose(steps, reached), ...deadEnds(steps)],
    unmeasured: each.flatMap((e) => e.unmeasured ?? []),
    notes: byHandNote(each.flatMap((e) => e.byHand ?? []), rules),
  };
}

export const roadmapNotes = (data, on) => (data.roadmap ?? []).filter((r) => r.date > on).map((r) =>
  `Announced for ${r.date}, confidence ${r.confidence}: ${r.statement} ${r.why} ${r.watch < on ? `The day to look again was ${r.watch}` : `Look again on ${r.watch}`}: ${r.watchFor}.`);
