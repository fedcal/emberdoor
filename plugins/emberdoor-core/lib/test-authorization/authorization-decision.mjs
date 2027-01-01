/**
 * May this run of an active test go ahead now? The gate asks it for every run it finds in a command.
 *
 *   decideRun(run, { tests, authorisations, now, kernel })   { allowed: { test, authorisation } } or { reasons: [text] }
 *
 * A run is covered when one planned test of the register security-tests, of the same activity, is covered by its written
 * permission, has begun and is not over, and holds every target the command names. Whatever cannot be read is a refusal.
 */
import { judgePlanned } from './planned-test.mjs';
import { covers, parseTarget } from './targets.mjs';

/** The targets of the command that no target of the planned test holds, each with the reason. */
function outside(run, test, ip) {
  const planned = test.targets.map((t) => parseTarget(t, ip)).filter((t) => !t.unclear);
  return run.targets.flatMap((text) => {
    const target = parseTarget(text, ip);
    if (target.unclear) return [`the target ${JSON.stringify(text)} cannot be compared: ${target.unclear}`];
    return planned.some((p) => covers(p, target, ip)) ? [] : [`${text} is not among the targets of the planned test ${test.id}`];
  });
}

export function decideRun(run, { tests, authorisations, now, kernel }) {
  if (run.problem) return { reasons: [run.problem] };
  const unread = [...tests.unmeasured.map((u) => `security-tests: ${u}`), ...authorisations.unmeasured.map((u) => `test-authorisations: ${u}`)];
  if (unread.length) return { reasons: ['no written permission could be read', ...unread] };
  const mine = tests.rows.filter((t) => t.activity === run.category && t.state === 'planned');
  if (!mine.length) return { reasons: [`no test of the kind ${run.category} is planned`] };
  const reasons = [];
  for (const test of mine) {
    const verdict = judgePlanned(test, { tests, authorisations, now, kernel });
    const why = verdict.reasons.map((r) => `${r.rule}: ${r.message}`);
    if (!why.length && !verdict.startsNow) why.push(`it begins at ${test.startsAt}`);
    // The whole planned test was compared with the permission. The command may hold less of it, never more.
    if (!why.length) {
      why.push(...outside(run, test, kernel));
      if (!why.length && run.targets.length) {
        const own = judgePlanned({ ...test, targets: run.targets }, { tests, authorisations, now, kernel });
        why.push(...own.reasons.map((r) => `${r.rule}: ${r.message}`));
      }
    }
    if (!why.length) return { allowed: { test: test.id, authorisation: verdict.authorisation, endsAt: test.endsAt } };
    reasons.push(...why.map((w) => `test ${test.id}: ${w}`));
  }
  return { reasons };
}
