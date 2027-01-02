/**
 * An analysis as the pieces that a person corrects one by one: a part is cut at its empty lines. A piece is named by its part
 * and its place, `risks:1`, and is always looked for in the text that the name was made from.
 *
 *   partsOf(text, language)                      `[{ id, state, title, pieces }]` in the order of the file, or null when it cannot be read
 *   withPiece(text, language, field, words)      the text with other words in one piece; no words take it away
 *   withPart(text, from, language, id)           the text with one part as `from` has it
 *   joined({ language, base, mine, theirs, choices })   what two people changed, put together part by part
 *   writersOf(versions, language)                who wrote a piece as it is now
 */
import { markOf, withoutMark } from '../../core/tasks/byte-order-mark.mjs';
import { readAnalysis, SECTIONS } from '../../core/tasks/analysis.mjs';
import { linesOf as readLines } from '../../core/tasks/document/lines.mjs';
import { cellsOf } from '../../core/tasks/document/table.mjs';

const OPENS = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/;
const CLOSES = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const HEADING = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const GOES_ON = /^(?: {2,}|\t)/;
const DELIMITER = /^(?=.*\|)[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;

const bare = (line) => line.replace(/[\r\n]+$/, '');
const linesOf = (text) => text.split(/(?<=\n|\r(?!\n))/);

function kindOf(text) {
  const lines = linesOf(text).map(bare);
  if (HEADING.test(text)) return { kind: 'heading' };
  if (OPENS.test(lines[0])) return { kind: 'code' };
  const at = lines.findIndex((line) => DELIMITER.test(line));
  if (at < 1) return { kind: 'text' };
  const cells = (line) => cellsOf(readLines(line)[0]).cells.map((cell) => cell.text.replaceAll('\\|', '|'));
  return { kind: 'table', columns: cells(lines[at - 1]), rows: lines.slice(at + 1).filter((line) => line.trim() !== '').map(cells) };
}

/** Whether a comment is still open after this line. */
function isInComment(line, before) {
  const [open, close] = [line.lastIndexOf('<!--'), line.lastIndexOf('-->')];
  return open === close ? before : open > close;
}

/** `{ from, to }` of each piece between two places. A block of code, a comment, and what is written further in under an item are not cut. */
function cut(text, start, end) {
  const pieces = [];
  let [at, fence, inComment, gap] = [start, null, false, true];
  for (const line of linesOf(text.slice(start, end))) {
    const words = bare(line);
    const last = pieces.at(-1);
    const isWhole = !last || last.isHeading || HEADING.test(words) || (gap && !GOES_ON.test(line));
    if (words.trim() === '') gap = true;
    else {
      if (fence === null && !inComment && isWhole) pieces.push({ from: at, to: at + words.length, isHeading: HEADING.test(words) });
      else pieces[pieces.length - 1] = { ...last, to: at + words.length };
      gap = false;
      if (fence !== null) { if (CLOSES.exec(words)?.[1].startsWith(fence)) fence = null; } else if (!inComment && OPENS.test(words)) [, fence] = OPENS.exec(words);
      else inComment = isInComment(words, inComment);
    }
    at += line.length;
  }
  return pieces;
}

/** The parts with the places of their pieces in the text, for whoever puts something there. */
export function placedIn(text, language) {
  const read = readAnalysis(text, { language });
  if (!read.ok) return null;
  return read.sections.filter(({ from }) => from !== null).toSorted((one, other) => one.from - other.from).map(({ id, state, from, body, to }) => ({
    id, state, from, body, to, title: SECTIONS.find((one) => one.id === id).title[language],
    pieces: cut(text, body, to).map((piece, i) => ({ field: `${id}:${i}`, from: piece.from, to: piece.to, text: text.slice(piece.from, piece.to) })),
  }));
}

export function partsOf(text, language) {
  return placedIn(text, language)?.map(({ id, state, title, pieces }) => ({ id, state, title, pieces: pieces.map((piece) => ({ field: piece.field, text: piece.text, ...kindOf(piece.text) })) })) ?? null;
}

const same = (one, other) => one.length === other.length && one.every((value, i) => value === other[i]);
const textsOf = ({ pieces }) => pieces.map(({ text }) => text);
const refused = (reason) => ({ ok: false, reason });

/** Whether nothing but the piece at `place` of the part `id` is another one: what follows it could be hidden, or be in another part now. */
function isOnlyThere(before, after, id, place) {
  if (!after || !same(before.map((part) => part.id), after.map((part) => part.id))) return false;
  return before.every((part, i) => {
    const [old, now] = [textsOf(part), textsOf(after[i])];
    if (part.id !== id) return same(old, now) && (part.state === 'twice') === (after[i].state === 'twice');
    const rest = old.length - place - 1;
    return after[i].state !== 'twice' && now.length >= old.length - 1 && same(old.slice(0, place), now.slice(0, place)) && (rest === 0 || same(old.slice(-rest), now.slice(-rest)));
  });
}

export function withPiece(text, language, field, words) {
  const parts = placedIn(text, language);
  const part = parts?.find(({ pieces }) => pieces.some((piece) => piece.field === field));
  const place = part?.pieces.findIndex((piece) => piece.field === field);
  const piece = part?.pieces[place];
  if (!piece || kindOf(piece.text).kind !== 'text') return refused('no-piece');
  const own = words.replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
  const after = text.slice(piece.to);
  const next = own === '' ? `${text.slice(0, piece.from)}${after.replace(/^\s+/, '')}` : `${text.slice(0, piece.from)}${text.includes('\r\n') ? own.replaceAll('\n', '\r\n') : own}${after}`;
  return isOnlyThere(parts, placedIn(next, language), part.id, place) ? { ok: true, text: next } : refused('breaks-parts');
}

export function withPart(text, from, language, id) {
  // The mark of the byte order is of the file and of no part: the text keeps its own.
  const [now, before] = [text, from].map(withoutMark).map((one) => ({ text: one, part: placedIn(one, language)?.find((part) => part.id === id) }));
  if (!now.part || !before.part) return refused('no-piece');
  return { ok: true, text: markOf(text) + now.text.slice(0, now.part.from) + before.text.slice(before.part.from, before.part.to) + now.text.slice(now.part.to) };
}

/* ------------------------------------------------------------------ two people */

/** The file as a row of texts: each part, and what is between them. Together they are all of it. */
function rowOf(text, language) {
  const parts = placedIn(text, language);
  if (!parts || parts.some(({ state }) => state === 'twice')) return null;
  let at = 0;
  const row = parts.flatMap(({ id, from, to }) => { const both = [{ id: `before:${id}`, text: text.slice(at, from) }, { id, text: text.slice(from, to) }]; at = to; return both; });
  return [...row, { id: 'end', text: text.slice(at) }];
}

/**
 * `{ text, changed, conflicts }`. `changed` are the parts that the others changed, `conflicts` those that both changed, each with the two
 * texts. `text` is null until `choices` says `mine` or `theirs` for every one of them. When the parts are not the same ones, all of the
 * document is one conflict, `all`. The mark of the byte order is no choice: when one of the two put it there or took it away, so it is.
 */
export function joined({ language, choices = {}, ...given }) {
  const mark = markOf(markOf(given.mine) === markOf(given.base) ? given.theirs : given.mine);
  const [base, mine, theirs] = [given.base, given.mine, given.theirs].map(withoutMark);
  const rows = [base, mine, theirs].map((text) => rowOf(text, language));
  const areAlike = rows.every((row) => row && same(row.map(({ id }) => id), rows[0].map(({ id }) => id)));
  const [old, own, other] = areAlike ? rows : [base, mine, theirs].map((text) => [{ id: 'all', text }]);
  const all = old.map(({ id, text }, i) => {
    const [ours, others] = [own[i].text, other[i].text];
    if (ours === others || others === text) return { id, text: ours };
    if (ours === text) return { id, text: others, isNew: true };
    return { id, isBoth: true, mine: ours, theirs: others, text: { mine: ours, theirs: others }[choices[id]] ?? null };
  });
  const conflicts = all.filter(({ isBoth }) => isBoth).map(({ id, mine: ours, theirs: others }) => ({ id, mine: ours, theirs: others }));
  return { text: all.some(({ text }) => text === null) ? null : mark + all.map(({ text }) => text).join(''), changed: all.filter(({ isNew }) => isNew).map(({ id }) => id), conflicts };
}

/* ------------------------------------------------------------------ who wrote it */

const MOST_VERSIONS = 30;
/**
 * `(part, text) => { by, number }`: the version since which the piece is as it is now, and who saved it. Null for a text that is in no
 * version. Only the last versions are looked at: what is older than them has a null `by`, because nobody looked.
 */
export function writersOf(versions, language, most = MOST_VERSIONS) {
  let known = new Map();
  versions.slice(-most).forEach(({ number, by, text }, i) => {
    const isOlder = i === 0 && versions.length > most;
    const parts = text === null ? [] : placedIn(text, language) ?? [];
    const names = parts.flatMap(({ id, pieces }) => pieces.map((piece) => JSON.stringify([id, piece.text])));
    known = new Map(names.map((name) => [name, known.get(name) ?? (isOlder ? { by: null, number: null } : { by, number })]));
  });
  return (id, text) => known.get(JSON.stringify([id, text])) ?? null;
}
