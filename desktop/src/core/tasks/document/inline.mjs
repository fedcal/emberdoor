/**
 * The words of one Markdown block, as a flat list of tokens (see assemble.mjs). Each token holds the places `i` and
 * `j` of its characters in the text of the block. Nothing here calls itself.
 */
import { angle } from './angle.mjs';
import { pair } from './emphasis.mjs';
import { destination, ENTITY, entity, LONGEST_ADDRESS, written } from './links.mjs';
import { tailAt } from './tail.mjs';
import { closer } from './tags.mjs';

const SPECIAL = /[\\`*_~[\]!<&\n]|https?:\/\/|www\./g;
const PUNCTUATION = /[!-/:-@[-`{-~]/;
const BEFORE_URL = /^$|[\s(*_~"']/;
const LABEL = 999;
export const labelOf = (text) => text.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase();

/** For each length of a run of backticks, where the runs are, and how many of them are behind. */
function backticks(text) {
  const runs = new Map();
  for (const { 0: run, index } of text.matchAll(/`+/g)) {
    if (!runs.has(run.length)) runs.set(run.length, { places: [], passed: 0 });
    runs.get(run.length).places.push(index);
  }
  return (length, after) => {
    const same = runs.get(length);
    while (same && same.passed < same.places.length && same.places[same.passed] < after) same.passed += 1;
    return same?.places[same.passed] ?? -1;
  };
}

const say = (state, i, j) => { if (j > i) state.tokens.push({ k: 'text', as: 'same', v: state.text.slice(i, j), i, j }); };
/** Characters that say how to draw, and are not drawn. */
const quiet = (state, as, i, j) => { state.tokens.push({ k: 'quiet', as, i, j }); };

/** What is inside a code span, piece by piece: a line end is a space, and in a cell `\|` is a bar. */
function codeParts(state, from, to) {
  const parts = [];
  let at = from;
  const same = (end) => { if (end > at) parts.push({ as: 'same', v: state.text.slice(at, end), i: at, j: end }); };
  for (const { 0: found, index } of state.text.slice(from, to).matchAll(/\n|\\\|/g)) {
    const place = from + index;
    if (found !== '\n' && !state.cell) continue;
    same(place);
    parts.push(found === '\n' ? { as: 'join', v: ' ', i: place, j: place + 1 } : { as: 'escape', v: '', i: place, j: place + 1 });
    at = place + 1;
  }
  same(to);
  return parts;
}

function code(state, at) {
  let end = at;
  while (state.text[end] === '`') end += 1;
  const length = end - at;
  const close = state.closing(length, end);
  if (close === -1) { say(state, at, end); return end; }
  const isSpace = (place) => state.text[place] === ' ' || state.text[place] === '\n';
  // One space at each end only parts the words from the backticks.
  const inner = isSpace(end) && isSpace(close - 1) && /[^ \n]/.test(state.text.slice(end, close)) ? 1 : 0;
  state.tokens.push({
    k: 'code',
    parts: [{ as: 'tick', v: '', i: at, j: end + inner }, ...codeParts(state, end + inner, close - inner), { as: 'tick', v: '', i: close - inner, j: close + length }],
  });
  return close + length;
}

/** Where the link of this opener goes and where it ends, or nothing when it is only a bracket. */
function targetOf(state, opener, at) {
  const found = tailAt(state.text, at + 1);
  if (!found.label) {
    const { from, to } = found.address;
    return { ...found, link: () => destination(written(state.text.slice(from, to))), target: { from: state.at(from), to: state.at(to) } };
  }
  const named = found.label.to > found.label.from;
  const label = named ? state.text.slice(found.label.from, found.label.to) : (at - opener.from <= LABEL ? state.text.slice(opener.from, at) : '');
  const known = label.length <= LABEL ? state.references.get(labelOf(label)) : undefined;
  if (known === undefined) return null;
  state.used.add(labelOf(label));
  return { end: found.end, label: named ? found.label : null, link: () => destination(written(known.written)), target: { from: known.from, to: known.to } };
}

/** A link with no words to see would hide its address: its signs are shown as they are written. */
function hasWords(state, opener) {
  for (let i = opener.token + 1; i < state.tokens.length; i += 1) {
    const { k, v, parts } = state.tokens[i];
    if ((k === 'code' && parts.some((part) => /\S/.test(part.v))) || (k === 'text' && /\S/.test(v))) return true;
  }
  return false;
}

/** The characters after the `]`: signs, the address, the title and the label, each in its piece. */
function tailSaid(state, opener, at, { address, title, label, end }) {
  const left = (kind, i, j) => state.tokens.push({ k: 'left', kind, i, j });
  let done = at;
  if (address && address.to > address.from) {
    quiet(state, 'to', at, address.from);
    if (opener.image) left('images', address.from, address.to);
    else state.tokens.push({ k: 'address', i: address.from, j: address.to });
    done = address.to;
  }
  if (title) {
    quiet(state, done === at ? 'to' : 'gap', done, title.from);
    left('asides', title.from, title.to);
    done = title.to;
  }
  if (label) {
    quiet(state, 'to', at, label.from);
    left(opener.image ? 'images' : 'references', label.from, label.to);
    done = label.to;
  }
  // A picture is counted once, also when nothing of it is listed here.
  if (opener.image && !label && !(address && address.to > address.from)) state.left.images += 1;
  state.tokens.push(opener.image ? { k: 'edge', as: 'shut', i: done, j: end } : { k: 'close', i: done, j: end });
}

function bracketClosed(state, at) {
  const opener = state.brackets.pop();
  const live = opener && (opener.image || (state.brackets.length >= state.dead && hasWords(state, opener)));
  const found = live ? targetOf(state, opener, at) : null;
  if (!found) { say(state, at, at + 1); return at + 1; }
  const { i, j } = state.tokens[opener.token];
  if (opener.image) {
    // A picture is never fetched: only its other words stay, apart from those beside it. With none, it is a space.
    state.tokens[opener.token] = { k: 'edge', as: 'picture', empty: j === at, i, j };
  } else {
    state.tokens[opener.token] = { k: 'open', i, j, link: found.link(), target: found.target };
    // A link holds no other link: what was opened before this one stays text.
    state.dead = state.brackets.length;
  }
  tailSaid(state, opener, at, found);
  return found.end;
}

function opened(state, at, image) {
  const from = at + (image ? 2 : 1);
  state.dead = Math.min(state.dead, state.brackets.length);
  state.brackets.push({ image, from, token: state.tokens.length });
  say(state, at, from);
  return from;
}

/** Where a bare address ends: what closes a sentence, a bracket or a tag around it is not part of it. */
function endOfUrl(text, from, stop) {
  stop.lastIndex = from;
  let end = from + stop.exec(text)[0].length;
  const run = text.slice(from, end);
  let extra = run.split(')').length - run.split('(').length;
  while (end > from && (/[?!.,:;*_~'"]/.test(text[end - 1]) || (text[end - 1] === ')' && extra > 0))) {
    if (text[end - 1] === ')') extra -= 1;
    end -= 1;
  }
  return end;
}

function bareUrl(state, at, found) {
  const starts = BEFORE_URL.test(state.text[at - 1] ?? '');
  const end = starts ? endOfUrl(state.text, at, state.brackets.length > 0 ? /[^\s<>"\]]*/y : /[^\s<>"]*/y) : at;
  if (end <= at + found.length) { say(state, at, at + found.length); return at + found.length; }
  const words = state.text.slice(at, end);
  if (words.length > LONGEST_ADDRESS) { say(state, at, end); return end; }
  const link = destination(found === 'www.' ? `http://${words}` : words);
  state.tokens.push({ k: 'open', i: at, j: at, link, target: { from: state.at(at), to: state.at(end) } });
  say(state, at, end);
  state.tokens.push({ k: 'close', i: end, j: end });
  return end;
}

/** The spaces before the end of a line are part of it: two or more ask for a new line. */
function lineEnd(state, at) {
  const last = state.tokens.at(-1);
  let spaces = 0;
  while (last?.as === 'same' && last.v[last.v.length - 1 - spaces] === ' ') spaces += 1;
  if (spaces > 0) {
    state.tokens.pop();
    say(state, last.i, last.j - spaces);
  }
  const [i, j] = [at - spaces, at + 1];
  state.tokens.push(spaces > 1 ? { k: 'break', i, j } : { k: 'text', as: 'join', v: ' ', i, j });
  return j;
}

function escaped(state, at) {
  const next = state.text[at + 1] ?? '';
  if (next === '\n') { state.tokens.push({ k: 'break', i: at, j: at + 2 }); return at + 2; }
  if (!PUNCTUATION.test(next)) { say(state, at, at + 1); return at + 1; }
  quiet(state, 'escape', at, at + 1);
  say(state, at + 1, at + 2);
  return at + 2;
}

function ampersand(state, at) {
  ENTITY.lastIndex = at;
  const found = ENTITY.exec(state.text);
  const end = at + (found ? found[0].length : 1);
  const v = found ? entity(found[1]) : '&';
  if (v === state.text.slice(at, end)) say(state, at, end);
  else state.tokens.push({ k: 'text', as: 'entity', v, i: at, j: end });
  return end;
}

function delimiters(state, at) {
  const mark = state.text[at];
  let end = at;
  while (state.text[end] === mark) end += 1;
  state.tokens.push({ k: 'delimiter', mark, i: at, length: end - at, before: state.text[at - 1] ?? ' ', after: state.text[end] ?? ' ' });
  return end;
}

function exclamation(state, at) {
  if (state.text[at + 1] === '[') return opened(state, at, true);
  say(state, at, at + 1);
  return at + 1;
}

const SIGNS = {
  '\\': escaped, '`': code, '*': delimiters, _: delimiters, '~': delimiters, '!': exclamation,
  '[': (state, at) => opened(state, at, false), ']': bracketClosed, '<': angle, '&': ampersand, '\n': lineEnd,
};

/** `raw` is the words of one block with their places (raw.mjs); `shared` holds the references of the whole text. */
export function inlineTokens(raw, shared) {
  const { text } = raw;
  const state = { ...shared, text, at: raw.at, cell: raw.cell === true, tokens: [], brackets: [], dead: 0, closing: backticks(text), find: closer(text) };
  const next = new RegExp(SPECIAL.source, 'g');
  let at = 0;
  for (let found = next.exec(text); found; found = next.exec(text)) {
    say(state, at, found.index);
    at = found[0].length > 1 ? bareUrl(state, found.index, found[0]) : SIGNS[found[0]](state, found.index);
    next.lastIndex = at;
  }
  say(state, at, text.length);
  return pair(state.tokens);
}
