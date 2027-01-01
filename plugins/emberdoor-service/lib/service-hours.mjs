/**
 * How many minutes of a stretch of time fall inside the hours in which somebody answers?
 *
 *   readHours(value, clock)     { hours } or { problem }; `value` is service.hours: "always", or
 *                               { "timeZone": "Europe/Rome", "days": ["mon", ...], "from": "09:00", "to": "18:00", "closedOn": ["2026-12-25"] }
 *   minutesWithin(hours, a, b)  whole minutes between two moments, only those inside the hours
 *
 * `clock` is lib/zones.mjs. The hours are those of the place, so a day on which the clock changes is an hour longer or shorter.
 * Public holidays are not known here: they count unless they are in closedOn.
 */
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86_400_000;
const MIN = 60_000;
/** Longer than this between opening and end is a mistake in a date, not a figure. */
const MAX_DAYS = 3660;
const nextDay = (date, n = 1) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export function readHours(value, clock) {
  if (value === 'always') return { hours: 'always' };
  const v = value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const wrong = [
    [!clock.isZone(v.timeZone), 'timeZone is a place such as Europe/Rome'], [!Array.isArray(v.days) || !v.days.length || v.days.some((d) => !DAYS.includes(d)), 'days is a list of mon, tue, wed, thu, fri, sat, sun'],
    [!TIME.test(v.from ?? ''), 'from is a time such as 09:00'], [!(TIME.test(v.to ?? '') || v.to === '24:00') || !(v.from < v.to), 'to is a later time of the same day, 24:00 at most'],
    [v.closedOn !== undefined && !(Array.isArray(v.closedOn) && v.closedOn.every((d) => DATE.test(d))), 'closedOn is a list of days such as 2026-12-25'],
  ].filter(([is]) => is).map(([, why]) => why);
  return wrong.length ? { problem: `In which hours does somebody answer? (set service.hours in .emberdoor/config.json to "always", or to an object: ${wrong.join('; ')})` } : { hours: { ...v, clock } };
}

export function minutesWithin(hours, from, to) {
  if (hours === 'always') return Math.round((to - from) / MIN);
  if (to - from > MAX_DAYS * DAY) return null;
  const { clock, timeZone, days, closedOn = [] } = hours;
  const at = (date, time) => (time === '24:00' ? clock.momentOf({ date: nextDay(date), time: '00:00:00' }, timeZone) : clock.momentOf({ date, time: `${time}:00` }, timeZone));
  let total = 0;
  const last = clock.localTime(to, timeZone).date;
  for (let date = clock.localTime(from, timeZone).date; date <= last; date = nextDay(date)) {
    if (!days.includes(DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]) || closedOn.includes(date)) continue;
    total += Math.max(0, Math.min(to, at(date, hours.to)) - Math.max(from, at(date, hours.from)));
  }
  return Math.round(total / MIN);
}
