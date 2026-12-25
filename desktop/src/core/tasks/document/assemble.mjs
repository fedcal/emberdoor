/**
 * From the tokens of a Markdown block to the inline nodes of the tree: `text`, `code`, `link` and `break`, and no
 * other. Every token says here, too, to which piece of the source its characters belong, and in which form.
 */
import { visible } from '../../plain.mjs';
import { namesAnother } from './elsewhere.mjs';
import { LONGEST_ADDRESS } from './links.mjs';

const FLAGS = ['strong', 'emphasis', 'struck'];
const flagsOf = (on) => FLAGS.filter((flag) => on[flag] > 0);
const marks = (text) => text.split('\ufffd').length - 1;

/** The text as it is drawn. What is not seen becomes a mark, and is counted. */
export function shown(text, left) {
  const seen = visible(text);
  left.hidden += marks(seen) - marks(text);
  return seen;
}

const say = (state, as, { i, j }, more) => state.said.say(as, state.raw.at(i), state.raw.at(j), more);

function push(state, node) {
  state.nodes();
  state.into.push(node);
}

function flush(state) {
  if (state.words.length === 0) return;
  const text = shown(state.words.join(''), state.left);
  push(state, { type: 'text', text, ...Object.fromEntries(state.flags.map((flag) => [flag, true])) });
  state.plain.push(text);
  state.words = [];
}

/** A new node only where a word has other marks than the one before. */
function word(state, v) {
  if (v === '') return;
  const flags = flagsOf(state.on);
  if (flags.join() !== state.flags.join()) flush(state);
  state.flags = flags;
  state.words.push(v);
  state.last = v.slice(-1);
}

/** Where a picture begins or ends: a space, if a word touches it on both sides, or the page would make one of two. */
function edge(state, token) {
  const apart = token.empty === true || (/\S/.test(state.last) &&/^\S/.test(state.raw.text.slice(token.j, token.j + 1)));
  say(state, token.as, token, apart ? { apart } : undefined);
  if (apart) word(state, ' ');
}

/** An address that is drawn character by character is in sight. In any other form, the written one is listed. */
function address(state, token) {
  const { link } = state;
  const slice = state.raw.text.slice(token.i, token.j);
  if (slice.length <= LONGEST_ADDRESS && link.address.toLowerCase().includes(slice.toLowerCase())) say(state, 'address', token);
  else state.list('rewritten', state.raw.at(token.i), state.raw.at(token.j));
}

function close(state, token) {
  flush(state);
  const { node, from, target } = state.open;
  if (node.kind === 'refused') state.left.links += 1;
  if (namesAnother(state.plain.slice(from).join(''), node)) node.differs = true;
  say(state, 'close', token, { target });
  Object.assign(state, { open: null, link: null, into: state.out });
}

const STEPS = {
  text: (state, token) => { say(state, token.as, token); word(state, token.v); },
  quiet: (state, token) => say(state, token.as, token),
  on: (state, token) => { say(state, 'on', token); state.on[token.f] += 1; },
  off: (state, token) => { say(state, 'off', token); state.on[token.f] -= 1; },
  break: (state, token) => { say(state, 'break', token); flush(state); push(state, { type: 'break' }); state.plain.push(' '); state.last = ' '; },
  edge,
  code: (state, { parts }) => {
    flush(state);
    for (const part of parts) say(state, part.as, part);
    const text = shown(parts.map((part) => part.v).join(''), state.left);
    push(state, { type: 'code', text, ...Object.fromEntries(flagsOf(state.on).map((flag) => [flag, true])) });
    state.plain.push(text);
    state.last = text.slice(-1);
  },
  left: (state, { kind, i, j, apart }) => {
    state.list(kind, state.raw.at(i), state.raw.at(j), apart ? { apart } : undefined);
    if (apart) word(state, ' ');
  },
  open: (state, token) => {
    // An address inside the words of a link is only words, its angle brackets too.
    if (state.link) { state.inside += 1; if (token.j > token.i) STEPS.text(state, { ...token, as: 'same', v: '<' }); return; }
    flush(state);
    say(state, 'open', token);
    const node = { type: 'link', ...token.link, children: [] };
    push(state, node);
    Object.assign(state, { open: { node, from: state.plain.length, target: token.target }, link: node, into: node.children });
  },
  address,
  close: (state, token) => {
    if (state.inside === 0) { close(state, token); return; }
    state.inside -= 1;
    if (token.j > token.i) STEPS.text(state, { ...token, as: 'same', v: '>' });
  },
};

/** The nodes, and the words a person reads in them. `shared` is what markdown.mjs makes for the whole text. */
export function assemble(tokens, raw, shared) {
  const out = [];
  const state = {
    raw, out, into: out, left: shared.left, said: shared.said, list: shared.list, nodes: shared.nodes,
    open: null, link: null, inside: 0, words: [], flags: [], plain: [], last: '', on: { strong: 0, emphasis: 0, struck: 0 },
  };
  for (const token of tokens) STEPS[token.k](state, token);
  flush(state);
  return { nodes: out, words: state.plain.join('') };
}
