/**
 * The blocks that hold other blocks, while an HTML text is read: a pile of what is open, never deeper than the
 * tree may be. Below that depth, and inside a cell of a table, only the words are kept.
 */
import { DEEPEST } from './blocks.mjs';
import { WIDEST } from './table.mjs';

const HEADING = /^h([1-6])$/;
const KINDS = { blockquote: 'quote', ul: 'list', ol: 'list', table: 'table' };
const CELLS = new Set(['tr', 'td', 'th']);

const empty = (words) => words.every((token) => token.k !== 'code' && !(token.k === 'text' && token.v.trim() !== ''));
const top = (pile) => pile.open.at(-1);
const inCell = (pile) => top(pile).name === 'table' && top(pile).cell;

function newItem(list) {
  const item = { checked: null, blocks: [] };
  list.items.push(item);
  list.item = item;
  return item;
}

function place(pile, block) {
  const holder = top(pile);
  if (holder.name === 'list') (holder.item ?? newItem(holder)).blocks.push(block);
  else if (holder.name === 'table') holder.before.push(block);
  else holder.blocks.push(block);
}

/** The words gathered so far become a paragraph or a heading. */
function end(pile) {
  if (inCell(pile)) return;
  const { state } = pile;
  const words = state.words;
  state.words = [];
  if (state.linked) { words.push({ k: 'close' }); state.linked = false; }
  if (empty(words)) return;
  place(pile, pile.level ? { type: 'heading', level: pile.level, raw: words } : { type: 'paragraph', raw: words });
  pile.level = 0;
}

function cellEnd(pile) {
  const table = top(pile);
  if (table.name !== 'table' || !table.cell) return;
  if (pile.state.linked) pile.state.words.push({ k: 'close' });
  table.row.cells.push(pile.state.words);
  pile.state.words = [];
  pile.state.linked = false;
  table.cell = false;
}

/** As `fitted` does with written cells: here each cell is a list of tokens. */
function joined(cells) {
  if (cells.length <= WIDEST) return cells;
  const rest = cells.slice(WIDEST - 1).flatMap((cell, i) => (i === 0 ? cell : [{ k: 'text', v: ' | ' }, ...cell]));
  return [...cells.slice(0, WIDEST - 1), rest];
}

function tableBlock(pile, { rows, before }) {
  const filled = rows.filter((row) => row.cells.length > 0);
  const head = filled[0]?.named ? filled.shift().cells : [];
  before.forEach((block) => place(pile, block));
  if (head.length + filled.length === 0) return;
  const columns = Math.min(WIDEST, Math.max(head.length, filled[0]?.cells.length ?? 0, 1));
  place(pile, { type: 'table', align: Array(columns).fill(null), head: joined(head), rows: filled.map((row) => joined(row.cells)) });
}

function close(pile) {
  const done = pile.open.pop();
  if (done.name === 'quote') place(pile, { type: 'quote', blocks: done.blocks });
  else if (done.name === 'list') place(pile, { type: 'list', ordered: done.ordered, start: done.ordered ? 1 : null, tight: true, items: done.items });
  else tableBlock(pile, done);
}

function structure(pile, { name, closing }) {
  const kind = KINDS[name];
  end(pile);
  if (!closing) {
    if (pile.open.length > DEEPEST) { pile.state.left.deep += 1; return; }
    pile.open.push({ name: kind, ordered: name === 'ol', blocks: [], items: [], item: null, rows: [], row: null, cell: false, before: [] });
    return;
  }
  if (!pile.open.some((one) => one.name === kind)) return;
  while (top(pile).name !== kind) { cellEnd(pile); end(pile); close(pile); }
  cellEnd(pile);
  end(pile);
  close(pile);
}

function tablePart(pile, { name, closing }) {
  const table = top(pile);
  if (table.name !== 'table') return;
  cellEnd(pile);
  end(pile);
  if (closing) return;
  if (name === 'tr' || !table.row) {
    table.row = { cells: [], named: false };
    table.rows.push(table.row);
  }
  if (name === 'tr') return;
  table.cell = true;
  table.row.named ||= name === 'th';
}

function itemPart(pile, { closing }) {
  end(pile);
  const list = top(pile);
  if (list.name !== 'list') return;
  if (closing) list.item = null;
  else newItem(list);
}

/** Whether the tag was one of the blocks. */
function element(pile, tag) {
  const { name, closing } = tag;
  if (CELLS.has(name)) tablePart(pile, tag);
  // In a cell there are only words; the end of its table still counts.
  else if (inCell(pile) && !(name === 'table' && closing)) return false;
  else if (Object.hasOwn(KINDS, name)) structure(pile, tag);
  else if (name === 'li') itemPart(pile, tag);
  else if (HEADING.test(name)) { end(pile); pile.level = closing ? 0 : Number(HEADING.exec(name)[1]); }
  else return false;
  return true;
}

export function containers(state) {
  const root = { name: '', blocks: [] };
  const pile = { state, open: [root], level: 0 };
  return {
    end: () => end(pile),
    element: (tag) => element(pile, tag),
    pre(text) {
      if (inCell(pile)) { state.words.push({ k: 'code', v: text.replaceAll('\n', ' ') }); return; }
      end(pile);
      place(pile, { type: 'code', language: '', text: text.replace(/\n$/, '') });
    },
    all() {
      cellEnd(pile);
      end(pile);
      while (pile.open.length > 1) { close(pile); }
      return root.blocks;
    },
  };
}
