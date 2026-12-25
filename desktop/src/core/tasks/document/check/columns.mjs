/**
 * Which items of lists are open at a place of the source, worked out from the columns of its line alone. An item is
 * `{ quotes, content }`: how many quotes hold it, and the column where its words begin, counted after their signs.
 */
const widthAt = (sign, column) => (sign === '\t' ? 4 - (column % 4) : 1);

/** Where the line of a place begins. The mark of the byte order is before the first column. */
function lineOf(source, place) {
  let start = place;
  while (start > 0 && source[start - 1] !== '\n' && source[start - 1] !== '\r') start -= 1;
  return start === 0 && source[0] === '\ufeff' && place > 0 ? 1 : start;
}

/** The first `most` signs of quotes on the line of a place: those that no piece says, when a comment goes over them. */
export function signsOn(source, place, most) {
  const signs = [];
  for (let at = lineOf(source, place); at < place && signs.length < most && /[ \t>]/.test(source[at]); at += 1) if (source[at] === '>') signs.push(at);
  return signs;
}

/**
 * The columns before a place in its line, with tabs up to the next fourth column: before the first sign of a quote,
 * between two signs, and after the last. One space after a sign is part of it. `isSign` tells a sign of a quote from
 * the end of a comment.
 */
export function columnsOf(source, place, isSign = (at) => source[at] === '>') {
  const start = lineOf(source, place);
  let column = 0;
  const parts = [0];
  for (let at = start; at < place; at += 1) {
    const width = widthAt(source[at], column);
    column += width;
    if (isSign(at)) parts.push(0);
    else parts[parts.length - 1] += at > start && isSign(at - 1) && /[ \t]/.test(source[at]) ? width - 1 : width;
  }
  return parts;
}

/**
 * The items that are still open for what begins here, the first on its line: those that it is indented for. Those
 * inside more quotes than there are signs so far stay only `within` a line that may have more of them.
 */
export function itemsAt({ source, signs, items }, place, within = false) {
  if (items.length === 0) return items;
  const parts = columnsOf(source, place, (at) => signs.includes(at));
  const closed = items.findIndex(({ quotes, content }) => (quotes < parts.length ? parts[quotes] < content : !within));
  return closed === -1 ? items : items.slice(0, closed);
}

/** The item whose sign is this piece. Its words begin after one to four spaces; with none, or with more, after one. */
export function itemFrom({ source, signs, quotes }, { from, to }) {
  const isSign = (at) => signs.includes(at);
  let words = to;
  while (source[words] === ' ' || source[words] === '\t') words += 1;
  const [start, after] = [columnsOf(source, to, isSign).at(-1), columnsOf(source, words, isSign).at(-1)];
  const empty = words === source.length || source[words] === '\n' || source[words] === '\r';
  const spaces = after - start;
  return { quotes, content: start + (empty || spaces === 0 || spaces > 4 ? 1 : spaces), empty, from };
}
