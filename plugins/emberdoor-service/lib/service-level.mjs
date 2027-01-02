/**
 * Service-level figures from the items of a tracker (tracker-item.v1), each with the number of cases behind it.
 *
 *   levelOf(items, { from, to, labels, changeWindowHours, instant, within })   one entry for each service
 *
 * An incident opens at createdAt, has its first response when it enters work (flow.enteredInProgress) and is restored when it is
 * done (flow.enteredDone, else closedAt). `within(a, b)` counts the minutes that fall inside the hours of the service. What has no
 * time is left out and counted.
 *
 *   judgeObjectives(objectives, services)   one line for each: met, missed or no-occurrence, with the measured value
 */
const lower = (list) => new Set((list ?? []).map((l) => String(l).trim().toLowerCase()));
const labelsOf = (item) => (item.labels ?? []).map((l) => String(l).trim().toLowerCase());
const has = (item, wanted) => labelsOf(item).some((l) => wanted.has(l));
const serviceOf = (item) => labelsOf(item).find((l) => l.startsWith('service:'))?.slice(8).trim() || '(no service label)';

/** Nearest rank: always a time that was measured, never one between two. */
export const percentile = (sorted, p) => (sorted.length ? sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] : null);
function figure(list) {
  const known = list.filter((m) => m !== null).sort((a, b) => a - b);
  return { cases: known.length, leftOut: list.length - known.length, median: percentile(known, 0.5), p85: percentile(known, 0.85) };
}

export function levelOf(items, { from, to, labels, changeWindowHours, instant, within }) {
  const [incident, change, severity] = [lower(labels.incident), lower(labels.change), lower(labels.severity)];
  const time = (v) => (v === undefined || v === null ? null : instant(v));
  const minutes = (item, end) => { const [a, b] = [time(item.createdAt), time(end)]; return a === null || b === null || b < a ? null : within(a, b); };
  const real = items.filter((i) => i.state !== 'cancelled');
  const inside = (t) => t !== null && t >= from && t <= to;
  const undated = real.filter((i) => has(i, incident) && time(i.createdAt) === null).map((i) => i.sourceId);
  const incidents = real.filter((i) => has(i, incident) && inside(time(i.createdAt)));
  const done = (i) => time(i.flow?.enteredDone ?? i.closedAt);
  const changes = real.filter((i) => has(i, change) && !has(i, incident) && i.state === 'done' && inside(done(i)));
  const services = [...new Set([...incidents, ...changes].map(serviceOf))].sort();
  return { undated, services: services.map((service) => {
    const [mine, moved] = [incidents, changes].map((l) => l.filter((i) => serviceOf(i) === service));
    const followed = moved.filter((c) => mine.some((i) => { const gap = time(i.createdAt) - done(c); return gap >= 0 && gap <= changeWindowHours * 3_600_000; }));
    const bySeverity = {};
    for (const i of mine) { const s = labelsOf(i).find((l) => severity.has(l)) ?? 'no severity label'; bySeverity[s] = (bySeverity[s] ?? 0) + 1; }
    const open = mine.filter((i) => (i.state !== 'done') || done(i) === null).map((i) => i.sourceId);
    return { service, incidents: mine.length, bySeverity, open,
      firstResponse: figure(mine.map((i) => (i.flow?.historyRead === false ? null : minutes(i, i.flow?.enteredInProgress)))),
      restore: figure(mine.map((i) => (i.state === 'done' ? minutes(i, i.flow?.enteredDone ?? i.closedAt) : null))),
      changes: moved.length, changesFollowedByIncident: followed.length };
  }) };
}

const FIGURES = { firstResponse: 'first response', restore: 'restore' };
/** Why an objective cannot be compared, or null. */
export function objectiveProblem(o) {
  const right = typeof o?.service === 'string' && o.service.trim() && Object.hasOwn(FIGURES, o.figure) && ['median', 'p85'].includes(o.statistic) && Number.isFinite(o.atMostMinutes) && o.atMostMinutes > 0;
  return right ? null : 'an objective needs service, figure (firstResponse or restore), statistic (median or p85) and atMostMinutes';
}

export function judgeObjectives(objectives, services) {
  return objectives.map((o) => {
    const got = services.find((s) => s.service === o.service.trim().toLowerCase())?.[o.figure];
    const measured = got?.[o.statistic] ?? null;
    return { service: o.service, figure: o.figure, statistic: o.statistic, atMostMinutes: o.atMostMinutes, measured, cases: got?.cases ?? 0, leftOut: got?.leftOut ?? 0, answer: measured === null ? 'no-occurrence' : measured <= o.atMostMinutes ? 'met' : 'missed' };
  });
}
export const objectiveLine = (o) => `  objective: ${FIGURES[o.figure]}, ${o.statistic === 'p85' ? '85th percentile' : 'median'} at most ${o.atMostMinutes} min: ${o.answer}${o.measured === null ? '' : `, measured ${o.measured} min`} (${o.cases} cases${o.leftOut ? `, ${o.leftOut} left out` : ''})`;
