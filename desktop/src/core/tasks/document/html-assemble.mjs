/**
 * From tokens to the inline nodes of the tree: `text`, `code`, `link` and `break`, and no other. The tokens are
 * `text`, `code`, `break`, `on` and `off` (strong, emphasis, struck), and `open` and `close` of a link.
 * Every text passes here: what is not seen becomes a mark, and is counted.
 */
import { visible } from '../../plain.mjs';
import { namesAnother } from './elsewhere.mjs';
import { leaveOut } from './ledger.mjs';

const marks = (text) => text.split('\ufffd').length - 1;

export function shown(text, left) {
  const seen = visible(text);
  left.hidden += marks(seen) - marks(text);
  return seen;
}

function push(state, node) {
  state.nodes();
  state.into.push(node);
}

function flush(state) {
  if (state.words.length === 0) return;
  const text = shown(state.words.join(''), state.left);
  state.words = [];
  if (text === '') return;
  const flags = Object.fromEntries(Object.entries(state.on).filter(([, times]) => times > 0).map(([flag]) => [flag, true]));
  push(state, { type: 'text', text, ...flags });
  state.plain.push(text);
}

function close(state) {
  flush(state);
  const { node, from, written } = state.link;
  state.link = null;
  state.into = state.out;
  const words = state.plain.slice(from).join('');
  // A link with no words to see is not seen: it is the last node, and goes, with its address written down.
  if (words.trim() === '') {
    state.out.pop();
    state.plain.length = from;
    if (words !== '') state.words.push(' ');
    leaveOut(state.left, 'links', written);
    return;
  }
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
    if (!state.on[f]) state.loose = true;
    else state.on[f] -= 1;
  },
  break: (state) => { flush(state); push(state, { type: 'break' }); state.plain.push(' '); },
  code: (state, { v }) => {
    flush(state);
    const text = shown(v, state.left);
    push(state, { type: 'code', text });
    state.plain.push(text);
  },
  open: (state, { link, written }) => {
    // A link inside a link is only its words.
    if (state.link) { state.inside += 1; return; }
    flush(state);
    const node = { type: 'link', ...link, children: [] };
    push(state, node);
    state.link = { node, from: state.plain.length, written };
    state.into = node.children;
  },
  close: (state) => {
    if (state.inside > 0) state.inside -= 1;
    else if (state.link) close(state);
  },
};

/**
 * The nodes, and the words a person reads in them. `nodes` counts them; with `goesOn`, as in HTML, a mark may stay
 * open at the end, because the next block takes it up.
 */
export function assemble(tokens, { left, nodes, goesOn }) {
  const out = [];
  const state = { left, nodes, out, into: out, link: null, inside: 0, words: [], plain: [], on: {}, loose: false };
  for (const token of tokens) STEPS[token.k](state, token);
  flush(state);
  if (state.link) close(state);
  const words = state.plain.join('');
  if (state.loose || (!goesOn && Object.values(state.on).some((times) => times > 0))) leaveOut(left, 'marks', words);
  return { nodes: out, words };
}
