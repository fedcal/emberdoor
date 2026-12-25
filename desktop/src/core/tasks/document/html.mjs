/**
 * An HTML text as the same blocks as a Markdown one. Only the elements of the tree are kept; of the others only the
 * words, and of those that run, draw or ask, not even the words. Nothing of an attribute is kept but the address of a
 * link and the other words for a picture.
 */
import { containers } from './html-containers.mjs';
import { decoded, destination } from './links.mjs';
import { ALONE, attribute, closer, FLAGS, lowered, tagAt, WITH_CONTENT } from './tags.mjs';

const BREAKS = new Set('address article aside body caption center dd details div dl dt figcaption figure footer header hr main nav p section summary'.split(' '));

const say = (state, v) => state.words.push({ k: 'text', v });

function text(state, raw) {
  const words = decoded(raw.replace(/[ \t\r\n\f]+/g, ' '));
  if (words !== ' ' || state.words.length > 0) say(state, words);
}

/** Where the element closes: its words, and the place after it. One that never closes takes all that follows. */
function contentOf(state, tag) {
  const end = state.find(`</${tag.name}`, tag.end);
  if (end === -1) return { inside: state.text.slice(tag.end), after: state.text.length };
  const after = state.text.indexOf('>', end);
  return { inside: state.text.slice(tag.end, end), after: after === -1 ? state.text.length : after + 1 };
}

/** The words of `pre` and `code`: its tags are left out. */
const literal = (inside) => decoded(inside.replace(/<\/?[A-Za-z][^<>]{0,4000}>/g, ''));

function link(state, tag) {
  const href = tag.closing ? null : attribute(tag.attributes, 'href');
  if (state.linked) state.words.push({ k: 'close' });
  state.linked = href !== null;
  if (state.linked) state.words.push({ k: 'open', link: destination(decoded(href).trim()) });
}

function inlineElement(state, tag) {
  const { name, closing } = tag;
  if (Object.hasOwn(FLAGS, name)) state.words.push({ k: closing ? 'off' : 'on', f: FLAGS[name] });
  else if (name === 'br') state.words.push({ k: 'break' });
  else if (name === 'a') link(state, tag);
  else if (name === 'img') {
    state.left.images += 1;
    say(state, decoded(attribute(tag.attributes, 'alt') ?? '').replaceAll('\n', ' '));
  }
}

function literalElement(state, tag) {
  const { inside, after } = contentOf(state, tag);
  if (tag.name === 'code') state.words.push({ k: 'code', v: literal(inside).replace(/\s+/g, ' ') });
  else state.blocks.pre(literal(inside).replace(/^\n/, ''));
  return after;
}

function element(state, tag) {
  const { name, closing } = tag;
  if (WITH_CONTENT.has(name)) {
    state.left.active += 1;
    return closing || tag.attributes.endsWith('/') ? tag.end : contentOf(state, tag).after;
  }
  if (ALONE.has(name)) { state.left.active += 1; return tag.end; }
  if (!closing && attribute(tag.attributes, 'title') !== null) state.left.asides += 1;
  if (!closing && (name === 'pre' || name === 'code')) return literalElement(state, tag);
  if (BREAKS.has(name)) state.blocks.end();
  else if (!state.blocks.element(tag)) inlineElement(state, tag);
  return tag.end;
}

/** A comment, a declaration, a tag or only a sign: the place after it. */
function angle(state, at) {
  if (state.text.startsWith('<!--', at)) {
    const end = state.find('-->', at + 4);
    state.left.comments += 1;
    return end === -1 ? state.text.length : end + 3;
  }
  if (state.text[at + 1] === '!' || state.text[at + 1] === '?') {
    const end = state.find('>', at + 2);
    return end === -1 ? state.text.length : end + 1;
  }
  const tag = tagAt(state.text, at);
  if (tag) return element(state, tag);
  say(state, '<');
  return at + 1;
}

export function htmlBlocks(source, left) {
  const state = { text: source, left, words: [], linked: false, find: closer(lowered(source)) };
  state.blocks = containers(state);
  let at = 0;
  for (let next = source.indexOf('<'); next !== -1; next = source.indexOf('<', at)) {
    if (next > at) text(state, source.slice(at, next));
    at = angle(state, next);
  }
  if (at < source.length) text(state, source.slice(at));
  return state.blocks.all();
}
