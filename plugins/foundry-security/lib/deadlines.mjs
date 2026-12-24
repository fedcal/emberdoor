/**
 * When does a notification fall due? Every period comes from data/notification-deadlines.json, none is written here.
 * Pure: no file, no clock, no network. It computes and never decides whether a rule applies.
 *
 *   dataProblems(data)                          why the data cannot be used, as sentences
 *   periodEnd(start, period, tools)             { due } in milliseconds, or { unmeasured }
 *   judgeNotices({ incident, notices, data, regimes, now }, tools)   { lines, findings, notes, unmeasured }
 *
 * tools: { instant, calendar } from the kernel; calendar is null when no holiday file was given.
 * The earliest reading of a period is used: hours run from the very moment, a month ends at the same time of day.
 */

const HOUR = 3_600_000;
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');

export function dataProblems(data) {
  const out = [];
  const regimes = new Set((data?.regimes ?? []).map((r) => r.id));
  if (!regimes.size || !data.steps?.length) return ['it lists no rule or no step'];
  for (const r of data.regimes) {
    if (!r.source?.title || !/^https?:\/\//.test(r.source.url ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(r.source.checkedOn ?? '')) out.push(`${r.id} has no source with an address and the day it was read`);
  }
  const ids = new Set(data.steps.map((s) => s.id));
  for (const s of data.steps) {
    if (!regimes.has(s.regime)) out.push(`${s.id} belongs to no rule`);
    if (!s.quoted || !s.clause) out.push(`${s.id} does not quote the text it comes from`);
    if (!['aware', 'determined'].includes(s.clock) && !ids.has(s.clock?.replace(/^sent:/, ''))) out.push(`${s.id} counts from nothing known`);
    if (s.period !== null && !(Number.isInteger(s.period?.amount) && s.period.amount > 0 && ['hours', 'months', 'business-days'].includes(s.period.unit))) out.push(`${s.id} has a period nobody can compute`);
  }
  return out;
}

/** `start` is the text of a time with its zone: a business day is a day where the person wrote it. */
export function periodEnd(start, { amount, unit }, { instant, calendar }) {
  const from = instant(start);
  if (unit === 'hours') return { due: from + amount * HOUR };
  if (unit === 'months') {
    const d = new Date(from);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + amount + 1, 0)).getUTCDate();
    return { due: Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + amount, Math.min(d.getUTCDate(), lastDay), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()) };
  }
  if (!calendar) return { unmeasured: 'business days need the file of days the office is closed (set security.incidents.businessHolidays in .foundry/config.json, with a line "# covers: 2026-2027")' };
  const day = calendar.addBusinessDays(start.slice(0, 10), amount);
  if (!day.ok) return { unmeasured: `business days cannot be counted: ${day.detail ?? day.reason}` };
  return { due: instant(`${day.value}T23:59:59${/(Z|[+-]\d{2}:\d{2})$/.exec(start)[0]}`) };
}

const inWords = ({ amount, unit }) => `${amount} ${unit.replace('-', ' ').slice(0, amount === 1 ? -1 : undefined)}`;
function left(ms) {
  const h = Math.floor(Math.abs(ms) / HOUR);
  const text = h >= 48 ? `${Math.floor(h / 24)} days` : `${h} h ${Math.floor((Math.abs(ms) % HOUR) / 60_000)} min`;
  return ms >= 0 ? `${text} left` : `${text} ago`;
}

/** From which moment does this step count for this row? { start } or { waits } */
function startOf(step, row, notices) {
  if (!step.clock.startsWith('sent:')) return row?.startedAt ? { start: row.startedAt } : { missing: true };
  const before = step.clock.slice(5);
  const sent = notices.find((n) => n.step === before)?.sentAt;
  return sent ? { start: sent } : { waits: `starts when ${before} is sent` };
}

export function judgeNotices({ incident, notices, data, regimes, now }, tools) {
  const out = { lines: [], findings: [], notes: [], unmeasured: [] };
  const find = (row, rule, message) => out.findings.push({ id: row?.id ?? null, rule, message });
  const wanted = data.steps.filter((s) => regimes.includes(s.regime) || notices.some((n) => n.step === s.id));

  for (const step of wanted) {
    const row = notices.find((n) => n.step === step.id);
    const name = `${step.id} (${step.what}, to ${step.to})`;
    if (!row || row.judgement === 'not-judged') {
      const end = step.clock === 'aware' && step.period ? periodEnd(incident.awareAt, step.period, tools) : {};
      const when = end.due ? `. If it applies, ${inWords(step.period)} from ${incident.awareAt} end at ${iso(end.due)}, ${left(end.due - now)}` : step.period ? '' : '. If it applies: without undue delay, the text gives no number';
      find(row, 'not-judged-by-a-person', `${name}: nobody has judged whether it has to be done${when}`);
      continue;
    }
    if (row.judgement === 'does-not-apply') { out.lines.push(`${name}: does not apply, judged by ${row.judgedBy}: ${row.because}`); continue; }
    judgeOne(step, row, name);
  }
  for (const row of notices.filter((n) => n.step === 'other')) {
    if (row.judgement === 'not-judged') find(row, 'not-judged-by-a-person', `${row.id}: nobody has judged whether it has to be done`);
    else if (row.judgement === 'applies' && row.dueBy) compareWithDue(row, `${row.id} (${row.notes ?? 'other'})`, tools.instant(row.dueBy), 'as recorded');
  }
  return out;

  function judgeOne(step, row, name) {
    if (row.dueBy) { compareWithDue(row, name, tools.instant(row.dueBy), `from ${row.dueBySource?.title ?? 'no source'}`); return; }
    if (!step.period) {
      if (row.sentAt) out.lines.push(`${name}: sent ${row.sentAt} by ${row.sentBy}`);
      else if (incident.state === 'closed') find(row, 'never-sent', `${name}: it applies, the incident is closed and it was not sent`);
      else out.lines.push(`${name}: applies and is not sent. Without undue delay: the text gives no number`);
      return;
    }
    const from = startOf(step, row, notices);
    if (from.waits) { out.lines.push(`${name}: ${from.waits}, then ${inWords(step.period)}`); return; }
    if (from.missing) { find(row, 'clock-without-start', `${name}: it applies and startedAt is empty, so nobody knows when it is due`); return; }
    if (step.clock === 'aware' && tools.instant(row.startedAt) > tools.instant(incident.awareAt)) {
      out.notes.push(`${step.id} counts from ${row.startedAt}, later than the ${incident.awareAt} at which somebody knew of the incident. The reason must explain it.`);
    }
    const end = periodEnd(from.start, step.period, tools);
    if (end.unmeasured) { out.unmeasured.push(`${step.id}: ${end.unmeasured}`); return; }
    compareWithDue(row, name, end.due, `${inWords(step.period)} from ${from.start}, ${step.clause}`);
  }

  function compareWithDue(row, name, due, why) {
    const text = `${name}: due ${iso(due)} (${why})`;
    if (!row.sentAt) {
      if (now > due) find(row, 'deadline-missed', `${text}, ${left(due - now)}, and nothing shows it was sent`);
      else out.lines.push(`${text}, ${left(due - now)}`);
    } else if (tools.instant(row.sentAt) <= due) out.lines.push(`${text}, sent ${row.sentAt} by ${row.sentBy}`);
    else if (row.delayReason) out.lines.push(`${text}, SENT LATE at ${row.sentAt}, with the reason: ${row.delayReason}`);
    else find(row, 'sent-late', `${text}, sent late at ${row.sentAt} with no reason recorded`);
  }
}
