/**
 * Text that the app did not write: names, titles and versions from a project or a platform. It is shown as the
 * team wrote it, and it must not pretend to be a line of the app. Characters that are not seen, start a line or turn
 * the text around are shown as a mark, a run of spaces is one space, and long text is cut.
 */
const LONGEST = 200;
/**
 * Control and format characters, those that Unicode lets a program leave out when it draws, and U+2800, which is a sign with
 * nothing in it. U+FE0F stays only after an emoji, where it asks for the coloured form; anywhere else it is not seen.
 */
const HIDDEN = /(?<!\p{Extended_Pictographic})\uFE0F|(?!\uFE0F)[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u;
const EACH_HIDDEN = new RegExp(HIDDEN, 'gu');

/** For our own files, and for what is typed: a text that shows one thing and holds another is not accepted at all. */
export const hidesSomething = (text) => HIDDEN.test(text);

/** One line, at its full length: for a path, or what a program printed. */
export const visible = (text) => String(text).replaceAll('\t', ' ').replace(EACH_HIDDEN, '\uFFFD');

export function plain(text) {
  const seen = [...String(text).replace(EACH_HIDDEN, '\uFFFD').replace(/\p{Zs}+/gu, ' ')];
  return seen.length > LONGEST ? `${seen.slice(0, LONGEST).join('')}…` : seen.join('');
}

/** The same for every text in a value, whatever its shape. */
export function plainAll(value) {
  if (typeof value === 'string') return plain(value);
  if (Array.isArray(value)) return value.map(plainAll);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, part]) => [key, plainAll(part)]));
}
