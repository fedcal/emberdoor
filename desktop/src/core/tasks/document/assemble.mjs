/**
 * From tokens to the inline nodes of the tree: `text`, `code`, `link` and `break`, and no other. The tokens are
 * `text`, `code`, `break`, `on` and `off` (strong, emphasis, struck), and `open` and `close` of a link.
 * Every text passes here: what is not seen becomes a mark, and is counted.
 */
import { visible } from '../../plain.mjs';
import { leaveOut } from './ledger.mjs';
import { namesAnother } from './links.mjs';

const marks = (text) => text.split('\ufffd').length - 1;

export function shown(text, left) {
  const seen = visible(text);
  left.hidden += marks(seen) - marks(text);
  return seen;
}

function flush(state) {
  if (state.words.length === 0) return;
  const text = shown(state.words.join(''), state.left);
  state.words = [];
  if (text === '') return;
  const flags = Object.fromEntries(Object.entries(state.on).filter(([, times]) => times > 0).map(([flag]) => [flag, true]));
  state.into.push({ type: 'text', text, ...flags });
  state.plain.push(text);
}

function close(state) {
  flush(state);
  const { node, from, written } = state.link;
  state.link = null;
  state.into = state.out;
  const words = state.plain.slice(from).join('');
  // A link with no words is not seen: it is the last node, and goes.
  if (words === '') { state.out.pop(); leaveOut(state.left, 'links', written); return; }
  if (node.kind === 'refused') state.left.links += 1;
  // An address that is shown in another form than the written one may have lost words on the way.
  const lower = written.toLowerCase();
  if (!node.address.toLowerCase().includes(lower) && !words.toLowerCase().includes(lower)) leaveOut(state.left, 'rewritten', written);
  if (namesAnother(words, node)) node.differs = true;
}

const STEPS = {
  text: (state, { v }) => state.words.push(v),
  on: (state, { f }) => { flush(state); state.on[f] = (state.on[f] ?? 0) + 1; },
  off: (state, { f }) => {
    flush(state);
    // A mark that ends without a beginning in this block says something that is not drawn.
    if (!state.on[f]) state.left.marks += 1;
    else state.on[f] -= 1;
  },
  break: (state) => { flush(state); state.into.push({ type: 'break' }); state.plain.push(' '); },
  code: (state, { v }) => {
    flush(state);
    const text = shown(v, state.left);
    state.into.push({ type: 'code', text });
    state.plain.push(text);
  },
  open: (state, { link, written }) => {
    // A link inside a link is only its words.
    if (state.link) { state.inside += 1; return; }
    flush(state);
    const node = { type: 'link', ...link, children: [] };
    state.out.push(node);
    state.link = { node, from: state.plain.length, written };
    state.into = node.children;
  },
  close: (state) => {
    if (state.inside > 0) state.inside -= 1;
    else if (state.link) close(state);
  },
};

/** The nodes, and the words a person reads in them. */
export function assemble(tokens, left) {
  const out = [];
  const state = { left, out, into: out, link: null, inside: 0, words: [], plain: [], on: {} };
  for (const token of tokens) STEPS[token.k](state, token);
  flush(state);
  if (state.link) close(state);
  if (Object.values(state.on).some((times) => times > 0)) left.marks += 1;
  return { nodes: out, words: state.plain.join('') };
}
