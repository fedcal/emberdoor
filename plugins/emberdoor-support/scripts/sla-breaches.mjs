#!/usr/bin/env node
// Which tickets broke their response or resolution time, counted in business hours?
//
//   node sla-breaches.mjs --tickets <export.csv> --calendar <calendar.json> [--now "YYYY-MM-DD HH:MM"] [--root <project>] [--json]
//
// calendar.json: { "from", "to", "week": { "mon": ["09:00","17:00"], ... }, "holidays": ["YYYY-MM-DD"],
// "targets": { "<priority>": { "firstResponseHours": 4, "resolutionHours": 16 } } }.
// Every time in the export and in --now is the local time of that calendar. Exit 0, 1 or 2.
import path from 'node:path';
import { parseCsv } from '../lib/csv.mjs';
import { isDay, isNumber, isObject, isText, program, readJson, readText } from '../lib/report.mjs';

const BOUNDARY = 'Boundary: times are read as the local clock of the calendar, so a change of daylight saving time inside opening hours is not counted. Time a ticket waits on the customer is not subtracted.';
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const COLUMNS = ['id', 'priority', 'opened', 'firstResponse', 'resolved'];
const CLOCK = /^([01]\d|2[0-4]):([0-5]\d)$/;
const DAY_MS = 86_400_000;

const minutes = (s) => { const m = CLOCK.exec(s ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
function moment(s) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?$/.exec(s ?? '');
  return m && isDay(m[1]) && minutes(m[2]) !== null ? { day: m[1], minute: minutes(m[2]), key: `${m[1]} ${m[2]}` } : null;
}

function calendarProblems(c) {
  if (!isObject(c) || !isDay(c.from) || !isDay(c.to) || c.from > c.to) return ['the calendar needs "from" and "to", the days its holidays are complete for'];
  const out = [];
  if (!Array.isArray(c.holidays) || !c.holidays.every(isDay)) out.push('the calendar needs "holidays", a list of days (empty when there are none)');
  const week = Object.entries(isObject(c.week) ? c.week : {});
  if (!week.length || !week.every(([d, h]) => DAYS.includes(d) && Array.isArray(h) && h.length === 2 && minutes(h[0]) !== null && minutes(h[1]) !== null && minutes(h[0]) < minutes(h[1]))) out.push('"week" must give opening and closing time for each working day (mon to sun)');
  if (!isObject(c.targets) || !Object.keys(c.targets).length) out.push('the calendar needs "targets" for each priority');
  return out;
}

/** Business minutes between two moments, or null when a day between them is outside the calendar. */
function worked(c, a, b) {
  if (a.day < c.from || b.day > c.to) return null;
  let total = 0;
  for (let t = Date.parse(a.day); t <= Date.parse(b.day); t += DAY_MS) {
    const day = new Date(t).toISOString().slice(0, 10);
    const hours = c.week[DAYS[new Date(t).getUTCDay()]];
    if (!hours || c.holidays.includes(day)) continue;
    const from = Math.max(minutes(hours[0]), day === a.day ? a.minute : 0);
    const to = Math.min(minutes(hours[1]), day === b.day ? b.minute : 1440);
    total += Math.max(0, to - from);
  }
  return total;
}

const localNow = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${d.toTimeString().slice(0, 5)}`;

program(import.meta.url, ['tickets', 'calendar', 'now'], BOUNDARY, (args, out) => {
  if (!isText(args.calendar)) { out.unmeasured.push('no --calendar was given: without the business calendar no breach can be computed'); return; }
  if (!isText(args.tickets)) { out.unmeasured.push('no --tickets export was given'); return; }
  const cal = readJson(path.resolve(args.root, args.calendar));
  if (cal.error) { out.unmeasured.push(`${args.calendar} ${cal.error}`); return; }
  out.unmeasured.push(...calendarProblems(cal.value));
  if (out.unmeasured.length) return;
  const text = readText(path.resolve(args.root, args.tickets));
  const csv = text.error ? text : parseCsv(text.value);
  if (csv.error) { out.unmeasured.push(`${args.tickets} ${csv.error}`); return; }
  const absent = COLUMNS.filter((c) => !csv.header.includes(c));
  if (absent.length) { out.unmeasured.push(`${args.tickets} has no column ${absent.join(', ')}`); return; }
  if (!csv.rows.length) out.unmeasured.push(`${args.tickets} has no tickets`);
  const now = moment(args.now ?? localNow());
  if (!now) { out.unmeasured.push('--now must be "YYYY-MM-DD HH:MM"'); return; }
  let measured = 0;
  const KEYS = ['firstResponseHours', 'resolutionHours'];
  for (const [priority, target] of Object.entries(cal.value.targets)) {
    const names = Object.keys(isObject(target) ? target : {});
    if (!names.some((k) => KEYS.includes(k)) || !names.every((k) => KEYS.includes(k) && isNumber(target[k]) && target[k] > 0)) {
      out.unmeasured.push(`the target of "${priority}" must give ${KEYS.join(' or ')} as a number of hours, and nothing else (it has: ${names.join(', ') || 'nothing'})`);
    }
  }
  if (out.unmeasured.length) return;
  for (const r of csv.rows) {
    const target = cal.value.targets[r.priority];
    const opened = moment(r.opened);
    if (!opened) { out.unmeasured.push(`${r.id}: "opened" is not a date and time`); continue; }
    if (!isObject(target)) { out.unmeasured.push(`${r.id}: no target for priority "${r.priority}"`); continue; }
    for (const [column, key, label] of [['firstResponse', 'firstResponseHours', 'first response'], ['resolved', 'resolutionHours', 'resolution']]) {
      if (!isNumber(target[key])) continue;
      if (column === 'firstResponse' && r.firstResponse === '' && r.resolved !== '') { out.unmeasured.push(`${r.id}: resolved, and the first response is not recorded`); continue; }
      const end = r[column] === '' ? now : moment(r[column]);
      if (!end || end.key < opened.key) { out.unmeasured.push(`${r.id}: "${column}" is not a moment after "opened"`); continue; }
      const spent = worked(cal.value, opened, end);
      if (spent === null) { out.unmeasured.push(`${r.id}: ${opened.day} to ${end.day} is outside the calendar (${cal.value.from} to ${cal.value.to})`); continue; }
      measured += 1;
      if (spent > target[key] * 60) out.findings.push(`${r.id}: ${label} took ${+(spent / 60).toFixed(2)} business hours${r[column] === '' ? ' and is still open' : ''}, the target is ${target[key]}`);
    }
  }
  if (csv.rows.length && !measured && !out.unmeasured.length) out.unmeasured.push('no time of any ticket was measured');
  out.lines.push(`${csv.rows.length} ticket(s), ${measured} time(s) measured`);
});
