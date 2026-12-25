/**
 * Lines that know their place. A line is `{ text, at, column, pad }`: its characters exactly as the source has them,
 * the place of the first one in the source, its column on the page, and the columns that are left of a tab of which
 * a list or a quote took only a part. Nothing is ever put into a text: a tab stays a tab until it is drawn.
 */
const BREAK = /\r\n?|\n/g;

/** Where the text begins in the source: after the mark of the byte order, which is no part of it. */
export const startOf = (source) => (source[0] === '\ufeff' ? 1 : 0);

export function linesOf(source) {
  const lines = [];
  let from = startOf(source);
  for (const { 0: end, index } of source.matchAll(BREAK)) {
    lines.push({ text: source.slice(from, index), at: from, column: 0, pad: 0 });
    from = index + end.length;
  }
  return [...lines, { text: source.slice(from), at: from, column: 0, pad: 0 }];
}

export const blank = ({ text }) => /^[ \t]*$/.test(text);
/** The place in the source just after the line. */
export const endOf = ({ text, at }) => at + text.length;

const widthAt = (sign, column) => (sign === '\t' ? 4 - (column % 4) : 1);

/** The line without its first `most` columns of white space, or as many as it has. */
export function cut(line, most = Infinity) {
  let { column, pad } = line;
  const taken = Math.min(pad, most);
  let rest = most - taken;
  pad -= taken;
  let at = 0;
  for (; rest > 0 && (line.text[at] === ' ' || line.text[at] === '\t'); at += 1) {
    const width = widthAt(line.text[at], column);
    column += width;
    pad = Math.max(0, width - rest);
    rest -= Math.min(width, rest);
  }
  return { text: line.text.slice(at), at: line.at + at, column, pad };
}

/** How many columns of white space the line begins with. */
export function leading(line) {
  const { column } = cut(line);
  return line.pad + column - line.column;
}

/** The line from its character number `count` on, which are no white space. */
export const after = (line, count) => ({ text: line.text.slice(count), at: line.at + count, column: line.column + count, pad: 0 });

/** The same for any characters: a tab among them goes up to the next fourth column. */
export function past(line, count) {
  let { column } = line;
  for (let at = 0; at < count; at += 1) column += widthAt(line.text[at], column);
  return { ...after(line, count), column };
}

/** The line without the spaces at its end. */
export function trimmed(line) {
  let end = line.text.length;
  while (line.text[end - 1] === ' ' || line.text[end - 1] === '\t') end -= 1;
  return { ...line, text: line.text.slice(0, end) };
}

/** The words of a line that may begin a block, or nothing when it begins too far to the right. */
export const body = (line) => (leading(line) < 4 ? cut(line) : null);

/** The first sign is looked at before the whole line is: most lines are not rules. */
export function isRule(line) {
  const text = body(line)?.text ?? '';
  return ['-', '*', '_'].includes(text[0]) && /^([-*_])\1{2,}$/.test(text.replace(/[ \t]+/g, ''));
}

/** What ends a paragraph without an empty line between. */
export function startsBlock(line) {
  const text = body(line)?.text;
  return text !== undefined && (isRule(line) || /^(?:#{1,6}(?:[ \t]|$)|>|```|~~~|<!--|(?:[-+*]|1[.)])[ \t]+\S)/.test(text));
}
