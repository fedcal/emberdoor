/** A table of GitHub: a line of names, a line of dashes, and rows until an empty line or another block. */
import { blank, cut, startsBlock, trimmed } from './lines.mjs';

/** A wider one is read as text: rows are never filled up to the number of columns. */
export const WIDEST = 64;

/** The cells of a line, each a line of its own, and the places of the bars between them. */
export function cellsOf(line) {
  const { text, at } = trimmed(cut(line));
  const from = text.startsWith('|') ? 1 : 0;
  const to = text.length > from && text.endsWith('|') && !text.endsWith('\\|') ? text.length - 1 : text.length;
  const bars = [...text.slice(from, to).matchAll(/(?<!\\)\|/g)].map(({ index }) => index + from);
  const edges = [from - 1, ...bars, to];
  const cells = edges.slice(1).map((end, i) => trimmed(cut({ text: text.slice(edges[i] + 1, end), at: at + edges[i] + 1, column: 0, pad: 0 })));
  return { cells, bars: [...(from ? [0] : []), ...bars, ...(to < text.length ? [to] : [])].map((bar) => at + bar) };
}

const alignOf = ({ text }) => {
  const [left, right] = [text.startsWith(':'), text.endsWith(':')];
  if (right) return left ? 'center' : 'right';
  return left ? 'left' : null;
};

/** More cells than columns: GitHub drops them, here they stay in the last one, bars and all, so that nothing is hidden. */
function fitted({ cells, bars }, columns, source) {
  if (cells.length <= columns) return { cells, bars };
  const [first, last] = [cells[columns - 1], cells.at(-1)];
  const end = last.at + last.text.length;
  const joined = trimmed({ ...first, text: source.slice(first.at, end) });
  return { cells: [...cells.slice(0, columns - 1), joined], bars: bars.filter((bar) => bar < first.at || bar >= first.at + joined.text.length) };
}

/** The columns of the table that begins on this line, or nothing. */
export function columnsAt(view, from) {
  const [names, under] = [view.own(from), view.own(from) && view.own(from + 1)];
  if (!under?.text.includes('-') || !/^[ \t|:-]+$/.test(under.text) || (!under.text.includes('|') && !names.text.includes('|'))) return null;
  const { cells } = cellsOf(under);
  const head = cellsOf(names);
  if (head.cells.length !== cells.length || cells.length > WIDEST || !cells.every(({ text }) => /^:?-+:?$/.test(text))) return null;
  return { align: cells.map(alignOf), head };
}

export function tableAt(state) {
  const { view, at: from, shared } = state;
  const found = columnsAt(view, from);
  if (!found) return null;
  const { align, head } = found;
  const dashes = trimmed(cut(view.own(from + 1)));
  const rows = [];
  let at = from + 2;
  for (let line = view.own(at); line && !blank(line) && !startsBlock(line); line = view.own(at)) {
    rows.push(fitted(cellsOf(line), align.length, shared.source));
    at += 1;
  }
  for (const { bars } of [head, ...rows]) for (const bar of bars) shared.said.say('bar', bar, bar + 1);
  shared.said.say('dashes', dashes.at, dashes.at + dashes.text.length);
  return { block: { type: 'table', align, head: head.cells, rows: rows.map((row) => row.cells) }, end: at };
}
