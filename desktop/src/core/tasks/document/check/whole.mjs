/**
 * The proof that a page shows a source whole, made at every reading and apart from the parser. It counts nothing:
 * a text that is shown twice pays for no other one.
 *
 * 1. The pieces tile the source: each begins where the one before it ends, from the first character to the last.
 * 2. Each piece is made of the characters that its form allows, and stands where it may (grammar.mjs, stream.mjs).
 * 3. What these pieces say in the order of the source is what the tree draws in the order of the page, entry by entry,
 *    each block in as many quotes and items as its line says.
 * 4. What was left out is listed, piece by piece, with the characters that stand in the source.
 * 5. What the reader makes up (where a link goes, of what kind it is and whether its words name another place, the
 *    table of contents) is worked out again from its source (leads.mjs).
 *
 * Not proven, so nobody may rely on it as on the rest: to which side a column of a table is set; how many links were
 * refused and how many characters are not seen (`left.links`, `left.hidden`), and any count of what is left out beyond
 * its being there; that two blocks have different marks; which of the definitions a label means; where a quote or a
 * list ends and another one just like it begins; whether a list is tight; that a sign of a list is read as one (`1.`
 * just under `> a` could be drawn as words of the quote, in sight); that an empty item stands outside the quote above
 * it (`-` just under `> -`, no words). The rules that hold are in rules.mjs, each with its name.
 */
import { visible } from '../../../plain.mjs';
import { drawn, headingsIn } from './drawn.mjs';
import { leads } from './leads.mjs';
import { must } from './rules.mjs';
import { stream } from './stream.mjs';

export function tiles(source, pieces) {
  let at = 0;
  for (const { from, to } of pieces) {
    if (from !== at || !(to >= from)) return false;
    at = to;
  }
  return at === source.length;
}

/** The words of a piece left out, on one line, as they are listed. */
const listedAs = (characters) => visible(characters.replace(/\r\n?|\n/g, ' '));

const omittedWhole = ({ source, gone }, left) => gone.length === left.omitted.length && gone.every(({ from, to }, i) => {
  const entry = left.omitted[i];
  return entry.from === from && entry.to === to && left[entry.kind] > 0 && entry.text === listedAs(source.slice(from, to));
});

function sameSpot(state, wanted, got) {
  if (wanted.k !== got.k) return false;
  if (wanted.k === 'end') { leads(state, wanted, got.link); return true; }
  if (wanted.k === 'item' && wanted.number === 'listed') return got.number !== null && wanted.items === got.items;
  const keys = Object.keys(wanted);
  return keys.length === Object.keys(got).length && keys.every((key) => wanted[key] === got[key]);
}

function sameContents(blocks, contents) {
  const wanted = headingsIn(blocks);
  return wanted.length === contents.length && wanted.every((one, i) => one.id === contents[i].id && one.level === contents[i].level && one.text === contents[i].text);
}

/**
 * The names of the rules that are broken: none for a page that shows its source whole. `pieces` are `{ from, to, as }`
 * in the order of the source; `blocks`, `contents` and `left` are what the page gets.
 */
export function brokenRules(source, pieces, { blocks, contents, left }) {
  const state = { source, gone: pieces.filter((piece) => piece.as === 'left'), broken: new Set() };
  if (must(state, 'tiles', tiles(source, pieces))) {
    must(state, 'listed', omittedWhole(state, left));
    must(state, 'contents', sameContents(blocks, contents));
    const [wanted, got] = [stream(source, pieces, state.broken), drawn(blocks)];
    must(state, 'drawn', wanted.length === got.length && wanted.every((spot, i) => sameSpot(state, spot, got[i])));
  }
  return [...state.broken];
}

export const shownWhole = (source, pieces, page) => brokenRules(source, pieces, page).length === 0;
