/** A table of GitHub: a line of names, a line of dashes, and rows until an empty line or another block. */
import { startsBlock } from './lines.mjs';

/** A wider one is read as text: rows are never filled up to the number of columns. */
export const WIDEST = 64;

export function cellsOf(line) {
  let inside = line.trim();
  if (inside.startsWith('|')) inside = inside.slice(1);
  if (inside.endsWith('|') && !inside.endsWith('\\|')) inside = inside.slice(0, -1);
  return inside.split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll('\\|', '|'));
}

const alignOf = (dashes) => {
  const [left, right] = [dashes.startsWith(':'), dashes.endsWith(':')];
  if (right) return left ? 'center' : 'right';
  return left ? 'left' : null;
};

/** More cells than columns: GitHub drops them, here they stay in the last one, so that nothing is hidden. */
export const fitted = (cells, columns) => (cells.length <= columns ? cells : [...cells.slice(0, columns - 1), cells.slice(columns - 1).join(' | ')]);

export function tableAt(lines, from, only = false) {
  const under = lines[from + 1];
  if (!under?.includes('-') || !/^[ \t|:-]+$/.test(under) || (!under.includes('|') && !lines[from].includes('|'))) return null;
  const dashes = cellsOf(under);
  const head = cellsOf(lines[from]);
  if (head.length !== dashes.length || head.length > WIDEST || !dashes.every((cell) => /^:?-+:?$/.test(cell))) return null;
  if (only) return true;
  const rows = [];
  let at = from + 2;
  for (; at < lines.length && lines[at].trim() !== '' && !startsBlock(lines[at]); at += 1) rows.push(fitted(cellsOf(lines[at]), head.length));
  return { block: { type: 'table', align: dashes.map(alignOf), head, rows }, end: at };
}
