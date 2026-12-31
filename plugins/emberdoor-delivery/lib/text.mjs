/**
 * Text that came from outside: a file, a branch name, a platform's answer. Node standard library only.
 *
 * It is data, never a command, and it must not be able to move a terminal's cursor, reverse the
 * direction of a line or hide characters. Every string that is printed goes through `clean`.
 */

// C0, DEL and C1 controls, zero-width characters, bidirectional marks and overrides, line and
// paragraph separators, the byte order mark and the invisible tag block.
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]|\udb40[\udc00-\udc7f]/g;

/** `value` as one printable line, at most `max` characters. */
export function clean(value, max = 200) {
  const s = String(value ?? '').replace(UNSAFE, '?');
  return s.length > max ? `${s.slice(0, max - 3)}...` : s;
}

export const SHOWN_MAX = 2000;
/** What a person reads before a yes: all of it, or null when it is too long. A yes to a text that was cut is no yes to its end. */
export function whole(value) {
  const s = clean(value, Infinity);
  return s.length > SHOWN_MAX ? null : s;
}

/** A deep copy of `value` with every string (keys included) cleaned: what --json prints. */
export function cleanDeep(value, max = 2000) {
  if (typeof value === 'string') return clean(value, max);
  if (Array.isArray(value)) return value.map((v) => cleanDeep(v, max));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [clean(k, max), cleanDeep(v, max)]));
  }
  return value;
}

/** A moment as UTC text to the second, the one form of time the record knows. */
export const utcSeconds = (ms = Date.now()) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
