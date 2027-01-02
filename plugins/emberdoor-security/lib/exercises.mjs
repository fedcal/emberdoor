/**
 * Three ways to find out whether an attack would be seen, each from saved records only.
 *
 *   judgeHunt(hunt, sources, instant)                      did the logs cover the time, and does a find lead anywhere?
 *   judgeExercise(exercise, decisions, runbookText)        does each step it says it used exist in the runbook?
 *   judgePurple(finding, result, { at, alert, risk, maxMinutes, instant })   does the alert belong to that command?
 *   reviewOf(exercise, decisions), planOf(exercise, decisions)               a sound exercise as review.v1, and its missing steps as plan.v1
 */
const flat = (s) => String(s).replace(/[`*_#]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The first moment of the period that no file of this log covers, or null. */
function gapOf(rows, from, to, instant) {
  let reached = from;
  for (const [a, b] of rows.map((r) => [instant(r.from), instant(r.to)]).sort((x, y) => x[0] - y[0])) {
    if (a > reached) return reached;
    reached = Math.max(reached, b);
  }
  return reached < to ? reached : null;
}

export function judgeHunt(hunt, sources, instant) {
  const at = (rule, message, why) => ({ id: hunt.id, rule, message, why });
  const out = { findings: [], unmeasured: [] };
  if (hunt.result === 'could-not-search') out.unmeasured.push(`hunt ${hunt.id} could not be searched: ${hunt.resultLine}`);
  else if (!sources.length) out.unmeasured.push(`hunt ${hunt.id} names no log that was searched`);
  if (hunt.result === 'found' && !hunt.escalation && !hunt.detection) out.findings.push(at('found-and-left', 'something was found and neither an alert nor a rule follows from it', 'Escalate it, or write how it is seen the next time.'));
  if (hunt.result === 'not-found') {
    // Each log has to cover the whole time by itself: two halves of two different logs show two halves of nothing.
    for (const log of new Set(sources.map((s) => flat(s.log)))) {
      const gap = gapOf(sources.filter((s) => flat(s.log) === log), instant(hunt.periodFrom), instant(hunt.periodTo), instant);
      if (gap !== null) out.findings.push(at('range-does-not-cover', `the log "${log}" says nothing from ${new Date(gap).toISOString()}`, 'Not found in a part of the time is not an answer about all of it.'));
    }
  }
  return out;
}

export function judgeExercise(exercise, decisions, runbookText) {
  const lines = new Set(runbookText.split('\n').map((l) => flat(l.replace(/^(?:\s*(?:#+|\d+(?:\.\d+)*[.)]?(?=\s)|[-*])\s*)+/, ''))).filter(Boolean));
  const missing = decisions.filter((d) => d.runbook === 'used' && d.step && ![...lines].some((l) => l === flat(d.step) || l.startsWith(`${flat(d.step)}:`) || l.startsWith(`${flat(d.step)}.`)));
  return [
    ...(decisions.length ? [] : [{ id: exercise.id, rule: 'no-decision', message: 'no event and no decision is written', why: 'A meeting with no decisions is not an exercise.' }]),
    ...missing.map((d) => ({ id: d.id, rule: 'step-not-in-runbook', message: `${JSON.stringify(d.step)} is not a step of ${exercise.runbook}`, why: 'Then the step was missing, and an action has to add it.' })),
  ];
}

export function judgePurple(finding, result, { at, alert, risk, maxMinutes, instant }) {
  const say = (rule, message, why) => ({ id: finding.id, rule, message, why });
  if (!result) return [say('not-replayed', 'nobody compared this finding with the alerts and the logs', 'The test showed a hole. Whether anybody would have seen it is the other half.')];
  if (result.result !== 'detected') {
    if (result.task || risk?.decision === 'accept') return [];
    return [say('unseen-and-left', `${result.result}, with no task and no accepted risk`, 'Write the task for a rule, or let somebody accept it in the security programme.')];
  }
  if (!alert) return [];
  const minutes = Math.round((instant(alert.receivedAt) - instant(at)) / 60_000);
  return Math.abs(minutes) <= maxMinutes ? [] : [say('alert-does-not-match', `the alert ${alert.id} came ${Math.abs(minutes)} minutes ${minutes < 0 ? 'before' : 'after'} the command, and you allow ${maxMinutes}`, 'It was raised by something else.')];
}

const BY = 'emberdoor-security:rehearse-an-attack';
const cut = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}\u2026` : text);
const inOrder = (decisions) => [...decisions].sort((a, b) => a.order - b.order);

/** Each event of the exercise, in order, as a review.v1: what was decided, by whom, and the step that was used or missing. */
export function reviewOf(exercise, decisions) {
  const all = inOrder(decisions);
  const missing = all.filter((d) => d.runbook === 'missing');
  return {
    schema: 'review.v1', producedBy: BY, target: exercise.runbook, dimension: 'incident-runbook', verdict: missing.length ? 'pass-with-comments' : 'pass',
    summary: `Tabletop exercise ${exercise.id} of ${exercise.heldOn} on ${cut(exercise.scenario, 200)}: ${all.length} events, ${missing.length} with no step in the runbook. It says what people decided around a table, not that the steps work.`,
    metrics: { events: all.length, stepsUsed: all.length - missing.length, stepsMissing: missing.length },
    findings: all.map((d) => ({
      schema: 'finding.v1', producedBy: BY, id: d.id, category: 'incident-runbook', severity: d.runbook === 'missing' ? 'medium' : 'info', confidence: 'high',
      title: cut(`${d.order}. ${d.event}`, 120), summary: cut(`Decided by ${d.decidedBy}: ${d.decision}`, 600),
      failureScenario: d.runbook === 'missing' ? `It happens for real, and the runbook has no step for it: ${d.event}` : `None was seen: the step ${JSON.stringify(d.step)} was used.`,
      ...(d.runbook === 'missing' ? { remediation: d.action } : {}),
      evidence: [{ kind: 'file', ref: d.runbook === 'missing' ? exercise.runbook : `${exercise.runbook}: ${d.step}` }, { kind: 'file', ref: `exercise-decisions: ${d.id}` }],
    })),
  };
}

/** One action for each step that was missing, or undefined when none was. An action is for the person who took it, never for an agent. */
export function planOf(exercise, decisions) {
  const missing = inOrder(decisions).filter((d) => d.runbook === 'missing');
  if (!missing.length) return undefined;
  return {
    schema: 'plan.v1', producedBy: BY, goal: `Each step that was missing from ${exercise.runbook} in the exercise ${exercise.id} is added.`,
    waves: [{
      id: exercise.id, tasks: missing.map((d) => ({ id: d.id, description: `${d.action} Owner ${d.actionOwner}, ${d.doneOn ? `done on ${d.doneOn}` : `by ${d.dueOn}`}.`, agent: 'none: a person does it' })),
      gate: { check: 'check-exercises.mjs --what tabletop', exit: 0, items: missing.map((d) => ({ id: d.id, owner: d.actionOwner, until: d.dueOn, doneOn: d.doneOn ?? null })) },
    }],
  };
}
