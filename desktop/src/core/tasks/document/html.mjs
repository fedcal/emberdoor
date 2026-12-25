/**
 * An HTML text as the same blocks as a Markdown one. Only the elements of the tree are kept; of the others only the
 * words, and of those that run, draw or ask, not even the words. Nothing of an attribute is kept but the address of a
 * link, the other words for a picture and the first number of a list. Everything else is written down as left out,
 * and a name that is not HTML is shown as written.
 */
import { assemble, shown } from './html-assemble.mjs';
import { containers } from './html-containers.mjs';
import { budget, emptyLedger, leaveOut, MOST_BLOCKS, MOST_NODES } from './ledger.mjs';
import { decoded, destination } from './links.mjs';
import { ALONE, apart, attribute, closer, FLAGS, kindOfRest, KNOWN, lowered, nothingElse, QUIET, SEPARATE, tagAt, WITH_CONTENT } from './tags.mjs';
import { treeOf } from './tree.mjs';

/** They part cells, and nothing inside one. */
const CELL_PARTS = new Set(['td', 'th', 'tr']);
/** The one attribute that the tree keeps of an element. */
const KEPT = { a: 'href', img: 'alt', ol: 'start' };
/** What closes these and never comes takes all that follows: the rest of the document is code, not words. */
const TAKES_ALL = new Set(['script', 'style']);

const say = (state, v) => state.words.push({ k: 'text', v });

function text(state, raw) {
  const words = decoded(raw.replace(/[ \t\r\n\f]+/g, ' '));
  if (words !== ' ' || state.words.length > 0) say(state, words);
}

/** Where the element closes: its words, and the place after it. One that never closes holds all that follows. */
function contentOf(state, tag) {
  const end = state.find(`</${tag.name}`, tag.end);
  if (end === -1) return { inside: state.text.slice(tag.end), end: -1, after: state.text.length };
  const after = state.text.indexOf('>', end);
  return { inside: state.text.slice(tag.end, end), end, after: after === -1 ? state.text.length : after + 1 };
}

/** The words of `pre` and `code`: HTML tags are left out, but those that mark their words stay as written. */
function literal(state, inside) {
  return decoded(inside.replace(/<\/?[A-Za-z][^<>]{0,4000}>/g, (whole) => {
    const tag = tagAt(whole, 0);
    if (!tag || !KNOWN.has(tag.name) || Object.hasOwn(FLAGS, tag.name)) return whole;
    if (WITH_CONTENT.has(tag.name) || ALONE.has(tag.name)) leaveOut(state.left, 'active', whole);
    else if (!nothingElse(tag)) leaveOut(state.left, kindOfRest(tag), whole);
    return inPlaceOf(tag);
  }));
}

/** What a tag that is left out of literal words leaves in its place. */
function inPlaceOf({ name, closing }) {
  if (name === 'br' || SEPARATE.has(name)) return '\n';
  if (name === 'q') return closing ? '”' : '“';
  return (WITH_CONTENT.has(name) || ALONE.has(name) || name === 'img') && !QUIET.has(name) ? ' ' : '';
}

function link(state, tag) {
  const href = tag.closing ? null : attribute(tag.attributes, 'href');
  if (state.linked) state.words.push({ k: 'close' });
  state.linked = href !== null;
  if (!state.linked) return;
  const written = decoded(href).trim();
  state.words.push({ k: 'open', link: destination(written), written });
}

function mark(state, { name, closing }) {
  const flag = FLAGS[name];
  state.words.push({ k: closing ? 'off' : 'on', f: flag });
  state.on[flag] = Math.max(0, (state.on[flag] ?? 0) + (closing ? -1 : 1));
}

function inlineElement(state, tag) {
  const { name, closing } = tag;
  if (Object.hasOwn(FLAGS, name)) mark(state, tag);
  else if (name === 'br') state.words.push({ k: 'break' });
  else if (name === 'a') link(state, tag);
  else if (name === 'q') say(state, closing ? '”' : '“');
  else if (name === 'img') picture(state, tag);
}

function picture(state, tag) {
  const words = decoded(attribute(tag.attributes, 'alt') ?? '').replaceAll('\n', ' ');
  if (words.trim() === '') apart(state.words);
  else say(state, words);
}

/** What a tag holds beyond its name and the attribute that is kept: written down as left out. */
function rest(state, tag, raw) {
  const kept = !tag.closing && Object.hasOwn(KEPT, tag.name) ? KEPT[tag.name] : null;
  const fine = nothingElse(tag, kept) && (kept !== 'start' || /^\d{1,9}$/.test(attribute(tag.attributes, 'start') ?? '1'));
  if (tag.name === 'img') leaveOut(state.left, 'images', fine ? '' : raw);
  else if (!fine) leaveOut(state.left, kindOfRest(tag), raw);
}

function literalElement(state, tag) {
  const { inside, end, after } = contentOf(state, tag);
  if (end !== -1) {
    const closed = tagAt(state.text.slice(end, after), 0);
    // The search finds any name that begins so: another one is no end of this element, and its words are written down.
    if (closed?.name !== tag.name || !nothingElse(closed)) leaveOut(state.left, 'html', state.text.slice(end, after));
  }
  if (tag.name === 'code') state.words.push({ k: 'code', v: literal(state, inside).replace(/\s+/g, ' ') });
  else state.blocks.pre(literal(state, inside).replace(/^\n/, ''));
  return after;
}

/** An element that runs, draws or asks: it goes with what it holds, when where that ends is known. */
function removed(state, tag, at) {
  let after = tag.end;
  const opens = WITH_CONTENT.has(tag.name) && !tag.closing && !tag.attributes.endsWith('/');
  if (opens) {
    const content = contentOf(state, tag);
    if (content.end !== -1) after = content.after;
    else if (TAKES_ALL.has(tag.name)) {
      leaveOut(state.left, 'cut', state.text.slice(at));
      return state.text.length;
    }
  }
  leaveOut(state.left, 'active', state.text.slice(at, after));
  if (!QUIET.has(tag.name)) apart(state.words);
  return after;
}

function element(state, tag, at) {
  const { name, closing } = tag;
  if (!KNOWN.has(name)) { say(state, '<'); return at + 1; }
  if (WITH_CONTENT.has(name) || ALONE.has(name)) return removed(state, tag, at);
  const raw = state.text.slice(at, tag.end);
  rest(state, tag, raw);
  if (!closing && (name === 'pre' || name === 'code')) return literalElement(state, tag);
  // Outside a cell the block ends here; inside one, its words are set apart by a space.
  if (SEPARATE.has(name) && !CELL_PARTS.has(name)) state.blocks.end();
  if (!state.blocks.element({ ...tag, raw })) inlineElement(state, tag);
  return tag.end;
}

/** A comment or a declaration that ends; the plain doctype says nothing. One that never ends is shown. */
function declaration(state, at, end, length) {
  if (end === -1) { say(state, '<'); return at + 1; }
  const whole = state.text.slice(at, end + length);
  if (!/^<!doctype html>$/i.test(whole)) leaveOut(state.left, 'comments', whole);
  return end + length;
}

/** A comment, a declaration, a tag or only a sign: the place after it. */
function angle(state, at) {
  if (state.text.startsWith('<!--', at)) return declaration(state, at, state.find('-->', at + 4), 3);
  if (state.text[at + 1] === '!' || state.text[at + 1] === '?') return declaration(state, at, state.find('>', at + 2), 1);
  const tag = tagAt(state.text, at);
  if (tag) return element(state, tag, at);
  say(state, '<');
  return at + 1;
}

function htmlBlocks(source, left, count) {
  const state = { text: source, left, count, words: [], linked: false, on: {}, find: closer(lowered(source)) };
  state.blocks = containers(state);
  let at = 0;
  for (let next = source.indexOf('<'); next !== -1; next = source.indexOf('<', at)) {
    if (next > at) text(state, source.slice(at, next));
    at = angle(state, next);
  }
  if (at < source.length) text(state, source.slice(at));
  return state.blocks.all();
}

/** How the tree reads the words of a block of HTML: they are tokens already. */
function reader(left) {
  const state = { left, nodes: budget(MOST_NODES, 'too-many-nodes'), goesOn: true };
  return {
    nodes: state.nodes,
    words(type, tokens) {
      const read = assemble(tokens, state);
      return type === 'paragraph' && read.words.trim() === '' ? null : read;
    },
    code: ({ text: words }) => words.split('\n').map((line) => shown(line.replaceAll('\t', '    '), left)).join('\n'),
  };
}

/** An HTML text as the tree. Nothing proves that it holds every word: read.mjs says so with `approvable: false`. */
export function html(source) {
  const left = emptyLedger();
  const text = source.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  return { ...treeOf(htmlBlocks(text, left, budget(MOST_BLOCKS, 'too-many-blocks')), reader(left)), left };
}
