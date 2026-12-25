/**
 * The blocks as the tree: their words read, a mark on each paragraph, heading, code block and table, and the table
 * of contents. A mark is made of the whole block as the page gets it, and of what holds it: a quote, or a list with
 * its numbering and its ticked box. So it changes when anything the person sees of the block changes, and a field
 * added later is in it too. It does not come from the place: it stays when text is added or moved around the block.
 * Equal blocks are counted in their order.
 */
import { sha256 } from './sha256.mjs';

/** What is not a sight of the block: its own name, and the empty lines between the items of its list. */
const UNSEEN = new Set(['mark', 'id', 'tight', 'blocks', 'items']);
const seenAs = (value) => JSON.stringify(value, (key, field) => (key === 'mark' || key === 'id' ? undefined : field));
const holding = (holder) => JSON.stringify(holder, (key, field) => (UNSEEN.has(key) ? undefined : field));

function marked(state, context, node) {
  const mark = `${node.type}-${sha256(`${context}${seenAs(node)}`).slice(0, 32)}`;
  const times = (state.marks.get(mark) ?? 0) + 1;
  state.marks.set(mark, times);
  return { ...node, mark: times === 1 ? mark : `${mark}-${times}` };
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

const MAKE = {
  paragraph(state, context, { raw }) {
    const inline = state.reader.words('paragraph', raw, state);
    return inline && marked(state, context, { type: 'paragraph', children: inline.nodes });
  },
  heading(state, context, { level, raw }) {
    const inline = state.reader.words('heading', raw, { ...state, level });
    const id = idOf(state, inline.words);
    state.contents.push({ id, level, text: inline.words.trim() });
    return marked(state, context, { type: 'heading', level, id, children: inline.nodes });
  },
  code: (state, context, block) => marked(state, context, { type: 'code', language: block.language, text: state.reader.code(block, state.quotes) }),
  table(state, context, { align, head, rows }) {
    const cell = (raw) => { state.reader.nodes(); return state.reader.words('cell', raw, state).nodes; };
    return marked(state, context, { type: 'table', align, head: head.map(cell), rows: rows.map((row) => row.map(cell)) });
  },
  quote(state, context, { blocks }) {
    return { type: 'quote', blocks: made({ ...state, quotes: state.quotes + 1 }, `${context}${holding({ type: 'quote' })}`, blocks, 'first') };
  },
  list(state, context, list) {
    const around = `${context}${holding(list)}`;
    const items = list.items.map((item) => ({ ...item, blocks: made(state, `${around}${holding(item)}`, item.blocks, 'first') }));
    return { ...list, items };
  },
};

/** The first block of a quote or of an item says that it begins there. */
function made(state, context, blocks, first = '') {
  return blocks.map((block, i) => MAKE[block.type](state, i === 0 ? `${context}${first}` : context, block)).filter(Boolean);
}

/** `reader` reads the words of a block and the text of a code block, for the format of the source. */
export function treeOf(blocks, reader) {
  const state = { reader, quotes: 0, marks: new Map(), ids: new Map(), contents: [] };
  return { blocks: made(state, '', blocks), contents: state.contents };
}
