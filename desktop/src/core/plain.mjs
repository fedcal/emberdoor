/**
 * Text that the app did not write: names, titles and versions from a project or a platform. It is shown as the
 * team wrote it, and it must not pretend to be a line of the app. Characters that are not seen, start a line or turn
 * the text around are shown as a mark, a run of spaces is one space, and long text is cut.
 */
const LONGEST = 200;

export function plain(text) {
  const seen = [...String(text).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '\uFFFD').replace(/\p{Zs}+/gu, ' ')];
  return seen.length > LONGEST ? `${seen.slice(0, LONGEST).join('')}…` : seen.join('');
}

/** The same for every text in a value, whatever its shape. */
export function plainAll(value) {
  if (typeof value === 'string') return plain(value);
  if (Array.isArray(value)) return value.map(plainAll);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, part]) => [key, plainAll(part)]));
}
