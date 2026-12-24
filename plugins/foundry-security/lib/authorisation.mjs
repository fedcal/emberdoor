/**
 * Does a written authorisation cover one planned test? A pure decision: no file, no clock, no network.
 *
 *   judge({ test, authorisation, now }, kernel)   { reasons: [{ rule, message }], notes: [], startsNow }
 *
 * An empty `reasons` means covered. The rows must already have passed the register engine: a row with a
 * wrong or missing value never reaches this function (see scripts/check-test-authorisation.mjs).
 * It checks the calendar and the targets, not the law: a signature is for a person to read.
 */

import { judgeTargets } from './targets.mjs';

const MINUTE = 60_000;
const MAX_SITTING = 7 * 24 * 60 * MINUTE;
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/** The weekday and the minute of the day where the test runs, or null for a zone nobody knows. */
function clock(timeZone) {
  let format;
  try {
    format = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  } catch { return null; }
  return (ms) => {
    const p = Object.fromEntries(format.formatToParts(ms).map((x) => [x.type, x.value]));
    return { day: DAYS.indexOf(p.weekday.toLowerCase()), minute: Number(p.hour) * 60 + Number(p.minute) };
  };
}

/** Is a moment inside the allowed hours? A night that passes midnight belongs to the day it begins on. */
function insideHours({ allowedHours, allowedDays }, at) {
  const [from, to] = allowedHours.split('-').map(minutes);
  const on = (day) => allowedDays.includes(DAYS[(day + 7) % 7]);
  if (from < to) return on(at.day) && at.minute >= from && at.minute < to;
  return (at.minute >= from && on(at.day)) || (at.minute < to && on(at.day - 1));
}

function hoursProblem(a, start, end) {
  const [from, to] = a.allowedHours.split('-').map(minutes);
  if (from === to) return { rule: 'hours-not-clear', message: `${a.allowedHours} has no length: write 00:00-24:00 for any hour` };
  const local = clock(a.timeZone);
  if (!local) return { rule: 'time-zone-unknown', message: `${a.timeZone} is not a time zone, for example Europe/Rome` };
  if (end - start > MAX_SITTING) return { rule: 'sitting-too-long', message: 'the test is longer than seven days: write one row for each sitting' };
  // Every minute is asked, so a change of clock or a closed day in the middle cannot be stepped over.
  const moments = [start, end - 1];
  for (let t = Math.floor(start / MINUTE) * MINUTE + MINUTE; t < end; t += MINUTE) moments.push(t);
  if (moments.every((t) => insideHours(a, local(t)))) return null;
  return { rule: 'outside-allowed-hours', message: `part of it falls outside ${a.allowedHours} (${a.timeZone}) on ${a.allowedDays.join(', ')}` };
}

function windowProblems(a, { start, end, now }, instant) {
  const [from, to] = [instant(a.validFrom), instant(a.validTo)];
  const out = [];
  if (now > to) out.push({ rule: 'authorisation-expired', message: `the permission ended at ${a.validTo}` });
  if (start < from || end > to) out.push({ rule: 'outside-window', message: `the permission holds from ${a.validFrom} to ${a.validTo}` });
  if (now >= end) out.push({ rule: 'test-time-passed', message: 'the planned time is over: plan it again' });
  return out;
}

export function judge({ test, authorisation: a, now }, kernel) {
  const [start, end] = [kernel.instant(test.startsAt), kernel.instant(test.endsAt)];
  const at = { start, end, now: now.getTime() };
  const reasons = [];
  if (a.state !== 'in-force') reasons.push({ rule: 'not-in-force', message: `the permission is recorded as ${a.state}` });
  if (typeof a.document !== 'object' || !a.document.path || !a.document.sha256) {
    reasons.push({ rule: 'document-without-fingerprint', message: 'the signed document needs its path in the project and its sha256: a link or a bare path can change with nobody noticing' });
  }
  reasons.push(...windowProblems(a, at, kernel.instant));
  const hours = hoursProblem(a, start, end);
  if (hours) reasons.push(hours);
  if (!a.allowedActivities.includes(test.activity)) {
    reasons.push({ rule: 'activity-not-allowed', message: `${test.activity} is not one of ${a.allowedActivities.join(', ')}` });
  }
  const targets = judgeTargets({ inScope: a.inScope, outOfScope: a.outOfScope, targets: test.targets }, kernel);
  reasons.push(...targets.reasons);
  return { reasons, notes: targets.notes, startsNow: !reasons.length && at.now >= start };
}
