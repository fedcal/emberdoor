/** A time as the person reads it: in their language and on the clock of this computer. */
const STYLES = Object.freeze({
  hour: { hour: '2-digit', minute: '2-digit' },
  day: { dateStyle: 'medium', timeStyle: 'short' },
  exact: { dateStyle: 'medium', timeStyle: 'medium' },
});

export const when = (iso, language, style = 'day') => new Intl.DateTimeFormat(language, STYLES[style]).format(new Date(iso));
