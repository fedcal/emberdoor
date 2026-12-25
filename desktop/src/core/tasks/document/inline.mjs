/** The words of one Markdown block, as a flat list of tokens (see assemble.mjs). Nothing here calls itself. */
import { pair } from './emphasis.mjs';
import { inlineHtml } from './inline-html.mjs';
import { leaveOut } from './ledger.mjs';
import { destination, ENTITY, entity, LONGEST_ADDRESS, written } from './links.mjs';
import { tailAt } from './tail.mjs';
import { closer, lowered } from './tags.mjs';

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

const say = (state, v) => { if (v !== '') state.tokens.push({ k: 'text', v }); };

function code(state, at) {
  let end = at;
  while (state.text[end] === '`') end += 1;
  const length = end - at;
  const close = state.closing(length, end);
  if (close === -1) { say(state, state.text.slice(at, end)); return end; }
  let inside = state.text.slice(end, close).replaceAll('\n', ' ');
  if (inside.startsWith(' ') && inside.endsWith(' ') && /[^ ]/.test(inside)) inside = inside.slice(1, -1);
  state.tokens.push({ k: 'code', v: inside });
  return close + length;
}

/** Where the link of this opener goes and where it ends, or nothing when it is only a bracket. */
function targetOf(state, opener, at) {
  const found = tailAt(state.text, at + 1);
  if (found.label === undefined) return found;
  const label = found.label || (at - opener.from <= LABEL ? state.text.slice(opener.from, at) : '');
  const known = label.length <= LABEL ? state.references.get(labelOf(label)) : undefined;
  if (known === undefined) return null;
  state.used.add(labelOf(label));
  return { to: known, end: found.end, label: found.label };
}

function bracketClosed(state, at) {
  const opener = state.brackets.pop();
  const live = opener && (opener.image || state.brackets.length >= state.dead);
  const found = live ? targetOf(state, opener, at) : null;
  if (!found) { say(state, ']'); return at + 1; }
  if (found.title) leaveOut(state.left, 'asides', found.title);
  if (opener.image) {
    // A picture is never fetched: only its other words stay, which are already among the tokens.
    leaveOut(state.left, 'images', state.text.slice(at + 1, found.end));
    // With no words for it, it still stands between what is before and after.
    state.tokens[opener.token] = { k: 'text', v: state.tokens.length === opener.token + 1 ? ' ' : '' };
  } else {
    if (found.label) leaveOut(state.left, 'references', found.label);
    state.tokens[opener.token] = { k: 'open', link: destination(written(found.to)), written: found.to };
    state.tokens.push({ k: 'close' });
    // A link holds no other link: what was opened before this one stays text.
    state.dead = state.brackets.length;
  }
  return found.end;
}

function opened(state, at, image) {
  const from = at + (image ? 2 : 1);
  state.dead = Math.min(state.dead, state.brackets.length);
  state.brackets.push({ image, from, token: state.tokens.length });
  state.tokens.push({ k: 'text', v: image ? '![' : '[' });
  return from;
}

/** Where a bare address ends: what closes a sentence or a bracket around it is not part of it. */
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
  const end = starts ? endOfUrl(state.text, at, state.brackets.length > 0 ? /[^\s<\]]*/y : /[^\s<]*/y) : at;
  if (end <= at + found.length) { say(state, found); return at + found.length; }
  const words = state.text.slice(at, end);
  if (words.length > LONGEST_ADDRESS) { say(state, words); return end; }
  const link = destination(found === 'www.' ? `http://${words}` : words);
  state.tokens.push({ k: 'open', link, written: words }, { k: 'text', v: words }, { k: 'close' });
  return end;
}

function lineEnd(state, at) {
  const last = state.tokens.at(-1);
  let spaces = 0;
  while (last?.k === 'text' && last.v[last.v.length - 1 - spaces] === ' ') spaces += 1;
  if (spaces > 0) state.tokens[state.tokens.length - 1] = { k: 'text', v: last.v.slice(0, -spaces) };
  state.tokens.push(spaces > 1 ? { k: 'break' } : { k: 'text', v: ' ' });
  return at + 1;
}

function escaped(state, at) {
  const next = state.text[at + 1] ?? '';
  if (next === '\n') { state.tokens.push({ k: 'break' }); return at + 2; }
  if (PUNCTUATION.test(next)) { say(state, next); return at + 2; }
  say(state, '\\');
  return at + 1;
}

function ampersand(state, at) {
  ENTITY.lastIndex = at;
  const found = ENTITY.exec(state.text);
  say(state, found ? entity(found[1]) : '&');
  return at + (found ? found[0].length : 1);
}

function delimiters(state, at) {
  const mark = state.text[at];
  let end = at;
  while (state.text[end] === mark) end += 1;
  state.tokens.push({ k: 'delimiter', mark, length: end - at, before: state.text[at - 1] ?? ' ', after: state.text[end] ?? ' ' });
  return end;
}

function exclamation(state, at) {
  if (state.text[at + 1] === '[') return opened(state, at, true);
  say(state, '!');
  return at + 1;
}

const SIGNS = {
  '\\': escaped, '`': code, '*': delimiters, _: delimiters, '~': delimiters, '!': exclamation,
  '[': (state, at) => opened(state, at, false), ']': bracketClosed, '<': inlineHtml, '&': ampersand, '\n': lineEnd,
};

/** `shared` holds the references of the whole text and the counts of what was left out. */
export function inlineTokens(text, shared) {
  const state = { ...shared, text, tokens: [], brackets: [], dead: 0, closing: backticks(text), find: closer(lowered(text)) };
  const next = new RegExp(SPECIAL.source, 'g');
  let at = 0;
  for (let found = next.exec(text); found; found = next.exec(text)) {
    say(state, text.slice(at, found.index));
    at = found[0].length > 1 ? bareUrl(state, found.index, found[0]) : SIGNS[found[0]](state, found.index);
    next.lastIndex = at;
  }
  say(state, text.slice(at));
  return pair(state.tokens);
}
