/**
 * The mark of the byte order, U+FEFF, that some editors write at the very start of a file. It says how the bytes are written and is
 * no part of the text. One rule for all: the app leaves it as it is in the file, takes it out of what is read, corrected or
 * compared, and says in words that it is there or that it came or went. Anywhere else the same character is a sign that nobody sees.
 */
const MARK = '\ufeff';

export const withoutMark = (text) => (text.startsWith(MARK) ? text.slice(MARK.length) : text);
/** The mark itself, or nothing: what goes before the text when it is put together again. */
export const markOf = (text) => (text.startsWith(MARK) ? MARK : '');

const said = (before, after) => (before && after ? 'there' : before ? 'removed' : after ? 'added' : null);
/** `added`, `removed`, `there` when both have it, or null. */
export const markBetween = (before, after) => said(markOf(before) !== '', markOf(after) !== '');

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
/**
 * `{ text, marks }` of a difference as git writes it: the text without the marks of its files, and what is to be said of them, each word
 * once. Only the first line of a file can have one, so it is looked for where a hunk begins with line 1.
 */
export function marksInDifference(difference) {
  const marks = new Set();
  let first = { '-': false, '+': false };
  let had = { '-': false, '+': false };
  const close = () => { const mark = said(had['-'], had['+']); if (mark) marks.add(mark); had = { '-': false, '+': false }; };
  const lines = difference.split('\n').map((line) => {
    const hunk = HUNK.exec(line);
    if (hunk) { close(); first = { '-': hunk[1] === '1', '+': hunk[2] === '1' }; return line; }
    const sides = { '-': ['-'], '+': ['+'], ' ': ['-', '+'] }[line[0]] ?? [];
    const isFirst = sides.length > 0 && sides.every((side) => first[side]);
    first = { ...first, ...Object.fromEntries(sides.map((side) => [side, false])) };
    if (!isFirst || line[1] !== MARK) return line;
    had = { ...had, ...Object.fromEntries(sides.map((side) => [side, true])) };
    return line[0] + line.slice(2);
  });
  close();
  return { text: lines.join('\n'), marks: [...marks] };
}
