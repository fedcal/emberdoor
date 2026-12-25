/** One list: its items, and the blocks inside each, which `read` gives. */
import { isRule, leading, startsBlock } from './lines.mjs';

const MARKER = /^( {0,3})([-+*]|[0-9]{1,9}[.)])([ \t]+|$)/;

export function itemMarker(line) {
  const found = MARKER.exec(line);
  if (!found || isRule(line)) return null;
  const [whole, indent, sign, space] = found;
  const content = space.length === 0 || space.length > 4 || whole.length === line.length ? indent.length + sign.length + 1 : whole.length;
  return { kind: sign.at(-1), number: sign.slice(0, -1), start: parseInt(sign, 10), content };
}

/** The lines of one item, and whether an empty line parts two of them. */
function itemAt(lines, from, marker) {
  const inside = [lines[from].slice(marker.content)];
  let at = from + 1;
  let empty = 0;
  let parted = false;
  for (; at < lines.length; at += 1) {
    const line = lines[at];
    if (line.trim() === '') { empty += 1; continue; }
    const within = leading(line) >= marker.content;
    if (!within && (empty > 0 || itemMarker(line) || startsBlock(line))) break;
    parted ||= empty > 0;
    for (; empty > 0; empty -= 1) inside.push('');
    inside.push(within ? line.slice(marker.content) : line);
  }
  return { inside, end: at, parted, after: empty > 0 };
}

export function listAt(lines, from, read) {
  const first = itemMarker(lines[from]);
  const items = [];
  let at = from;
  let loose = false;
  let empty = false;
  const ordered = !Number.isNaN(first.start);
  // Written numbers that the list does not draw: it counts on from the first one, as GitHub does.
  const renumbered = [];
  for (let marker = first; marker?.kind === first.kind; marker = at < lines.length ? itemMarker(lines[at]) : null) {
    if (ordered && marker.number !== String(first.start + items.length)) renumbered.push(marker.number);
    const item = itemAt(lines, at, marker);
    loose ||= item.parted || empty;
    empty = item.after;
    const task = /^\[([ xX])\](?=[ \t]|$)/.exec(item.inside[0]);
    if (task) item.inside[0] = item.inside[0].slice(3).trimStart();
    items.push({ checked: task ? task[1] !== ' ' : null, blocks: read(item.inside) });
    at = item.end;
  }
  return { block: { type: 'list', ordered, start: ordered ? first.start : null, tight: !loose, items }, end: at, renumbered };
}
