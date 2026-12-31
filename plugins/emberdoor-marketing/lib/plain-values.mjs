/** What a check asks of a value it read from a file: is it there, and is it of the kind it should be. No dependencies. */

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** A text with something in it: a space is not an answer. */
export const isText = (v) => typeof v === 'string' && v.trim() !== '';
export const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
/** A day the calendar has, as YYYY-MM-DD: Date.parse alone takes 30 February for 2 March. */
export const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
/** Today in UTC, as YYYY-MM-DD. */
export const today = () => new Date().toISOString().slice(0, 10);
