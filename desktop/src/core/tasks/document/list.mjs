/** One list: its items, and the blocks inside each, which `read` gives. `list` writes down a number that is not drawn. */
import { after, blank, body, cut, isRule, leading, startsBlock } from './lines.mjs';
import { viewOf } from './view.mjs';

const MARKER = /^([-+*]|[0-9]{1,9}[.)])(?=[ \t]|$)/;

/** `content` is the column, counted from the line, where the words of the item begin. A box or a comment may stand before it. */
export function itemMarker(line) {
  const found = body(line);
  const sign = found && MARKER.exec(found.text)?.[1];
  if (!sign || isRule(line)) return null;
  const rest = after(found, sign.length);
  const spaces = leading(rest);
  const taken = spaces === 0 || spaces > 4 || blank(rest) ? 1 : spaces;
  return { kind: sign.at(-1), number: sign.slice(0, -1), from: found.at, rest: cut(rest, taken), content: (line.shift ?? 0) + leading(line) + sign.length + taken };
}

/** The lines of the item that begins on line `from`; `first` is what follows its sign there. */
const itemOf = (outer, from, marker, first) => viewOf((i) => {
  if (i === 0) return first;
  const line = outer.line(from + i);
  if (line === null || line.lazy) return line;
  // An item that begins with an empty line and goes on with another has nothing in it.
  if (i === 1 && blank(line) && blank(marker.rest)) return null;
  if (blank(line) || leading(line) >= marker.content) return cut(line, marker.content);
  return itemMarker(line) || startsBlock(line) ? null : { ...line, lazy: true };
});

/** Whether an empty line parts two lines of an item, and whether one comes after them all. */
function gapsIn(view, end) {
  let last = end;
  while (last > 1 && blank(view.line(last - 1))) last -= 1;
  let parted = false;
  for (let at = 1; at < last; at += 1) parted ||= blank(view.line(at));
  return { parted, after: last < end };
}

/** The sign of an item. A number that the list does not draw, because it counts on from the first one, is listed. */
function markerSaid(state, marker, drawn) {
  const { said, list } = state.shared;
  const end = marker.from + marker.number.length + 1;
  if (marker.number === '') said.say('bullet', marker.from, end);
  else if (marker.number === String(drawn)) said.say('number', marker.from, end);
  else {
    list('numbers', marker.from, end - 1);
    said.say('counted', end - 1, end);
  }
}

/** The box of a task, taken off the first line of its item. */
function boxOf(state, line) {
  const task = /^\[([ xX])\](?=[ \t]|$)/.exec(line.text);
  if (!task || line.pad > 0) return { checked: null, first: line };
  state.shared.said.say('box', line.at, line.at + 3);
  const first = cut(after(line, 3));
  return { checked: task[1] !== ' ', first: { ...first, shift: first.column - line.column } };
}

export function listAt(state, read) {
  const { view: outer } = state;
  const opening = itemMarker(outer.own(state.at));
  const start = opening.number === '' ? null : Number(opening.number);
  const items = [];
  let at = state.at;
  let loose = false;
  let empty = false;
  for (let marker = opening; marker?.kind === opening.kind; marker = outer.own(at) && itemMarker(outer.own(at))) {
    markerSaid(state, marker, start + items.length);
    const { checked, first } = boxOf(state, marker.rest);
    const view = itemOf(outer, at, marker, first);
    const { blocks, end } = read(view);
    items.push({ checked, blocks });
    at += end;
    const gaps = gapsIn(view, end);
    loose ||= gaps.parted || empty;
    empty = gaps.after;
    for (; outer.own(at) && blank(outer.own(at)); at += 1) empty = true;
  }
  return { block: { type: 'list', ordered: start !== null, start, tight: !loose, items }, end: at };
}
