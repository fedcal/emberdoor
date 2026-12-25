/**
 * The blocks of a Markdown text. Their words stay as written, with their places, until all references are known. A
 * block inside a block is read by the same function, down to a fixed depth: below it, the lines are a paragraph,
 * shown as written. Tags are words like any other (see angle.mjs); only a comment is taken out here.
 */
import { labelOf } from './inline.mjs';
import { after, blank, body, cut, endOf, isRule, leading, past, startsBlock, trimmed } from './lines.mjs';
import { itemMarker, listAt } from './list.mjs';
import { rawOf } from './raw.mjs';
import { columnsAt, tableAt } from './table.mjs';
import { addressAt, titleEnd } from './tail.mjs';
import { viewOf } from './view.mjs';

export const DEEPEST = 16;
const DEFINITION = /^\[((?:[^[\]\\]|\\.){1,999})\]:[ \t]*/;
const LANGUAGE = /^[\w+#.-]{1,30}(?=[ \t]|$)/;

/** The words after the signs of a fence: the name of the language is drawn, the rest is listed. */
function infoOf(state, info) {
  const name = LANGUAGE.exec(info.text)?.[0] ?? '';
  const rest = cut(after(info, name.length));
  if (name) state.shared.said.say('language', info.at, info.at + name.length);
  if (rest.text !== '') state.shared.list('asides', rest.at, endOf(rest));
  return name;
}

/** The line that the state is at. While a block is looked for, it is there and it is no lazy one. */
const here = (state) => state.view.own(state.at);

function fenced(state) {
  const line = body(here(state));
  const fence = line && /^(?:`{3,}|~{3,})/.exec(line.text)?.[0];
  if (!fence || (fence[0] === '`' && line.text.includes('`', fence.length))) return false;
  const { said } = state.shared;
  said.say('fence', line.at, line.at + fence.length);
  const info = trimmed(cut(after(line, fence.length)));
  const language = infoOf(state, info);
  const indent = leading(here(state));
  const inside = [];
  for (state.at += 1; here(state); state.at += 1) {
    const end = trimmed(body(here(state)) ?? { text: '' });
    if (end.text.length >= fence.length && end.text === fence[0].repeat(end.text.length)) {
      said.say('fence', end.at, endOf(end), { last: true });
      state.at += 1;
      break;
    }
    inside.push(cut(here(state), indent));
  }
  state.out.push({ type: 'code', language, lines: inside, from: endOf(info) });
  return true;
}

function indented(state) {
  if (leading(here(state)) < 4) return false;
  const inside = [];
  for (; here(state) && (blank(here(state)) || leading(here(state)) >= 4); state.at += 1) inside.push(cut(here(state), 4));
  while (blank(inside.at(-1))) inside.pop();
  state.out.push({ type: 'code', language: '', lines: inside, from: inside[0].at });
  return true;
}

function heading(state) {
  const line = body(here(state));
  const signs = line && /^#{1,6}(?=[ \t]|$)/.exec(line.text)?.[0];
  if (!signs) return false;
  state.shared.said.say('hash', line.at, line.at + signs.length);
  const words = trimmed(cut(after(line, signs.length)));
  // Signs at the end close the heading when a space is before them.
  let end = words.text.length;
  while (words.text[end - 1] === '#') end -= 1;
  const closes = end < words.text.length && (end === 0 || /[ \t]/.test(words.text[end - 1]));
  if (closes) state.shared.said.say('hashes', words.at + end, endOf(words));
  state.out.push({ type: 'heading', level: signs.length, raw: rawOf([closes ? trimmed({ ...words, text: words.text.slice(0, end) }) : words]) });
  state.at += 1;
  return true;
}

function quote(state) {
  if (state.depth >= DEEPEST || body(here(state))?.text[0] !== '>') return false;
  const from = state.at;
  const signs = [];
  const view = viewOf((i) => {
    const line = state.view.line(from + i);
    if (line === null || line.lazy) return line;
    const words = body(line);
    if (words?.text[0] === '>') { signs[i] = words.at; return cut(after(words, 1), 1); }
    // With no `>` it is of the quote only if a paragraph goes on with it.
    return blank(line) || itemMarker(line) || startsBlock(line) ? null : { ...line, lazy: true };
  });
  const { blocks, end } = blocksOf(view, state.shared, state.depth + 1);
  for (const sign of signs.slice(0, end)) if (sign !== undefined) state.shared.said.say('quote', sign, sign + 1);
  state.out.push({ type: 'quote', blocks });
  state.at += end;
  return true;
}

/** `[label]: address "title"` on one line. The first one of a label counts. Other forms are words: see labels.mjs. */
function definition(state) {
  const line = trimmed(body(here(state)) ?? { text: '' });
  const found = DEFINITION.exec(line.text);
  if (!found || found[1].startsWith('^') || found[1].trim() === '') return false;
  const to = addressAt(line.text, found[0].length);
  if (!to || to.end === found[0].length) return false;
  const tail = line.text.slice(to.end);
  const title = tail.trimStart();
  if (title !== '') {
    const end = titleEnd(title, 0);
    if (title === tail || end <= 0 || title.slice(end).trim() !== '') return false;
    state.shared.left.asides += 1;
  }
  const { references, definitions } = state.shared;
  const label = labelOf(found[1]);
  const first = !references.has(label);
  const written = line.text.slice(to.from, to.to);
  if (first) references.set(label, { written, from: line.at + to.from, to: line.at + to.to });
  // Its line is not drawn: it is listed as left out, when it is known whether a link used it.
  definitions.push({ label, written, from: line.at, to: endOf(line), first });
  state.at += 1;
  return true;
}

function rule(state) {
  const line = here(state);
  if (!isRule(line)) return false;
  const signs = trimmed(cut(line));
  // It is not drawn, and it does part what is above from what is below: it is listed.
  state.shared.list('rules', signs.at, endOf(signs));
  state.at += 1;
  return true;
}

function table(state) {
  const found = tableAt(state);
  if (!found) return false;
  state.shared.count(found.block.rows.length);
  state.out.push({ ...found.block, head: found.block.head.map((cell) => rawOf([cell], { cell: true })), rows: found.block.rows.map((row) => row.map((cell) => rawOf([cell], { cell: true }))) });
  state.at = found.end;
  return true;
}

function list(state) {
  if (state.depth >= DEEPEST || !itemMarker(here(state))) return false;
  const found = listAt(state, (view) => {
    state.shared.count();
    return blocksOf(view, state.shared, state.depth + 1);
  });
  state.out.push(found.block);
  state.at = found.end;
  return true;
}

/** The number of the line where the comment that begins with these words ends, that line, and how much of it is the comment's. */
function commentEnd(state, words) {
  const near = words.text.indexOf('-->', 4);
  if (near !== -1) return { at: state.at, last: words, length: near + 3 };
  // Down to that line it was looked for once, and there is none.
  if (state.at < state.unclosed) return null;
  let at = state.at + 1;
  for (let last = state.view.own(at); last; last = state.view.own(at)) {
    const end = last.text.indexOf('-->');
    if (end !== -1) return { at, last, length: end + 3 };
    at += 1;
  }
  state.unclosed = at;
  return null;
}

/** A comment from the start of a line to where it ends. One that never ends is no comment: its words are shown. */
function comment(state) {
  const line = body(here(state));
  if (!line?.text.startsWith('<!--')) return false;
  const found = commentEnd(state, line);
  if (!found) return false;
  const { at, last, length } = found;
  state.shared.list('comments', line.at, last.at + length);
  const [start, rest] = [state.view.own(at), cut(past(last, length))];
  state.at = at;
  // What follows on the line is read next, from its own place: `shift` is how far right of the line that is.
  if (rest.text === '') state.at += 1;
  else state.view.put(at, { ...rest, pad: 0, shift: (start.shift ?? 0) + start.pad + rest.column - start.column });
  return true;
}

/** The level of the heading that a line of `=` or `-` makes of the paragraph above it, or 0. */
function underline(line) {
  const under = trimmed(body(line) ?? { text: '' }).text;
  if ((under[0] !== '=' && under[0] !== '-') || under !== under[0].repeat(under.length)) return 0;
  return under[0] === '=' ? 1 : 2;
}

/** A paragraph, or a heading when it is underlined. It alone may take a lazy line, and only as more of its words. */
function paragraph(state) {
  const inside = [here(state)];
  let level = 0;
  for (state.at += 1; state.view.line(state.at); state.at += 1) {
    const line = state.view.line(state.at);
    level = line.lazy ? 0 : underline(line);
    if (level) {
      const signs = trimmed(cut(line));
      state.shared.said.say('underline', signs.at, endOf(signs));
      state.at += 1;
      break;
    }
    if (blank(line) || startsBlock(line) || columnsAt(state.view, state.at)) break;
    inside.push(line);
  }
  if (state.depth >= DEEPEST && (body(inside[0])?.text[0] === '>' || itemMarker(inside[0]))) state.shared.left.deep += 1;
  const lines = inside.map((line) => cut(line));
  const raw = rawOf([...lines.slice(0, -1), trimmed(lines.at(-1))]);
  state.out.push(level ? { type: 'heading', level, raw } : { type: 'paragraph', raw });
  return true;
}

const KINDS = [fenced, indented, heading, rule, quote, list, comment, definition, table, paragraph];

/**
 * The blocks, and how many lines they took: a lazy line that no paragraph took ends what holds them. `shared` is what
 * markdown.mjs makes for the whole text; it is filled while reading.
 */
export function blocksOf(view, shared, depth = 0) {
  const state = { view, at: 0, out: [], shared, depth, unclosed: 0 };
  while (here(state)) {
    if (blank(here(state))) { state.at += 1; continue; }
    const before = state.out.length;
    KINDS.some((kind) => kind(state));
    shared.count(state.out.length - before);
  }
  return { blocks: state.out, end: state.at };
}
