import { ok, cnm, guard } from './result.mjs';
import { readLines } from './text.mjs';

/**
 * Business-day arithmetic over a user-supplied holiday file; the standard library
 * has no holiday data. Dates are ISO `YYYY-MM-DD` strings handled in UTC, so DST and
 * the host time zone cannot shift a day.
 *
 * Holiday file: one `YYYY-MM-DD [label]` per line, `#` comments. An optional line
 * `# covers: 2026-2027` declares the years the file is complete for; a query that
 * touches an uncovered year is could-not-measure instead of silently treating every
 * day of that year as a business day.
 */

const DAY_MS = 86_400_000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toDay(iso) {
  const m = typeof iso === 'string' ? ISO.exec(iso) : null;
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(ms);
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
  return ms;
}

export function fromDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function parseHolidays(input) {
  return guard(() => {
    const lines = readLines(input);
    if (!lines.ok) return lines;
    const holidays = new Map();
    let covers = null;
    for (let i = 0; i < lines.value.length; i += 1) {
      const raw = lines.value[i].trim();
      const cover = /^#\s*covers:\s*(\d{4})(?:\s*-\s*(\d{4}))?\s*$/i.exec(raw);
      if (cover) {
        const from = Number(cover[1]);
        const to = Number(cover[2] ?? cover[1]);
        if (to < from) return cnm('bad-covers', 'covers range is reversed', i + 1);
        covers = { from, to };
        continue;
      }
      if (raw === '' || raw[0] === '#') continue;
      const m = /^(\S+)(?:\s+(.*))?$/.exec(raw);
      if (toDay(m[1]) === null) return cnm('bad-date', `not a calendar date: ${JSON.stringify(m[1])}`, i + 1);
      holidays.set(m[1], m[2] ?? '');
    }
    return ok({ holidays, covers });
  });
}

/** weekend: JS getUTCDay numbers; default Saturday and Sunday. */
export function createCalendar({ holidays, covers = null }, { weekend = [0, 6] } = {}) {
  const weekendSet = new Set(weekend);

  const covered = (ms) => {
    if (covers === null) return true;
    const y = new Date(ms).getUTCFullYear();
    return y >= covers.from && y <= covers.to;
  };
  const isBusiness = (ms) => !weekendSet.has(new Date(ms).getUTCDay()) && !holidays.has(fromDay(ms));

  const notCovered = (ms) => cnm('uncovered-year', `holiday file does not cover ${new Date(ms).getUTCFullYear()}`);

  return {
    isBusinessDay(iso) {
      return guard(() => {
        const ms = toDay(iso);
        if (ms === null) return cnm('bad-date', `not a calendar date: ${JSON.stringify(iso)}`);
        if (!covered(ms)) return notCovered(ms);
        return ok(isBusiness(ms));
      });
    },
    /** Step `n` business days (negative = backwards) from `iso`; n = 0 returns `iso`. */
    addBusinessDays(iso, n) {
      return guard(() => {
        let ms = toDay(iso);
        if (ms === null) return cnm('bad-date', `not a calendar date: ${JSON.stringify(iso)}`);
        if (!Number.isInteger(n) || Math.abs(n) > 100_000) return cnm('bad-count', 'n must be an integer within 100000');
        if (!covered(ms)) return notCovered(ms);
        const step = n < 0 ? -1 : 1;
        for (let left = Math.abs(n); left > 0;) {
          ms += step * DAY_MS;
          if (!covered(ms)) return notCovered(ms);
          if (isBusiness(ms)) left -= 1;
        }
        return ok(fromDay(ms));
      });
    },
    /** Business days in (from, to]: the day count an SLA clock started at `from` has used by `to`. */
    businessDaysBetween(fromIso, toIso) {
      return guard(() => {
        const a = toDay(fromIso);
        const b = toDay(toIso);
        if (a === null || b === null) return cnm('bad-date', 'both arguments must be YYYY-MM-DD dates');
        if (b < a) return cnm('bad-range', 'to is before from');
        if (!covered(a)) return notCovered(a);
        if (!covered(b)) return notCovered(b);
        let count = 0;
        for (let ms = a + DAY_MS; ms <= b; ms += DAY_MS) if (isBusiness(ms)) count += 1;
        return ok(count);
      });
    },
  };
}
