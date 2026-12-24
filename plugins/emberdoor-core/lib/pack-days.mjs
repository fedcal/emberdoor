/**
 * The day a duty of a pack starts, for a person who reads `emberdoor packs show`. No pack format has a
 * field for it: the day is in `requirement`, in English, as "from <day>". `in-scope` says only that the
 * profile matches, so a control with a later start gets a note. What starts on which day, and for whom, is
 * still for the reader of `requirement`: this never changes the applicability.
 */
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const START = new RegExp(`\\b(?:from|starts?\\s+on)\\s+(\\d{1,2})\\s+(${MONTHS.join('|')})\\s+(\\d{4})\\b`, 'gi');

/** A sentence that opens with "Applies from <day>" speaks of the whole control. One with a subject of its own does not. */
const WHOLE = new RegExp(`(?:^|[.;]\\s+)Applies\\s+from\\s+(\\d{1,2})\\s+(${MONTHS.map((m) => m[0].toUpperCase() + m.slice(1)).join('|')})\\s+(\\d{4})\\b`);

function isoDay([, day, month, year]) {
  const iso = `${year}-${String(MONTHS.indexOf(month.toLowerCase()) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
  const time = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(iso) ? iso : null;
}

/** "scope only; from 2027-12-02", or null when nothing in the text starts after `today` (YYYY-MM-DD). */
export function startNote(requirement, today) {
  const later = [...new Set([...String(requirement ?? '').matchAll(START)].map(isoDay))].filter((d) => d && d > today).sort();
  if (!later.length) return null;
  const whole = WHOLE.exec(requirement);
  if (!whole || isoDay(whole) !== later[0]) return `scope only; part of it from ${later.join(', ')}`;
  return `scope only; from ${[later[0], ...(later.length > 1 ? [`and part of it from ${later.slice(1).join(', ')}`] : [])].join(', ')}`;
}
