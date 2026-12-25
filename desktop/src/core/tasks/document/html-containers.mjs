/**
 * The blocks that hold other blocks, while an HTML text is read: a pile of what is open, never deeper than the
 * tree may be. Below that depth, and inside a cell of a table, only the words are kept.
 */
import { DEEPEST } from './blocks.mjs';
import { WIDEST } from './table.mjs';
import { leaveOut } from './ledger.mjs';
import { apart, attribute } from './tags.mjs';

const HEADING = /^h([1-6])$/;
const KINDS = { blockquote: 'quote', ul: 'list', ol: 'list', table: 'table' };
const CELLS = new Set(['tr', 'td', 'th']);

/** A link counts even with no words: what is left out of it is written down when it is read. */
const empty = (words) => words.every((token) => token.k !== 'code' && token.k !== 'open' && !(token.k === 'text' && token.v.trim() !== ''));
/** The marks that are open go on in the next block, as in a browser. */
const carried = (state) => Object.entries(state.on).filter(([, times]) => times > 0).map(([f]) => ({ k: 'on', f }));
const top = (pile) => pile.open.at(-1);
const inCell = (pile) => top(pile).name === 'table' && top(pile).cell;

function newItem(pile, list) {
  pile.state.count();
  const item = { checked: null, blocks: [] };
  list.items.push(item);
  list.item = item;
  return item;
}

function place(pile, block) {
  const holder = top(pile);
  pile.state.count();
  if (holder.name === 'list') (holder.item ?? newItem(pile, holder)).blocks.push(block);
  else if (holder.name === 'table') holder.before.push(block);
  else holder.blocks.push(block);
}

/** The words gathered so far become a paragraph or a heading. */
function end(pile) {
  const { state } = pile;
  // In a cell there is one block: what would part two leaves a space between their words.
  if (inCell(pile)) { apart(state.words); return; }
  const words = state.words;
  state.words = carried(state);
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
  pile.state.words = carried(pile.state);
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

/** A first number that no list is drawn with is written down as left out. */
function numberLost(pile, { name, closing, attributes, raw }) {
  if (name === 'ol' && !closing && attribute(attributes, 'start') !== null) leaveOut(pile.state.left, 'numbers', raw);
}

function close(pile) {
  const done = pile.open.pop();
  if (done.name === 'list' && done.items.length === 0) numberLost(pile, done.tag);
  if (done.name === 'quote') place(pile, { type: 'quote', blocks: done.blocks });
  else if (done.name === 'list') place(pile, { type: 'list', ordered: done.ordered, start: done.ordered ? done.start : null, tight: true, items: done.items });
  else tableBlock(pile, done);
}

function structure(pile, tag) {
  const { name, closing, attributes } = tag;
  const kind = KINDS[name];
  const start = /^\d{1,9}$/.test(attribute(attributes, 'start') ?? '') ? Number(attribute(attributes, 'start')) : 1;
  end(pile);
  if (!closing) {
    if (pile.open.length > DEEPEST) { pile.state.left.deep += 1; numberLost(pile, tag); return; }
    pile.open.push({ tag, name: kind, ordered: name === 'ol', start, blocks: [], items: [], item: null, rows: [], row: null, cell: false, before: [] });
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
  // A cell or a row with no table round it still parts the words.
  if (table.name !== 'table') { end(pile); return; }
  cellEnd(pile);
  end(pile);
  if (closing) return;
  if (name === 'tr' || !table.row) {
    pile.state.count();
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
  else newItem(pile, list);
}

/** Whether the tag was one of the blocks. */
function element(pile, tag) {
  const { name, closing } = tag;
  if (CELLS.has(name)) tablePart(pile, tag);
  // In a cell there are only words; the end of its table still counts.
  else if (inCell(pile) && !(name === 'table' && closing)) { numberLost(pile, tag); return false; }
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
      // A code block has no marks: one that is open around it is not drawn.
      if (carried(state).length > 0) leaveOut(state.left, 'marks', text);
      if (inCell(pile)) {
        apart(state.words);
        state.words.push({ k: 'code', v: text.replaceAll('\n', ' ') });
        apart(state.words);
        return;
      }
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
