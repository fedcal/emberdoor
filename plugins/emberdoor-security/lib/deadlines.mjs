/**
 * When does a notification fall due? Every period comes from data/notification-deadlines.json, none is written here.
 * Pure: no file, no clock, no network. It computes and never decides whether a rule applies.
 *
 *   dataProblems(data)                    why the data cannot be used, as sentences
 *   periodEnd(ms, period, rule)           { due } in milliseconds, or { unmeasured }
 *   judgeNotices({ incident, notices, data, regimes, now }, tools)   { lines, findings, notes, unmeasured }
 *
 * A period is counted from a MOMENT in the zone of the RULE, never from the text of a date: one moment written in two
 * ways gives one deadline. `rule` is { timeZone, dayEndsAt, calendar }. When a rule names no zone, a month is counted
 * from the earliest day the moment falls on anywhere, so the answer can be early and never late.
 * tools: { instant, calendar } from the kernel; calendar is null when no holiday file was given.
 */

import { isDay } from './plain-values.mjs';
import { addMonths, DAY, isZone, localTime, momentOf } from './zones.mjs';

const HOUR = 3_600_000;
/** The first, the middle and the last place a day begins: every date a moment can have is one of these three. */
const EVERYWHERE = ['Etc/GMT+12', 'UTC', 'Etc/GMT-14'];
const UNITS = ['hours', 'days', 'months', 'business-days'];
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const countable = (p) => Number.isInteger(p?.amount) && p.amount > 0 && UNITS.includes(p.unit);
const sourced = (s) => Boolean(s?.title) && /^https?:\/\//.test(s.url ?? '') && isDay(s.checkedOn);

export function dataProblems(data) {
  const out = [];
  if (!data?.regimes?.length || !data.steps?.length) return ['it lists no rule or no step'];
  if (!(data.plausibleDays > 0)) out.push('it does not say how far from its start a notice can be');
  const regimes = new Map(data.regimes.map((r) => [r.id, r]));
  for (const r of data.regimes) if (!sourced(r.source)) out.push(`${r.id} has no source with an address and the day it was read`);
  const ids = new Set(data.steps.map((s) => s.id));
  for (const s of data.steps) {
    const rule = regimes.get(s.regime);
    if (!rule) out.push(`${s.id} belongs to no rule`);
    if (!s.quoted || !s.clause) out.push(`${s.id} does not quote the text it comes from`);
    if (!['aware', 'determined'].includes(s.clock) && !ids.has(s.clock?.replace(/^sent:/, ''))) out.push(`${s.id} counts from nothing known`);
    if (s.period !== null && !countable(s.period)) out.push(`${s.id} has a period nobody can compute`);
    if (s.afterHandling && !countable(s.afterHandling.period)) out.push(`${s.id} has a second period nobody can compute`);
    if (s.period?.unit === 'business-days' && !(isZone(rule?.timeZone) && /^([01]\d|2[0-3]):[0-5]\d$/.test(rule.dayEndsAt ?? '') && sourced(rule.zoneSource))) {
      out.push(`${s.id} counts business days and its rule has no zone, no hour at which a day ends, or no source for them`);
    }
  }
  return out;
}

export function periodEnd(from, { amount, unit }, { timeZone, dayEndsAt, calendar } = {}) {
  if (unit === 'hours') return { due: from + amount * HOUR };
  // Whole days of 24 hours from the moment: never later than a count that ends with the last day.
  if (unit === 'days') return { due: from + amount * DAY };
  if (unit === 'months') {
    const ends = (timeZone ? [timeZone] : EVERYWHERE).map((zone) => {
      const { date, time } = localTime(from, zone);
      return momentOf({ date: addMonths(date, amount), time }, zone);
    });
    return { due: Math.min(...ends) };
  }
  if (!calendar) return { unmeasured: 'business days need the file of days the office is closed (set security.incidents.businessHolidays in .emberdoor/config.json, with a line "# covers: 2026-2027")' };
  const day = calendar.addBusinessDays(localTime(from, timeZone).date, amount);
  if (!day.ok) return { unmeasured: `business days cannot be counted: ${day.detail ?? day.reason}` };
  return { due: momentOf({ date: day.value, time: `${dayEndsAt}:00` }, timeZone) };
}

const inWords = ({ amount, unit }) => `${amount} ${unit.replace('-', ' ').slice(0, amount === 1 ? -1 : undefined)}`;
function left(ms) {
  const h = Math.floor(Math.abs(ms) / HOUR);
  const text = h >= 48 ? `${Math.floor(h / 24)} days` : `${h} h ${Math.floor((Math.abs(ms) % HOUR) / 60_000)} min`;
  return ms >= 0 ? `${text} left` : `${text} ago`;
}

/** A moment as people read it there, and in UTC: on the clock of the rule, or with the offset the person wrote. */
function shown(ms, { timeZone, written = 'Z' }) {
  if (timeZone) {
    const { date, time } = localTime(ms, timeZone);
    return `${date} ${time.slice(0, 5)} ${timeZone} (${iso(ms)})`;
  }
  const offset = /([+-])(\d{2}):(\d{2})$/.exec(written);
  if (!offset) return iso(ms);
  const shift = Number(`${offset[1]}1`) * (Number(offset[2]) * 60 + Number(offset[3])) * 60_000;
  return `${iso(ms + shift).replace(/(\.\d+)?Z$/, offset[0])} (${iso(ms)})`;
}

export function judgeNotices({ incident, notices, data, regimes, now }, { instant, calendar }) {
  const out = { lines: [], findings: [], notes: [], unmeasured: [] };
  const find = (row, rule, message) => out.findings.push({ id: row?.id ?? null, rule, message });
  const detected = instant(incident.detectedAt);
  const aware = incident.awareAt ?? incident.detectedAt;
  const closed = incident.state === 'closed' ? instant(incident.closedAt) : null;
  const farFrom = (ms, start, from = start) => ms < start || ms > from + data.plausibleDays * DAY;
  /** Nothing starts before the first sign. That sign can be found long afterwards, so the limit runs from awareness. */
  const outside = (ms) => farFrom(ms, detected, instant(aware));
  const regimeOf = (step) => data.regimes.find((r) => r.id === step.regime);

  for (const step of data.steps.filter((s) => regimes.includes(s.regime) || notices.some((n) => n.step === s.id))) judgeStep(step);
  for (const row of notices.filter((n) => n.step === 'other')) judgeOther(row);
  return out;

  /** The first sending of a step that can be right. */
  function sentOf(id) {
    const times = notices.filter((n) => n.step === id && n.sentAt && !farFrom(instant(n.sentAt), instant(aware))).map((n) => n.sentAt);
    return times.sort((a, b) => instant(a) - instant(b))[0];
  }

  /** The moment a step counts from: { text }, { waits }, { missing } or { wrong }. */
  function startOf(step, row) {
    if (step.clock.startsWith('sent:')) {
      const before = step.clock.slice(5);
      const text = sentOf(before);
      return text ? { text } : { waits: `starts when ${before} is sent, then ${inWords(step.period)}` };
    }
    if (!row?.startedAt) return !row && step.clock === 'aware' ? { text: aware } : { missing: true };
    return outside(instant(row.startedAt)) ? { wrong: `startedAt ${row.startedAt} cannot be right: the first sign was seen at ${incident.detectedAt}, and somebody knew at ${aware}` } : { text: row.startedAt };
  }

  /**
   * What the rule asks, before looking at whether it was done: { due, start, why }, { waits }, { missing }, { wrong },
   * { unmeasured }, { noNumber } or { notNeeded }. Two duties share the first month of an incident that goes on: the
   * progress report ends it, and the final report then counts from the end of the handling.
   */
  function plan(step, row) {
    if (!step.period) return { noNumber: true, start: row?.startedAt ?? aware };
    const start = startOf(step, row);
    if (!start.text) return start;
    const rule = { ...regimeOf(step), calendar };
    const first = periodEnd(instant(start.text), step.period, rule);
    if (first.unmeasured) return first;
    const stillGoing = closed === null ? now > first.due : closed > first.due;
    const until = shown(first.due, { ...rule, written: start.text });
    if (step.onlyWhileHandling && !stillGoing) return { notNeeded: closed === null ? `needed only if the incident is still being handled on ${until}` : `not needed: the handling ended on ${incident.closedAt}, before ${until}` };
    if (step.afterHandling && stillGoing) {
      const again = step.afterHandling;
      if (closed === null) return { waits: `the incident is still being handled, so it is due ${inWords(again.period)} after the handling ends (${again.clause})` };
      return { ...periodEnd(closed, again.period, rule), start: incident.closedAt, period: again.period, clause: again.clause, rule };
    }
    const open = step.afterHandling && closed === null ? `, if the incident is over by then; otherwise a progress report by then and this one ${inWords(step.afterHandling.period)} after the handling ends` : '';
    return { due: first.due, start: start.text, period: step.period, clause: step.clause, rule, open };
  }

  function judgeStep(step) {
    const name = `${step.id} (${step.what}, to ${step.to})`;
    const rows = notices.filter((n) => n.step === step.id);
    const judged = rows.filter((r) => r.judgement !== 'not-judged' && (r.judgement === 'applies' || (r.judgedBy && r.because)));
    const applying = judged.filter((r) => r.judgement === 'applies');
    if (!judged.length) { nobodyJudged(step, rows[0], name); return; }
    if (applying.length) for (const row of applying) judgeRow(step, row, name);
    else for (const row of judged) out.lines.push(`${name}: does not apply, judged by ${row.judgedBy}: ${row.because}`);
  }

  function nobodyJudged(step, row, name) {
    const p = plan(step, null);
    if (p.notNeeded || (step.onlyWhileHandling && !p.due)) { out.lines.push(`${name}: ${p.notNeeded ?? p.waits}`); return; }
    const sign = incident.awareAt || step.clock !== 'aware' ? ['', ''] : [', the first sign,', ' at the earliest'];
    let when = step.period ? `${inWords(step.period)} from the moment the text names` : 'without undue delay, the text gives no number';
    if (p.due) when = `${inWords(p.period)} from ${p.start}${sign[0]} end${sign[1]} at ${shown(p.due, { ...p.rule, written: p.start })}, ${left(p.due - now)}`;
    else if (p.waits) when = p.waits;
    find(row, 'not-judged-by-a-person', `${name}: nobody has judged whether it has to be done. If it applies, ${when}`);
  }

  function judgeRow(step, row, name) {
    const p = plan(step, row);
    if (p.unmeasured || p.wrong) out.unmeasured.push(`${row.id}, ${step.id}: ${p.unmeasured ?? p.wrong}`);
    if (step.clock === 'aware' && step.period && row.startedAt && instant(row.startedAt) > instant(aware) && !p.wrong) {
      out.notes.push(`${step.id} counts from ${row.startedAt}, later than the ${aware} at which somebody knew of the incident. The reason must explain it.`);
    }
    if (row.dueBy) { judgeOtherMoment(row, name, p); return; }
    if (p.due) { compare(row, name, { due: p.due, start: p.start, zone: p.rule.timeZone, why: `${inWords(p.period)} from ${p.start}, ${p.clause}`, open: p.open }); return; }
    if (p.missing) { find(row, 'clock-without-start', `${name}: recorded as applying and startedAt is empty, so nobody knows when it is due`); return; }
    if (p.noNumber) { judgeWithoutNumber(row, name, p.start); return; }
    if (p.waits || p.notNeeded) out.lines.push(`${name}: ${p.waits ?? p.notNeeded}`);
    if (p.waits && row.sentAt) out.unmeasured.push(`${row.id}, ${step.id}: recorded as sent ${row.sentAt}, before the moment it counts from. ${p.waits}`);
  }

  /** A date in dueBy: an earlier one counts, a later one never replaces the text without anybody noticing. */
  function judgeOtherMoment(row, name, p) {
    const due = instant(row.dueBy);
    const from = `from ${row.dueBySource?.title ?? 'no source'}`;
    if (outside(due)) { out.unmeasured.push(`${row.id}: dueBy ${row.dueBy} cannot be right: the first sign was seen at ${incident.detectedAt}, and somebody knew at ${aware}. The limit is ${data.plausibleDays} days`); return; }
    if (p.due && due > p.due) {
      find(row, 'later-than-the-text', `${name}: dueBy ${row.dueBy} (${from}) is later than the ${iso(p.due)} counted from the text (${p.clause}). The earlier one is used: a person with legal knowledge says whether the later one holds`);
      compare(row, name, { due: p.due, start: p.start, zone: p.rule.timeZone, why: `${inWords(p.period)} from ${p.start}, ${p.clause}` });
      return;
    }
    compare(row, name, { due, start: p.start ?? aware, written: row.dueBy, why: `${from}${p.due ? `; from the text it would be ${iso(p.due)}` : ''}` });
  }

  function judgeWithoutNumber(row, name, start) {
    if (row.sentAt && possible(row, name, start)) out.lines.push(`${name}: sent ${row.sentAt} by ${row.sentBy}`);
    else if (incident.state === 'closed') find(row, 'never-sent', `${name}: recorded as applying, the incident is closed and nothing shows it was sent`);
    else out.lines.push(`${name}: recorded as applying and not sent. Without undue delay: the text gives no number`);
  }

  function judgeOther(row) {
    const name = `${row.id} (${row.notes ?? 'other'})`;
    if (row.judgement === 'not-judged') find(row, 'not-judged-by-a-person', `${name}: nobody has judged whether it has to be done`);
    else if (row.judgement === 'applies' && row.dueBy) judgeOtherMoment(row, name, {});
  }

  /** A notice dated before its start, or years after it, is a slip of the pen and proves nothing. */
  function possible(row, name, start) {
    if (!farFrom(instant(row.sentAt), instant(start))) return true;
    out.unmeasured.push(`${name}: recorded as sent ${row.sentAt}, and it counts from ${start}: one of the two dates is wrong`);
    return false;
  }

  function compare(row, name, { due, start, zone, written = start, why, open = '' }) {
    const text = `${name}: due ${shown(due, { timeZone: zone, written })} (${why})`;
    if (!row.sentAt || !possible(row, name, start)) {
      if (now > due) find(row, 'deadline-missed', `${text}, ${left(due - now)}, and nothing shows it was sent in time`);
      else out.lines.push(`${text}, ${left(due - now)}${open}`);
    } else if (instant(row.sentAt) <= due) out.lines.push(`${text}, sent ${row.sentAt} by ${row.sentBy}`);
    else if (row.delayReason) out.lines.push(`${text}, SENT LATE at ${row.sentAt}, with the reason: ${row.delayReason}`);
    else find(row, 'sent-late', `${text}, sent late at ${row.sentAt} with no reason recorded`);
  }
}
