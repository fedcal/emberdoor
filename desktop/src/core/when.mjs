/** A time as the person reads it: in their language and on the clock of this computer. */
const STYLES = Object.freeze({
  hour: { hour: '2-digit', minute: '2-digit' },
  /** A day with no hour: it is the same day wherever the computer is. */
  date: { dateStyle: 'medium', timeZone: 'UTC' },
  day: { dateStyle: 'medium', timeStyle: 'short' },
  exact: { dateStyle: 'medium', timeStyle: 'medium' },
});

export const when = (iso, language, style = 'day') => new Intl.DateTimeFormat(language, STYLES[style]).format(new Date(iso));
/** A day as a file has it, `2026-01-31`; what is not one is shown as it is written. */
export const dayOf = (written, language) => (/^\d{4}-\d{2}-\d{2}$/.test(written) && !Number.isNaN(Date.parse(written)) ? when(written, language, 'date') : written);

/** `today`, `yesterday` or `day`, on the clock of this computer. */
export function dayWordOf(iso, now) {
  const day = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const at = day(new Date(iso));
  if (at === day(now)) return 'today';
  return at === day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)) ? 'yesterday' : 'day';
}
