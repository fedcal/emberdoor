/**
 * The blocks of a Markdown text. Their words stay as written, with their places, until all references are known. A
 * block inside a block is read by the same function, down to a fixed depth: below it, the lines are a paragraph,
 * shown as written. Tags are words like any other (see angle.mjs); only a comment is taken out here.
 */
import { labelOf } from './inline.mjs';
import { after, blank, body, cut, endOf, isRule, leading, startsBlock, trimmed } from './lines.mjs';
import { itemMarker, listAt } from './list.mjs';
import { rawOf } from './raw.mjs';
import { columnsAt, tableAt } from './table.mjs';
import { addressAt, titleEnd } from './tail.mjs';
import { closer } from './tags.mjs';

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

function fenced(state) {
  const line = body(state.lines[state.at]);
  const fence = line && /^(?:`{3,}|~{3,})/.exec(line.text)?.[0];
  if (!fence || (fence[0] === '`' && line.text.includes('`', fence.length))) return false;
  const { said } = state.shared;
  said.say('fence', line.at, line.at + fence.length);
  const info = trimmed(cut(after(line, fence.length)));
  const language = infoOf(state, info);
  const indent = leading(state.lines[state.at]);
  const inside = [];
  for (state.at += 1; state.at < state.lines.length; state.at += 1) {
    const end = trimmed(body(state.lines[state.at]) ?? { text: '' });
    if (end.text.length >= fence.length && end.text === fence[0].repeat(end.text.length)) {
      said.say('fence', end.at, endOf(end), { last: true });
      state.at += 1;
      break;
    }
    inside.push(cut(state.lines[state.at], indent));
  }
  state.out.push({ type: 'code', language, lines: inside, from: endOf(info) });
  return true;
}

function indented(state) {
  if (leading(state.lines[state.at]) < 4) return false;
  const inside = [];
  while (state.at < state.lines.length && (blank(state.lines[state.at]) || leading(state.lines[state.at]) >= 4)) inside.push(cut(state.lines[state.at++], 4));
  while (blank(inside.at(-1))) inside.pop();
  state.out.push({ type: 'code', language: '', lines: inside, from: inside[0].at });
  return true;
}

function heading(state) {
  const line = body(state.lines[state.at]);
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
  if (state.depth >= DEEPEST || body(state.lines[state.at])?.text[0] !== '>') return false;
  const inside = [];
  for (; state.at < state.lines.length; state.at += 1) {
    const line = state.lines[state.at];
    const marked = body(line)?.text[0] === '>' ? body(line) : null;
    // A line with no `>` goes on with a paragraph of the quote.
    if (!marked && (blank(line) || inside.length === 0 || blank(inside.at(-1)) || startsBlock(line))) break;
    if (marked) state.shared.said.say('quote', marked.at, marked.at + 1);
    inside.push(marked ? cut(after(marked, 1), 1) : line);
  }
  state.out.push({ type: 'quote', blocks: blocksOf(inside, state.shared, state.depth + 1) });
  return true;
}

/** `[label]: address "title"` on one line. The first one of a label counts. */
function definition(state) {
  const line = trimmed(body(state.lines[state.at]) ?? { text: '' });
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
  if (first) references.set(label, { written: line.text.slice(to.from, to.to), from: line.at + to.from, to: line.at + to.to });
  // Its line is not drawn: it is listed as left out, when it is known whether a link used it.
  definitions.push({ label, from: line.at, to: endOf(line), first });
  state.at += 1;
  return true;
}

function rule(state) {
  const line = state.lines[state.at];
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
  if (state.depth >= DEEPEST || !itemMarker(state.lines[state.at])) return false;
  const found = listAt(state, (lines) => {
    state.shared.count();
    return blocksOf(lines, state.shared, state.depth + 1);
  });
  state.out.push(found.block);
  state.at = found.end;
  return true;
}

/** A comment from the start of a line to where it ends. One that never ends is no comment: its words are shown. */
function comment(state) {
  const line = body(state.lines[state.at]);
  if (!line?.text.startsWith('<!--')) return false;
  const skipped = line.at - state.lines[state.at].at;
  const at = state.find('-->', state.offsets[state.at] + skipped + 4);
  if (at === -1) return false;
  while (state.offsets[state.at + 1] <= at) state.at += 1;
  const last = state.lines[state.at];
  const end = at - state.offsets[state.at] + 3;
  state.shared.list('comments', line.at, last.at + end);
  const rest = cut(after(last, end));
  if (rest.text === '') state.at += 1;
  else {
    // What follows on the line is read next, from its own place.
    state.offsets[state.at] += rest.at - last.at;
    state.lines[state.at] = { ...rest, pad: 0 };
  }
  return true;
}

/** The level of the heading that a line of `=` or `-` makes of the paragraph above it, or 0. */
function underline(line) {
  const under = trimmed(body(line) ?? { text: '' }).text;
  if ((under[0] !== '=' && under[0] !== '-') || under !== under[0].repeat(under.length)) return 0;
  return under[0] === '=' ? 1 : 2;
}

/** A paragraph, or a heading when it is underlined. */
function paragraph(state) {
  const inside = [state.lines[state.at]];
  let level = 0;
  for (state.at += 1; state.at < state.lines.length; state.at += 1) {
    const line = state.lines[state.at];
    level = underline(line);
    if (level) {
      const signs = trimmed(cut(line));
      state.shared.said.say('underline', signs.at, endOf(signs));
      state.at += 1;
      break;
    }
    if (blank(line) || startsBlock(line) || columnsAt(state.lines, state.at)) break;
    inside.push(line);
  }
  if (state.depth >= DEEPEST && (body(inside[0])?.text[0] === '>' || itemMarker(inside[0]))) state.shared.left.deep += 1;
  const lines = inside.map((line) => cut(line));
  const raw = rawOf([...lines.slice(0, -1), trimmed(lines.at(-1))]);
  state.out.push(level ? { type: 'heading', level, raw } : { type: 'paragraph', raw });
  return true;
}

const KINDS = [fenced, indented, heading, rule, quote, list, comment, definition, table, paragraph];

/** Where each line begins in the lines put together, for what closes further down. */
function placed(lines) {
  let at = 0;
  return lines.map((line) => { const here = at; at += line.text.length + 1; return here; });
}

/** `shared` is what markdown.mjs makes for the whole text; it is filled while reading. */
export function blocksOf(lines, shared, depth = 0) {
  const state = { lines: [...lines], at: 0, out: [], shared, depth, offsets: placed(lines), find: closer(lines.map((line) => line.text).join('\n')) };
  while (state.at < state.lines.length) {
    if (blank(state.lines[state.at])) { state.at += 1; continue; }
    const before = state.out.length;
    KINDS.some((kind) => kind(state));
    shared.count(state.out.length - before);
  }
  return state.out;
}
