#!/usr/bin/env node
/**
 * service-level-report: incidents, times to answer and to restore, and changes followed by an incident, from a saved tracker export.
 *
 *   node service-level-report.mjs --file <items.json> [--root <dir>] [--json]
 *
 * The file holds tracker-item.v1 items, one or a list. An item belongs to a service by the label service:<id>. Times are
 * minutes inside service.hours, and each objective of service.review.objectives is met or missed with its measured value.
 * EXIT CODES: 0 the report · 2 could not measure: no file, no choice of labels or period, an item with no time. There is no 1: whether a figure
 * is good is for the owner. Titles and people are never printed, only the ids of the items.
 */
import fs from 'node:fs';
import path from 'node:path';

import { checkScript, startCheck } from '../lib/check-run.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { minutesWithin, readHours } from '../lib/service-hours.mjs';
import { judgeObjectives, levelOf, objectiveLine, objectiveProblem } from '../lib/service-level.mjs';
import * as clock from '../lib/zones.mjs';

const DAY = 86_400_000;
const words = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim());
const count = (v) => typeof v === 'number' && v > 0;
const ASKS = {
  periodDays: [count, 'How many days does the report cover?'], incidentLabels: [words, 'Which labels does your tracker give to an incident?'],
  changeLabels: [words, 'Which labels does it give to a change in production?'], severityLabels: [words, 'Which labels say how severe an incident is?'], changeWindowHours: [count, 'Within how many hours after a change does an incident count as following it?'],
};
const told = (name, f) => (f.cases ? `${name}: median ${f.median} min, 85th percentile ${f.p85} min (${f.cases} cases${f.leftOut ? `, ${f.leftOut} left out with no time` : ''})` : `${name}: could not be computed (0 cases, ${f.leftOut} with no time)`);

function lineOf(s, objectives, documents) {
  const severity = Object.entries(s.bySeverity).map(([k, n]) => `${k} ${n}`).join(', ');
  return [`${s.service}: ${s.incidents ? `${s.incidents} incidents (${severity})` : 'no incident recorded'}`,
    ...(s.incidents ? [`  ${told('first response', s.firstResponse)}`, `  ${told('restore', s.restore)}`] : ['  first response and restore: no-occurrence']),
    ...(s.open.length ? [`  open-or-unrecorded: ${s.open.join(', ')}`] : []), `  changes: ${s.changes}, followed by an incident: ${s.changesFollowedByIncident}`,
    ...objectives.filter((o) => o.service.trim().toLowerCase() === s.service).map(objectiveLine), ...documents.map((d) => `  objective in ${d}: not measured, a tracker does not show it`)];
}

export const run = checkScript({
  usage: 'usage: service-level-report.mjs --file <items.json> [--root <dir>] [--json]', values: ['file'],
  boundary: 'Minutes inside service.hours, from what the tracker recorded. Public holidays count unless service.hours names them. An incident nobody opened does not show, and no availability figure is stated.',
}, ({ args, root, kernel, now, read }) => {
  const service = kernel.config(root).service ?? {};
  const mine = service.review ?? {};
  const { hours, problem } = readHours(service.hours, clock);
  const wanted = mine.objectives ?? [];
  const unmeasured = Object.entries(ASKS).filter(([k, [fits]]) => !fits(mine[k])).map(([k, [, ask]]) => `${ask} (set service.review.${k} in .emberdoor/config.json)`);
  if (problem) unmeasured.push(problem);
  const wrong = Array.isArray(wanted) ? wanted.map(objectiveProblem).find(Boolean) : 'service.review.objectives is not a list';
  if (wrong) unmeasured.push(`service.review.objectives: ${wrong}`);
  if (!args.file) return { unmeasured: ['say which saved export of the tracker with --file', ...unmeasured] };
  let items;
  try { items = [JSON.parse(fs.readFileSync(path.resolve(root, args.file), 'utf8').replace(/^\uFEFF/, ''))].flat(); } catch (e) { return { unmeasured: [`${args.file} cannot be read as JSON (${e.code ?? 'syntax'})`] }; }
  const good = items.filter((i) => i?.schema === 'tracker-item.v1');
  if (!good.length || good.length !== items.length) return { unmeasured: [`${args.file}: ${items.length - good.length} of ${items.length} entries are not tracker-item.v1`, ...unmeasured] };
  if (unmeasured.length) return { unmeasured };
  const lower = (l) => String(l).trim().toLowerCase();
  const seen = new Set(good.flatMap((i) => i.labels ?? []).map(lower));
  // No incident in the whole file is more often a label spelled another way than a perfect year.
  if (!mine.incidentLabels.some((l) => seen.has(lower(l)))) return { unmeasured: [`no item in the file carries ${mine.incidentLabels.join(' or ')}. The labels there are: ${[...seen].sort().slice(0, 30).join(', ') || 'none'}`] };
  const to = now.getTime();
  const from = to - mine.periodDays * DAY;
  const newest = Math.max(...good.map((i) => kernel.instant(i.updatedAt ?? i.createdAt ?? '') ?? -Infinity));
  if (!(newest >= from)) return { unmeasured: ['nothing in the file is as recent as the period: export it again'] };
  const { services, undated } = levelOf(good, { from, to, labels: { incident: mine.incidentLabels, change: mine.changeLabels, severity: mine.severityLabels }, changeWindowHours: mine.changeWindowHours, instant: kernel.instant, within: (a, b) => minutesWithin(hours, a, b) });
  const objectives = judgeObjectives(wanted, services);
  const promised = read('services').rows;
  const documentsOf = (id) => promised.filter((p) => String(p.id).trim().toLowerCase() === id).flatMap((p) => p.objectives ?? []);
  // The gate on production commands lets an emergency through without an agreement, so the owner sees here how often that happened.
  const changes = read('production-changes');
  const emergencies = changes.file ? changes.rows.filter((r) => r.kind === 'emergency' && kernel.instant(r.opensAt) >= from && kernel.instant(r.opensAt) <= to).map((r) => String(r.id)) : null;
  const quiet = objectives.filter((o) => !services.some((s) => s.service === o.service.trim().toLowerCase()));
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  return { unmeasured: undated.length ? [`no opening time: ${undated.join(', ')}`] : [], extra: { from: day(from), to: day(to), newestItem: day(newest), services, objectives, ...(emergencies ? { emergencyChanges: emergencies } : {}) },
    lines: [`From ${day(from)} to ${day(to)}. Newest item in the file: ${day(newest)}`, ...(services.length ? services.flatMap((s) => lineOf(s, objectives, documentsOf(s.service))) : ['no incident and no change recorded in this period: no-occurrence']), ...quiet.flatMap((o) => [`${o.service}:`, objectiveLine(o)]), ...(emergencies ? [`emergency changes: ${emergencies.length}${emergencies.length ? ` (${emergencies.join(', ')})` : ''}`] : [])] };
});

if (startedDirectly(import.meta.url)) process.exitCode = await startCheck(run);
