/** One list: its items, and the blocks inside each, which `read` gives. `list` writes down a number that is not drawn. */
import { after, blank, body, cut, isRule, leading, startsBlock } from './lines.mjs';

const MARKER = /^([-+*]|[0-9]{1,9}[.)])(?=[ \t]|$)/;

/** `content` is the column, counted from the line, where the words of the item begin. */
export function itemMarker(line) {
  const found = body(line);
  const sign = found && MARKER.exec(found.text)?.[1];
  if (!sign || isRule(line)) return null;
  const rest = after(found, sign.length);
  const spaces = leading(rest);
  const taken = spaces === 0 || spaces > 4 || blank(rest) ? 1 : spaces;
  return { kind: sign.at(-1), number: sign.slice(0, -1), from: found.at, rest: cut(rest, taken), content: leading(line) + sign.length + taken };
}

/** The lines of one item, and whether an empty line parts two of them. */
function itemAt(lines, from, marker) {
  const inside = [marker.rest];
  let at = from + 1;
  let empty = [];
  let parted = false;
  for (; at < lines.length; at += 1) {
    const line = lines[at];
    if (blank(line)) { empty.push(cut(line, marker.content)); continue; }
    const within = leading(line) >= marker.content;
    if (!within && (empty.length > 0 || itemMarker(line) || startsBlock(line))) break;
    parted ||= empty.length > 0;
    inside.push(...empty, within ? cut(line, marker.content) : line);
    empty = [];
  }
  return { inside, end: at, parted, after: empty.length > 0 };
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
function boxOf(state, inside) {
  const task = /^\[([ xX])\](?=[ \t]|$)/.exec(inside[0].text);
  if (!task || inside[0].pad > 0) return { checked: null, inside };
  state.shared.said.say('box', inside[0].at, inside[0].at + 3);
  return { checked: task[1] !== ' ', inside: [cut(after(inside[0], 3)), ...inside.slice(1)] };
}

export function listAt(state, read) {
  const { lines } = state;
  const first = itemMarker(lines[state.at]);
  const start = first.number === '' ? null : Number(first.number);
  const items = [];
  let at = state.at;
  let loose = false;
  let empty = false;
  for (let marker = first; marker?.kind === first.kind; marker = at < lines.length ? itemMarker(lines[at]) : null) {
    markerSaid(state, marker, start + items.length);
    const item = itemAt(lines, at, marker);
    loose ||= item.parted || empty;
    empty = item.after;
    const { checked, inside } = boxOf(state, item.inside);
    items.push({ checked, blocks: read(inside) });
    at = item.end;
  }
  return { block: { type: 'list', ordered: start !== null, start, tight: !loose, items }, end: at };
}
