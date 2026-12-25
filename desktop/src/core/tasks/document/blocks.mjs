/**
 * The blocks of a Markdown text. Their words stay as written until all references are known. A block inside a
 * block is read by the same function, down to a fixed depth: below it, the lines are a paragraph, shown as written.
 */
import { htmlBlock } from './html-block.mjs';
import { leaveOut } from './ledger.mjs';
import { labelOf } from './inline.mjs';
import { isRule, leading, startsBlock } from './lines.mjs';
import { itemMarker, listAt } from './list.mjs';
import { tableAt } from './table.mjs';
import { addressAt, titleEnd } from './tail.mjs';
import { closer, lowered } from './tags.mjs';

export const DEEPEST = 16;
const DEFINITION = /^ {0,3}\[((?:[^[\]\\]|\\.){1,999})\]:[ \t]*(.*)$/;
const QUOTED = /^ {0,3}> ?/;

function fenced(state) {
  const opening = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(state.lines[state.at]);
  if (!opening || (opening[2][0] === '`' && opening[3].includes('`'))) return false;
  const [, indent, fence, info] = opening;
  const inside = [];
  for (state.at += 1; state.at < state.lines.length; state.at += 1) {
    const line = state.lines[state.at];
    const end = line.trim();
    if (leading(line) < 4 && end.length >= fence.length && end === fence[0].repeat(end.length)) { state.at += 1; break; }
    inside.push(line.slice(Math.min(leading(line), indent.length)));
  }
  // Only the name of the language is kept: anything more on that line is shown nowhere.
  if (!/^[\w+#.-]{0,30}$/.test(info.trim())) leaveOut(state.shared.left, 'asides', info.trim());
  state.out.push({ type: 'code', language: info.trim().split(/\s/, 1)[0], text: inside.join('\n') });
  return true;
}

function indented(state) {
  if (leading(state.lines[state.at]) < 4) return false;
  const inside = [];
  while (state.at < state.lines.length && (state.lines[state.at].trim() === '' || leading(state.lines[state.at]) >= 4)) inside.push(state.lines[state.at++].slice(4));
  while (inside.at(-1)?.trim() === '') inside.pop();
  state.out.push({ type: 'code', language: '', text: inside.join('\n') });
  return true;
}

/** The words of a heading without the `#` signs that may close it. */
function headingWords(rest) {
  const words = rest.trim();
  let end = words.length;
  while (words[end - 1] === '#') end -= 1;
  return end === 0 || /[ \t]/.test(words[end - 1]) ? words.slice(0, end).trim() : words;
}

function heading(state) {
  const found = /^ {0,3}(#{1,6})(?=[ \t]|$)/.exec(state.lines[state.at]);
  if (!found) return false;
  state.out.push({ type: 'heading', level: found[1].length, raw: headingWords(state.lines[state.at].slice(found[0].length)) });
  state.at += 1;
  return true;
}

function quote(state) {
  if (!QUOTED.test(state.lines[state.at]) || state.depth >= DEEPEST) return false;
  const inside = [];
  for (; state.at < state.lines.length; state.at += 1) {
    const line = state.lines[state.at];
    const marked = QUOTED.exec(line);
    // A line with no `>` goes on with a paragraph of the quote.
    if (!marked && (line.trim() === '' || !inside.at(-1)?.trim() || startsBlock(line))) break;
    inside.push(marked ? line.slice(marked[0].length) : line);
  }
  state.out.push({ type: 'quote', blocks: blocksOf(inside, state.shared, state.depth + 1) });
  return true;
}

/** `[label]: address "title"` on one line. The first one of a label counts. */
function definition(state) {
  const found = DEFINITION.exec(state.lines[state.at]);
  if (!found || found[1].startsWith('^') || found[1].trim() === '') return false;
  const [, label, rest] = found;
  const to = addressAt(rest, 0);
  if (!to || to.end === 0) return false;
  const tail = rest.slice(to.end);
  const title = tail.trimStart();
  if (title !== '') {
    const end = titleEnd(title, 0);
    if (title === tail || end <= 0 || title.slice(end).trim() !== '') return false;
    state.shared.left.asides += 1;
  }
  const first = !state.shared.references.has(labelOf(label));
  if (first) state.shared.references.set(labelOf(label), to.to);
  // Its line is not drawn: it is written down as left out, when it is known whether a link used it.
  state.shared.definitions.push({ label: labelOf(label), line: state.lines[state.at], first });
  state.at += 1;
  return true;
}

function rule(state) {
  if (!isRule(state.lines[state.at])) return false;
  state.at += 1;
  return true;
}

function table(state) {
  const found = tableAt(state.lines, state.at);
  if (!found) return false;
  state.shared.count(found.block.rows.length);
  state.out.push(found.block);
  state.at = found.end;
  return true;
}

function list(state) {
  if (!itemMarker(state.lines[state.at]) || state.depth >= DEEPEST) return false;
  const found = listAt(state.lines, state.at, (lines) => {
    state.shared.count();
    return blocksOf(lines, state.shared, state.depth + 1);
  });
  found.renumbered.forEach((number) => leaveOut(state.shared.left, 'numbers', number));
  state.out.push(found.block);
  state.at = found.end;
  return true;
}

/** The level of the heading that a line of `=` or `-` makes of the paragraph above it, or 0. */
function underline(line) {
  const under = leading(line) < 4 ? line.trim() : '';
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
    if (level) { state.at += 1; break; }
    if (line.trim() === '' || startsBlock(line) || tableAt(state.lines, state.at, true)) break;
    inside.push(line);
  }
  if (state.depth >= DEEPEST && (QUOTED.test(inside[0]) || itemMarker(inside[0]))) state.shared.left.deep += 1;
  const raw = inside.map((line) => line.trimStart()).join('\n').trimEnd();
  state.out.push(level ? { type: 'heading', level, raw } : { type: 'paragraph', raw });
  return true;
}

const KINDS = [fenced, indented, heading, rule, quote, list, htmlBlock, definition, table, paragraph];

/** Where each line begins in the lines put together, for what closes further down. */
function placed(lines) {
  let at = 0;
  return lines.map((line) => { const here = at; at += line.length + 1; return here; });
}

/** `shared` is `{ references, definitions, left, count }` of the whole text, filled while reading. */
export function blocksOf(lines, shared, depth = 0) {
  const state = { lines: [...lines], at: 0, out: [], shared, depth, offsets: placed(lines), find: closer(lowered(lines.join('\n'))) };
  while (state.at < state.lines.length) {
    if (state.lines[state.at].trim() === '') { state.at += 1; continue; }
    const before = state.out.length;
    KINDS.some((kind) => kind(state));
    shared.count(state.out.length - before);
  }
  return state.out;
}
