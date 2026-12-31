/**
 * Does a written authorisation cover one planned test? A pure decision: no file, no clock, no network.
 *
 *   judge({ test, authorisation, sameDocument, unplaced, now }, kernel)   { reasons: [{ rule, message }], notes: [], startsNow }
 *   otherRows(authorisation, rows)    { sameDocument, unplaced }: the other rows that speak of the same signed document
 *   UNCLEAR                           the rules that mean "could not tell", exit 2
 *
 * An empty `reasons` means covered. The test and its authorisation must already have passed the register engine: a row
 * with a wrong or missing value never gets here (see scripts/check-test-authorisation.mjs).
 * It checks the calendar and the targets, not the law: a signature is for a person to read.
 */

import crypto from 'node:crypto';
import path from 'node:path';

import { judgeTargets } from './targets.mjs';
import { isZone } from './zones.mjs';

export const UNCLEAR = new Set(['scope-not-clear', 'target-not-clear', 'same-machine-not-known', 'hours-not-clear', 'time-zone-not-clear', 'authorisation-ambiguous', 'withdrawal-not-clear', 'permission-too-long']);
const EMPTY_FILE = crypto.createHash('sha256').update('').digest('hex');

const MINUTE = 60_000;
const MAX_SITTING = 7 * 24 * 60 * MINUTE;
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/** The weekday and the minute of the day where the test runs. */
function clock(timeZone) {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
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
  const local = isZone(a.timeZone) ? clock(a.timeZone) : null;
  if (!local) return { rule: 'time-zone-not-clear', message: `${a.timeZone} cannot be read in one way: write the area and the city, for example Europe/Rome, or UTC` };
  if (end - start > MAX_SITTING) return { rule: 'sitting-too-long', message: 'the test is longer than seven days: write one row for each sitting' };
  // Every minute is asked, so a change of clock or a closed day in the middle cannot be stepped over.
  const moments = [start, end - 1];
  for (let t = Math.floor(start / MINUTE) * MINUTE + MINUTE; t < end; t += MINUTE) moments.push(t);
  if (moments.every((t) => insideHours(a, local(t)))) return null;
  return { rule: 'outside-allowed-hours', message: `part of it falls outside ${a.allowedHours} (${a.timeZone}) on ${a.allowedDays.join(', ')}` };
}

/** Ours and not of any law: no permission for a test needs longer, and a year typed wrongly shows here. */
const MAX_PERMISSION_DAYS = 366;

function windowProblems(a, { start, end, now }, instant) {
  const [from, to] = [instant(a.validFrom), instant(a.validTo)];
  const out = [];
  if (to - from > MAX_PERMISSION_DAYS * 24 * 60 * MINUTE) {
    out.push({ rule: 'permission-too-long', message: `the permission runs from ${a.validFrom} to ${a.validTo}, longer than ${MAX_PERMISSION_DAYS} days: check the year in the signed document, or ask for a shorter permission` });
  }
  if (now > to) out.push({ rule: 'authorisation-expired', message: `the permission ended at ${a.validTo}` });
  if (start < from || end > to) out.push({ rule: 'outside-window', message: `the permission holds from ${a.validFrom} to ${a.validTo}` });
  if (now >= end) out.push({ rule: 'test-time-passed', message: 'the planned time is over: plan it again' });
  return out;
}

const fingerprint = ({ document: d }) => (/^[0-9a-f]{64}$/i.test(d?.sha256 ?? '') ? d.sha256.toLowerCase() : null);
/** The file inside the project a row names, in one form, or null: a link or an absolute path cannot be compared. */
function fileOf({ document: d }) {
  const written = typeof d === 'string' ? d : d?.path;
  if (typeof written !== 'string' || /^([a-z][a-z0-9+.-]*:|[\\/])/i.test(written)) return null;
  const file = path.posix.normalize(written.trim().replaceAll('\\', '/')).normalize('NFC').toLowerCase();
  return file.startsWith('../') ? null : file;
}
const isClosed = (r) => r.state !== 'in-force' || Boolean(r.withdrawnOn);

/**
 * What the other rows say about the signed document of this one. The fingerprint decides. A row with none speaks for
 * every version of its file, and a withdrawn one that names no file at all could be about this document.
 */
export function otherRows(a, rows) {
  const others = rows.filter((r) => r !== a);
  const bare = others.filter((r) => fingerprint(r) === null);
  const file = fileOf(a);
  return {
    sameDocument: others.filter((r) => (fingerprint(r) === null ? file !== null && fileOf(r) === file : fingerprint(r) === fingerprint(a))),
    unplaced: bare.filter((r) => (r.state === 'withdrawn' || r.withdrawnOn) && fileOf(r) === null),
  };
}

/** A withdrawal closes the document wherever it is written: in this row whatever its state says, or in another row. */
function closedProblems(a, sameDocument, unplaced) {
  const out = unplaced.map((r) => ({ rule: 'withdrawal-not-clear', message: `${r.id} was withdrawn and does not name a file of the project, so it could be about this document: give it the path and the sha256` }));
  if (a.state !== 'in-force') out.push({ rule: 'not-in-force', message: `the permission is recorded as ${a.state}` });
  else if (a.withdrawnOn) out.push({ rule: 'not-in-force', message: `the permission was withdrawn on ${a.withdrawnOn}` });
  const closed = sameDocument.find(isClosed);
  if (closed) out.push({ rule: 'not-in-force', message: `${closed.id} records the same signed document as no longer in force` });
  return out;
}

function documentProblem({ document: doc }) {
  if (typeof doc !== 'object' || !doc.path || !doc.sha256) {
    return { rule: 'document-without-fingerprint', message: 'the signed document needs its path in the project and its sha256: a link or a bare path can change with nobody noticing' };
  }
  return doc.sha256.toLowerCase() === EMPTY_FILE ? { rule: 'document-empty', message: 'the signed document is an empty file' } : null;
}

function testerProblem(test, a, normal) {
  const same = (x) => normal(x, { type: 'person' }) === normal(test.tester, { type: 'person' });
  return [a.testerContact, ...(a.testers ?? [])].some(same) ? null : { rule: 'tester-not-named', message: `${test.tester} is not among the testers the permission names` };
}

/** The limits of a row, in words that can be read even when the engine refused that row. */
const listed = (rows, field) => rows.flatMap((r) => r[field] ?? []).map(String);

export function judge({ test, authorisation: a, sameDocument = [], unplaced = [], now }, kernel) {
  const [start, end] = [kernel.instant(test.startsAt), kernel.instant(test.endsAt)];
  const at = { start, end, now: now.getTime() };
  const reasons = [
    ...closedProblems(a, sameDocument, unplaced),documentProblem(a), ...windowProblems(a, at, kernel.instant), hoursProblem(a, start, end), testerProblem(test, a, kernel.normal),
  ].filter(Boolean);
  if (!a.allowedActivities.includes(test.activity)) {
    reasons.push({ rule: 'activity-not-allowed', message: `${test.activity} is not one of ${a.allowedActivities.join(', ')}` });
  }
  // One signed document can fill several rows: what any of them keeps out stays out.
  const all = [a, ...sameDocument];
  const [outOfScope, prohibited, addresses] = ['outOfScope', 'prohibited', 'addresses'].map((field) => listed(all, field));
  const targets = judgeTargets({ inScope: a.inScope, outOfScope, prohibited, addresses, targets: test.targets, activity: test.activity }, kernel);
  reasons.push(...targets.reasons);
  const told = a.addresses?.length ? [`Addresses as stated by ${a.addressesConfirmedBy}. They can change: ask again if a system has moved.`] : [];
  if (kernel.normal(String(test.tester)) === kernel.normal(String(a.authoriser))) told.push(`${a.authoriser} signs the permission and does the test. That is right only when the systems are their own.`);
  return { reasons, notes: [...targets.notes, ...told], startsNow: !reasons.length && at.now >= start };
}
