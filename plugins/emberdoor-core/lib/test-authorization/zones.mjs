/**
 * Moments and the clock of a place. Pure: the zone data are those of the runtime.
 *
 *   isZone(name)                     Area/City, or UTC: "BST" is read as Dhaka, "EST" has no summer time
 *   localTime(ms, zone)              { date: 'YYYY-MM-DD', time: 'HH:MM:SS' } on the clock of that place
 *   momentOf({ date, time }, zone)   the moment that clock shows it. An hour that comes twice gives the first one,
 *                                    an hour that is skipped gives the moment before the jump: never a later reading
 *   addMonths(date, n)               the same day n months later, or the last day of that month
 */

export const DAY = 86_400_000;
const ZONE = /^(UTC|(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)(\/[A-Za-z_-]+){1,2})$/;

function reader(zone) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
}

export function isZone(name) {
  if (typeof name !== 'string' || !ZONE.test(name)) return false;
  try { reader(name); return true; } catch { return false; }
}

export function localTime(ms, zone) {
  const p = Object.fromEntries(reader(zone).formatToParts(ms).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}:${p.second}` };
}

const asUtc = ({ date, time }) => Date.parse(`${date}T${time}Z`);

export function momentOf(local, zone) {
  const wanted = asUtc(local);
  // The two offsets around a change of clock give every moment that could show this time.
  const tries = [wanted - DAY, wanted + DAY].map((near) => wanted - (asUtc(localTime(near, zone)) - near));
  const shown = tries.filter((ms) => asUtc(localTime(ms, zone)) === wanted);
  return Math.min(...(shown.length ? shown : tries));
}

export function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
