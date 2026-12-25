/**
 * A document as the window gets it: the tree of the reader (core/tasks/document/read.mjs) as it came, with a number on each
 * link, so that the window can say which one was pressed without sending an address, and with the line of each piece left out.
 *
 * What the reader refuses for its size, or what is too much to be drawn at once, is cut into parts at its chapters, and
 * each part is read by itself. The parts together are the file, letter by letter. A definition in another part is not known
 * to this one, so a link that needs it is drawn as words: `approvable` is false for every part.
 */
import { plain, visible } from '../../core/plain.mjs';
import { MOST_NODES } from '../../core/tasks/document/ledger.mjs';
import { LARGEST, readDocument } from '../../core/tasks/document/read.mjs';
import { inlinesOf } from './groups.mjs';

/** In characters: the longest part, and the longest text that is shown as it is written. */
export const PART = 128 * 1024;
const SHORTEST_PART = 4 * 1024;
/** Blocks and pieces of text that are drawn at once: more of them hold the window for longer than a person waits. */
export const HEAVIEST = 12_000;
const MOST_PARTS = 400;
/** They say that there is too much of the text, and not that something is wrong with it. */
const TOO_MUCH = ['heavy', 'too-large', 'too-many-blocks', 'too-many-nodes'];

const OPENS = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/;
const CLOSES = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const CHAPTER = /^ {0,3}#{1,2}(?:[ \t]+|$)/;
const titleOf = (line) => plain(line.replace(CHAPTER, '').replace(/[ \t]+#+[ \t]*$/, '').trim());

/** The chapters: `{ title, text }`, cut before each heading of the first two levels that is not in a block of code. */
function chaptersOf(source) {
  const chapters = [];
  let [fence, from, at, title] = [null, 0, 0, null];
  for (const whole of source.split(/(?<=\n)/)) {
    const line = whole.replace(/\r?\n$/, '');
    if (fence !== null) { if (CLOSES.exec(line)?.[1].startsWith(fence)) fence = null; } else if (OPENS.test(line)) [, fence] = OPENS.exec(line);
    else if (CHAPTER.test(line)) {
      if (at > from) chapters.push({ title, text: source.slice(from, at) });
      [from, title] = [at, titleOf(line)];
    }
    at += whole.length;
  }
  return [...chapters, { title, text: source.slice(from) }];
}

/** Where to cut a text that is too long: after its last line that fits, or else between two characters. */
function cutIn(text, longest) {
  const line = text.lastIndexOf('\n', longest - 1);
  if (line > 0) return line + 1;
  return /[\uD800-\uDBFF]/.test(text[longest - 1]) ? longest - 1 : longest;
}

function piecesOf({ title, text }, longest) {
  const cut = [];
  let rest = text;
  while (rest.length > longest) { const at = cutIn(rest, longest); cut.push(rest.slice(0, at)); rest = rest.slice(at); }
  const all = rest === '' ? cut : [...cut, rest];
  return all.map((one, i) => ({ title, piece: i + 1, pieces: all.length, text: one }));
}

/** Neighbours put together while they fit, for a file with more chapters than a person looks through. */
function joined(parts, longest) {
  const all = [];
  for (const part of parts) {
    const last = all.at(-1);
    if (last && last.text.length + part.text.length <= longest) all[all.length - 1] = { ...last, text: last.text + part.text };
    else all.push(part);
  }
  return all;
}

/** `[{ title, piece, pieces, text }]`: a chapter longer than `longest` is in `pieces`, counted from 1. */
export function partsOf(source, longest = PART) {
  const parts = chaptersOf(source).flatMap((chapter) => piecesOf(chapter, longest));
  return parts.length > MOST_PARTS ? joined(parts, longest) : parts;
}

/** The blocks again, with the number `n` on each link in the order of the page. */
function numbered(blocks) {
  const links = [];
  const node = (one) => {
    if (one.type !== 'link') return one;
    links.push({ kind: one.kind, address: one.address });
    return { ...one, n: links.length - 1 };
  };
  const block = (one) => ({
    ...one,
    ...(one.children && { children: one.children.map(node) }),
    ...(one.head && { head: one.head.map((cell) => cell.map(node)), rows: one.rows.map((row) => row.map((cell) => cell.map(node))) }),
    ...(one.items && { items: one.items.map((item) => ({ ...item, blocks: item.blocks.map(block) })) }),
    ...(one.blocks && { blocks: one.blocks.map(block) }),
  });
  return { blocks: blocks.map(block), links };
}

const holding = (blocks) => blocks.reduce((sum, { blocks: inside = [], items = [] }) => sum + 1 + holding(inside) + items.reduce((all, item) => all + 1 + holding(item.blocks), 0), 0);
/** The cells of the tables that hold nothing, also those that a short row is filled with: each one is drawn. */
const blankIn = ({ head = [], rows = [], blocks = [], items = [] }) => [head, ...rows].reduce((sum, cells) => sum + Math.max(head.length, cells.length) - cells.filter((cell) => cell.length > 0).length, 0)
  + [...blocks, ...items.flatMap((item) => item.blocks)].reduce((sum, block) => sum + blankIn(block), 0);
const weightOf = (blocks) => holding(blocks) + [...inlinesOf(blocks)].length + blankIn({ blocks });

/** The line of a place in the source, counted from 1. The places are asked for in any order. */
function lineCounter(source, before) {
  const ends = [...source.matchAll(/\r\n?|\n/g)].map(({ index, 0: end }) => index + end.length);
  return (place) => {
    let [low, high] = [0, ends.length];
    while (low < high) { const middle = (low + high) >> 1; if (ends[middle] <= place) low = middle + 1; else high = middle; }
    return before + low + 1;
  };
}
const linesIn = (text) => text.split(/\r\n?|\n/).length - 1;

/** As it is written, with a mark for each character that is not seen. */
const asWritten = (source, reason) => ({ shown: { state: 'plain', reason, text: source.split(/\r\n?|\n/).map(visible).join('\n') }, links: [] });

/** One text laid out, or `{ reason, weight }` when that cannot be done. `input` is the source, or its bytes. */
function laidOut(input, source, format, before = 0) {
  const read = readDocument(input, { format });
  if (!read.ok) return { reason: read.reason, weight: MOST_NODES };
  const weight = weightOf(read.blocks);
  if (weight > HEAVIEST) return { reason: 'heavy', weight };
  const { blocks, links } = numbered(read.blocks);
  const lineOf = lineCounter(source, before);
  const omitted = read.left.omitted.map(({ from, to, ...piece }) => ({ ...piece, line: from === undefined ? null : lineOf(from) }));
  return { shown: { state: 'read', format, approvable: read.approvable, warning: read.warning ?? null, blocks, contents: read.contents, left: { ...read.left, omitted }, parts: null }, links };
}

function inParts(source, parts, part) {
  const named = parts.map(({ text, ...one }) => one);
  if (!Number.isInteger(part) || !parts[part]) return { shown: { state: 'choose', parts: named, part: null }, links: [] };
  const { text } = parts[part];
  const read = laidOut(text, text, 'markdown', parts.slice(0, part).reduce((sum, one) => sum + linesIn(one.text), 0));
  const { shown, links } = read.shown ? read : asWritten(text, read.reason);
  return { shown: { ...shown, ...(shown.state === 'read' && { approvable: false }), parts: named, part }, links };
}

/** The more there is in the text, the shorter its parts, so that each of them can be laid out. */
const lengthFor = (source, { reason, weight }) => (reason === 'too-large' ? PART : Math.max(SHORTEST_PART, Math.min(PART, Math.floor((source.length * HEAVIEST * 0.8) / weight))));
const refused = (reason) => ({ shown: { state: 'refused', reason }, links: [] });

/**
 * `{ shown, links }`. `shown` goes to the window, with `state` as `read`, `plain` (as it is written, and why),
 * `choose` (which part to open), `empty` or `refused`; `links` stays here, and the number of a link is its place in it.
 */
export function pageOf(bytes, { format, part = null }) {
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return refused('not-utf8'); }
  if (source.replace(/^\uFEFF/, '').trim() === '') return { shown: { state: 'empty' }, links: [] };
  const whole = bytes.length > LARGEST ? { reason: 'too-large' } : laidOut(bytes, source, format);
  if (whole.shown) return whole;
  if (format === 'markdown' && (TOO_MUCH.includes(whole.reason) || source.length > PART)) {
    const parts = partsOf(source, lengthFor(source, whole));
    if (parts.length > 1) return inParts(source, parts, part);
  }
  return source.length > PART ? refused(whole.reason) : asWritten(source, whole.reason);
}
