/**
 * The blocks as the tree: their words read, a mark on each paragraph, heading, code block and table, and the table
 * of contents. A mark comes from what a person reads and where its links go, never from the place: it stays when text
 * is added or moved around it, and changes when the block itself does. Equal blocks are counted in their order.
 */
import { assemble, shown } from './assemble.mjs';
import { sha256 } from './sha256.mjs';

function markOf(state, type, said) {
  const mark = `${type}-${sha256(said.replace(/\s+/g, ' ').trim()).slice(0, 32)}`;
  const times = (state.marks.get(mark) ?? 0) + 1;
  state.marks.set(mark, times);
  return times === 1 ? mark : `${mark}-${times}`;
}

/** As GitHub makes the name of a heading, so that `#name` links find it. */
function idOf(state, words) {
  const base = words.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N} _-]/gu, '').replaceAll(' ', '-') || 'section';
  let id = base;
  while (state.ids.has(id)) {
    state.ids.set(base, state.ids.get(base) + 1);
    id = `${base}-${state.ids.get(base)}`;
  }
  state.ids.set(id, 0);
  return id;
}

const read = (state, raw) => assemble(state.tokens(raw), state.left);
const said = ({ words, addresses }) => [words, ...addresses].join('\n');

const MAKE = {
  paragraph(state, { raw }) {
    const inline = read(state, raw);
    if (inline.words.trim() === '') return null;
    return { type: 'paragraph', mark: markOf(state, 'paragraph', said(inline)), children: inline.nodes };
  },
  heading(state, { level, raw }) {
    const inline = read(state, raw);
    const id = idOf(state, inline.words);
    state.contents.push({ id, level, text: inline.words.trim() });
    return { type: 'heading', level, id, mark: markOf(state, 'heading', `${level} ${said(inline)}`), children: inline.nodes };
  },
  code(state, { language, text }) {
    const lines = text.split('\n').map((line) => shown(line.replaceAll('\t', '    '), state.left)).join('\n');
    const name = /^[\w+#.-]{1,30}$/.test(language) ? language : '';
    return { type: 'code', mark: markOf(state, 'code', `${name}\n${lines}`), language: name, text: lines };
  },
  table(state, { align, head, rows }) {
    const words = [];
    const cell = (raw) => { const inline = read(state, raw); words.push(said(inline)); return inline.nodes; };
    const cells = { head: head.map(cell), rows: rows.map((row) => row.map(cell)) };
    return { type: 'table', mark: markOf(state, 'table', words.join('|')), align, ...cells };
  },
  quote: (state, { blocks }) => ({ type: 'quote', blocks: made(state, blocks) }),
  list: (state, { ordered, start, tight, items }) => ({ type: 'list', ordered, start, tight, items: items.map(({ checked, blocks }) => ({ checked, blocks: made(state, blocks) })) }),
};

function made(state, blocks) {
  return blocks.map((block) => MAKE[block.type](state, block)).filter(Boolean);
}

/** `tokens` turns the words of one block into tokens; `left` counts what is left out. */
export function treeOf(blocks, tokens, left) {
  const state = { tokens, left, marks: new Map(), ids: new Map(), contents: [] };
  return { blocks: made(state, blocks), contents: state.contents };
}
